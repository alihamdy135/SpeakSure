#!/usr/bin/env python3
"""Poll for explicit dashboard recording requests. Never record merely because the Pi boots."""
import argparse
from datetime import datetime
import json
import os
import signal
import subprocess
import threading
import time
import uuid
import wave
from zoneinfo import ZoneInfo
import requests
from gpiozero import Button
from run_device import Display, LABELS, client, speak


class AudioError(Exception):
    """A short, user-facing message about a Pi audio failure."""


def has_recorded_audio(path):
    try:
        with wave.open(str(path), 'rb') as recording:
            frames = recording.getnframes()
            if not frames or frames > 30 * 16000:
                return False
            return len(recording.readframes(frames)) == (
                frames * recording.getnchannels() * recording.getsampwidth()
            )
    except (OSError, EOFError, wave.Error):
        return False


def capture_answer(audio, seconds, button):
    stopped = threading.Event()
    microphone = os.environ.get('SPEAKSURE_MICROPHONE') or 'plughw:1,0'
    command = ['arecord', '-q', '-D', microphone, '-f', 'S16_LE',
               '-r', '16000', '-c', '1', '-d', str(seconds), str(audio)]
    button.when_pressed = stopped.set
    try:
        with subprocess.Popen(command) as recorder:
            try:
                deadline = time.monotonic() + seconds + 2
                while recorder.poll() is None and time.monotonic() < deadline:
                    if stopped.wait(timeout=0.1):
                        break
                if recorder.poll() is None:
                    if not stopped.is_set():
                        recorder.kill()
                        raise AudioError('The microphone stopped responding. Check the Pi power and USB audio adapter.')
                    recorder.send_signal(signal.SIGINT)
                code = recorder.wait(timeout=3)
            except subprocess.TimeoutExpired:
                recorder.kill()
                raise AudioError('The microphone stopped responding. Check the Pi power and USB audio adapter.') from None
        if code != 0 and not (stopped.is_set() and code in (-signal.SIGINT, 130)):
            raise AudioError('Microphone capture failed. Check the Pi power and USB audio adapter.')
    except OSError as error:
        print(f'Microphone capture could not start: {type(error).__name__}', flush=True)
        raise AudioError('Could not start microphone capture on the Pi.') from error
    finally:
        button.when_pressed = None
    if not has_recorded_audio(audio):
        raise AudioError('No usable audio was captured. Check the USB microphone and speak before pressing Stop.')

def card_for_slot(cards, slot):
    order = cards[:]
    seed = (slot // len(order) + 1) & 0xffffffff
    for index in range(len(order) - 1, 0, -1):
        seed = (seed * 1664525 + 1013904223) & 0xffffffff
        other = (seed >> 8) % (index + 1)
        order[index], order[other] = order[other], order[index]
    return order[slot % len(order)]


def start_flashcards(display, base, token):
    if display.panel is None:
        return
    snapshot = None
    cairo = ZoneInfo('Africa/Cairo')

    def sync():
        nonlocal snapshot
        while True:
            try:
                response = requests.get(base + '/api/flashcards',
                                        headers={'Authorization': 'Bearer ' + token},
                                        timeout=(5, 30))
                response.raise_for_status()
                deck = response.json()
                snapshot = (deck, time.monotonic())
            except (requests.RequestException, ValueError):
                pass
            time.sleep(20)

    def notify():
        last_slot = None
        while True:
            current = snapshot
            if current:
                deck, synced_at = current
                now = deck['serverTime'] / 1000 + time.monotonic() - synced_at
                slot = int(now // 10)
                cards = deck.get('cards')
                if (cards and slot != last_slot and
                        deck['day'] == datetime.fromtimestamp(now, cairo).date().isoformat()):
                    last_slot = slot
                    display.flashcard(card_for_slot(cards, slot))
            time.sleep(.15)

    threading.Thread(target=sync, daemon=True).start()
    threading.Thread(target=notify, daemon=True).start()

def process(job, display, base, token, button):
    uid=str(uuid.UUID(job['id']))
    seconds=job['seconds']
    if not isinstance(seconds,int) or not 1<=seconds<=30:raise ValueError('Invalid recording duration')
    client.OUTBOX.mkdir(mode=0o700,parents=True,exist_ok=True)
    audio=client.OUTBOX/(uid+'.wav')
    ready=client.OUTBOX/(uid+'.ready')
    headers={'Authorization':'Bearer '+token}
    def status(value, error=None):
        payload={'id':uid,'status':value}
        if error: payload['error']=error
        response=requests.patch(base+'/api/device',headers=headers,json=payload,timeout=(10,20));response.raise_for_status()
    if not ready.exists() or not has_recorded_audio(audio):
        ready.unlink(missing_ok=True)
        audio.unlink(missing_ok=True)
        if job.get('playPrompt'):
            display.show('Listen', 'English prompt', subtitle=job.get('english'))
            try:
                speak(job['english'], os.environ.get('SPEAKSURE_SPEAKER') or None)
            except (OSError, subprocess.CalledProcessError) as error:
                command = error.cmd[0] if isinstance(error, subprocess.CalledProcessError) else error.filename
                print(f'English prompt playback failed in {command}', flush=True)
                raise AudioError('English prompt playback failed. Check the Pi speaker or use Record on Pi.') from error
        status('awaiting_start')
        display.show('Ready', 'Press button to start', subtitle=job.get('english'))
        button.wait_for_press()
        button.wait_for_release()
        status('recording')
        try:
            with display.animate('Recording', 'Press button to stop', seconds, subtitle=job.get('english')):
                capture_answer(audio, seconds, button)
        except AudioError:
            audio.unlink(missing_ok=True)
            raise
        ready.touch(mode=0o600)
    with display.animate('Processing', 'Waiting for website'):
        status('processing')
        result=client.submit(base+'/api/attempts',token,{'id':uid,'exercise':job['exerciseId'],'answer':str(audio)})
    (client.OUTBOX/(uid+'.result.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    status('completed')
    audio.unlink(missing_ok=True);ready.unlink(missing_ok=True)
    display.show('Result', LABELS.get(result['grade'], result['grade']),
                 subtitle=result.get('feedback') or result.get('correction'))
    print('Completed attempt '+uid,flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--lcd',action='store_true');args=parser.parse_args()
    base=os.environ.get('SPEAKSURE_URL','').rstrip('/');token=os.environ.get('SPEAKSURE_DEVICE_TOKEN','')
    if not base.startswith('https://') or not token:raise SystemExit('Configure HTTPS website URL and device token.')
    display=Display(args.lcd);display.show('SpeakSure','Waiting for website')
    button=Button(int(os.environ.get('SPEAKSURE_BUTTON_BCM','17')),pull_up=True,bounce_time=0.12)
    start_flashcards(display, base, token)
    while True:
        job=None
        try:
            response=requests.post(base+'/api/device/claim',headers={'Authorization':'Bearer '+token},timeout=(10,20));response.raise_for_status()
            job=response.json().get('job')
            if job:process(job,display,base,token,button)
        except (requests.RequestException,AudioError,ValueError,OSError,KeyError) as error:
            # No tokens or server payloads in logs. Leave audio for recovery.
            print('Device operation failed: '+type(error).__name__,flush=True)
            # Upload client ValueError contains only server's user-facing error.
            if isinstance(error, ValueError):
                message = str(error)
                allowed = ('No Arabic text was detected', 'No speech was detected', 'Speech recognition is not configured', 'assessment service', 'Connect a database', 'Invalid access key', 'fine-tuned grader', 'grader API', 'Keep the total audio', 'Choose a valid exercise', 'API returned HTTP')
                if message.startswith(allowed): print('Website response: '+message[:250],flush=True)
                else: print('Unclassified response; check website configuration.',flush=True)
            detail = str(error).strip()
            if isinstance(error, FileNotFoundError):
                detail = 'The Pi recording file is missing. Start a new recording after checking the USB microphone.'
            elif isinstance(error, requests.Timeout):
                detail = 'Website request timed out. Check Pi Wi-Fi and try again.'
            elif isinstance(error, requests.RequestException):
                detail = 'Could not reach the website. Check Pi Wi-Fi and try again.'
            elif not detail or len(detail) > 180:
                detail = 'Device operation failed. Check the microphone, speaker, and service log.'
            display.show('Retry later',detail)
            if job:
                try:requests.patch(base+'/api/device',headers={'Authorization':'Bearer '+token},json={'id':job['id'],'status':'failed','error':detail},timeout=(10,10))
                except requests.RequestException:pass
        time.sleep(3)

if __name__=='__main__':main()
