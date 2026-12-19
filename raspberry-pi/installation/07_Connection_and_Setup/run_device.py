#!/usr/bin/env python3
"""Record through the existing client, show results, and speak prompts/grades."""
import argparse
from contextlib import contextmanager
from functools import lru_cache
import math
import threading
import time
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unicodedata
import requests

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('upload_client', ROOT/'05_Website/device/submit_attempt.py')
client=importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)
LABELS={'correct':'Correct','partially_correct':'Partially correct','incorrect':'Incorrect'}

class Display:
    """Render status on a round 240 × 240 LCD, with optional animation during work."""

    SCREENS = {
        'idle': ('Ready to practice', 'SpeakSure'),
        'ready': ('Ready', 'Press button to start'),
        'listen': ('English prompt', 'Listen to the prompt'),
        'record': ('Recording', 'Speak Arabic now'),
        'process': ('Assessing', 'Checking your answer'),
        'correct': ('Correct', 'Meaning matches'),
        'partially_correct': ('Partially correct', 'Review the missing details'),
        'incorrect': ('Incorrect', 'Review and try again'),
        'error': ('Try again', 'Check website / Wi-Fi'),
    }
    STATES = {'Ready': 'ready', 'Listen': 'listen', 'Recording': 'record', 'Processing': 'process',
              'Retry later': 'error', 'Retry saved': 'error'}
    STATUS_COLOR = (218, 252, 144)
    WAVE_COLOR = (132, 210, 235)
    WAVE_HEIGHTS = (9, 6, 10, 17, 22, 19, 13, 10, 15, 20, 14)

    def __init__(self, enabled):
        self.panel = None
        self.screen_lock = threading.Lock()
        self.current_screen = ('idle', 0, None, None)
        self.flashcard_visible = False
        if not enabled:
            return
        vendor = os.environ.get('SPEAKSURE_LCD_PYTHON_DIR')
        if not vendor:
            raise ValueError('Set SPEAKSURE_LCD_PYTHON_DIR to the vendor RaspberryPi/python directory.')
        sys.path.insert(0, vendor)
        from lib import LCD_1inch28
        self.panel = LCD_1inch28.LCD_1inch28()
        self.panel.Init()
        self.panel.clear()
        self.panel.bl_DutyCycle(70)

    @staticmethod
    @lru_cache(maxsize=24)
    def font(size, bold=False, arabic=False):
        from PIL import ImageFont
        filename = 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
        candidates = [
            '/usr/share/fonts/truetype/dejavu/' + filename,
            '/usr/share/fonts/dejavu-sans-fonts/' + filename,
            '/usr/share/fonts/google-noto-vf/' + ('NotoSansArabic[wght].ttf' if arabic else 'NotoSans[wght].ttf'),
        ]
        for path in candidates:
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
        return ImageFont.load_default()

    @staticmethod
    @lru_cache(maxsize=1)
    def background():
        from PIL import Image, ImageDraw
        image = Image.new('RGB', (240, 240))
        pixels = []
        for y in range(240):
            for x in range(240):
                radius = math.hypot(x - 119.5, y - 119.5)
                if radius > 119.5:
                    pixels.append((0, 0, 0))
                elif radius >= 110:
                    light = (x + y) / 478
                    pixels.append(tuple(int(low + (high - low) * (1 - light) ** 2)
                                        for low, high in zip((13, 24, 36), (137, 171, 189))))
                else:
                    distance = math.hypot((x - 108) * .75, y - 258)
                    glow = max(0, 1 - distance / 195)
                    pixels.append(tuple(int(low + (high - low) * glow)
                                        for low, high in zip((6, 16, 29), (35, 78, 115))))
        image.putdata(pixels)
        ImageDraw.Draw(image).ellipse((10, 10, 229, 229), outline=(59, 99, 121), width=1)
        return image

    @staticmethod
    def wrap_text(draw, message, font, direction, width=164, max_lines=4):
        def fits(line):
            return draw.textlength(line, font=font, **direction) <= width

        lines = []
        line = ''
        for word in message.split():
            candidate = ' '.join(filter(None, (line, word)))
            if fits(candidate):
                line = candidate
                continue
            if line:
                lines.append(line)
            line = ''
            for character in word:
                if line and not fits(line + character):
                    lines.append(line)
                    line = ''
                line += character
            if len(lines) >= max_lines:
                break
        if line:
            lines.append(line)
        if len(lines) > max_lines:
            lines = lines[:max_lines]
            while lines[-1] and not fits(lines[-1] + '…'):
                lines[-1] = lines[-1][:-1]
            lines[-1] += '…'
        return lines

    def frame(self, state, elapsed=0, duration=None, subtitle=None):
        from PIL import ImageDraw, ImageFont
        status, fallback = self.SCREENS[state]
        image = self.background().copy()
        draw = ImageDraw.Draw(image)
        message = subtitle or fallback
        arabic = any(unicodedata.bidirectional(char) in ('AL', 'R') for char in message)
        body_font = self.font(24 if state == 'idle' else 16, state == 'idle', arabic)
        color = self.WAVE_COLOR
        direction = {}
        if arabic:
            if getattr(body_font, 'layout_engine', None) == ImageFont.Layout.RAQM:
                direction = {'direction': 'rtl', 'language': 'ar'}
            else:
                message = fallback + ' · See website'
                body_font = self.font(16)

        if state == 'record':
            draw.rounded_rectangle((116, 41, 124, 53), radius=4, outline=color, width=2)
            draw.arc((112, 43, 128, 60), 0, 180, fill=color, width=2)
            draw.line((120, 60, 120, 65), fill=color, width=2)
            if duration:
                fraction = max(0, min(1, elapsed / duration))
                draw.arc((11, 11, 228, 228), -90, -90 + fraction * 360, fill=color, width=2)
                status = f'{status} · {math.ceil(duration * (1 - fraction))} s'
        elif state == 'correct':
            draw.line((110, 53, 117, 60, 131, 45), fill=color, width=3, joint='curve')
        elif state == 'partially_correct':
            draw.ellipse((110, 42, 130, 62), outline=color, width=2)
            draw.line((115, 52, 125, 52), fill=color, width=2)
        elif state in ('incorrect', 'error'):
            draw.line((113, 45, 127, 59), fill=color, width=2)
            draw.line((127, 45, 113, 59), fill=color, width=2)
        else:
            draw.line((102, 53, 110, 53, 115, 44, 121, 62, 127, 53, 138, 53),
                      fill=color, width=2, joint='curve')

        draw.text((120, 80), status, font=self.font(14, True), fill=self.STATUS_COLOR, anchor='mm')
        lines = self.wrap_text(draw, message, body_font, direction)
        first_y = 126 - (len(lines) - 1) * 11
        for index, line in enumerate(lines):
            draw.text((120, first_y + index * 22), line, font=body_font,
                      fill=(242, 248, 255), anchor='mm', **direction)

        for index, height in enumerate(self.WAVE_HEIGHTS):
            if state in ('record', 'process'):
                height *= .67 + .33 * math.sin(elapsed * 8 - index * .6)
            x = 90 + index * 6
            draw.rounded_rectangle((x - 1, 183 - height / 2, x + 1, 183 + height / 2),
                                   radius=1, fill=color)
        return image

    def paint(self, make_frame):
        try:
            self.panel.ShowImage(make_frame())
        except (OSError, RuntimeError, ValueError) as error:
            print('LCD update failed: ' + type(error).__name__, file=sys.stderr, flush=True)

    def render(self, state, elapsed=0, duration=None, subtitle=None):
        if self.panel is not None:
            with self.screen_lock:
                self.current_screen = (state, elapsed, duration, subtitle)
                if not self.flashcard_visible:
                    self.paint(lambda: self.frame(*self.current_screen))

    def flashcard_frame(self, card):
        from PIL import ImageDraw, ImageFont
        image = self.background().copy()
        draw = ImageDraw.Draw(image)
        label = 'Review sentence' if card['review'] else 'Daily sentence'
        draw.text((120, 58), label, font=self.font(13, True), fill=self.STATUS_COLOR, anchor='mm')
        focus = str(card.get('word') or '').strip()
        if focus:
            draw.text((120, 77), focus[:22], font=self.font(14, True), fill=self.WAVE_COLOR, anchor='mm')
        english_font = self.font(16, True)
        for index, line in enumerate(self.wrap_text(draw, card['english'], english_font, {}, width=190, max_lines=3)):
            draw.text((120, 101 + index * 19), line, font=english_font, fill='white', anchor='mm')
        arabic_font = self.font(16, arabic=True)
        if getattr(arabic_font, 'layout_engine', None) == ImageFont.Layout.RAQM:
            direction = {'direction': 'rtl', 'language': 'ar'}
            for index, line in enumerate(self.wrap_text(draw, card['arabic'], arabic_font, direction, width=190, max_lines=3)):
                draw.text((120, 166 + index * 17), line, font=arabic_font,
                          fill=self.WAVE_COLOR, anchor='mm', **direction)
        else:
            draw.text((120, 174), 'Arabic on website', font=self.font(14), fill=self.WAVE_COLOR, anchor='mm')
        return image

    def flashcard(self, card):
        if self.panel is None:
            return
        with self.screen_lock:
            if self.flashcard_visible:
                return
            self.flashcard_visible = True
            self.paint(lambda: self.flashcard_frame(card))

        def restore():
            with self.screen_lock:
                self.flashcard_visible = False
                self.paint(lambda: self.frame(*self.current_screen))

        timer = threading.Timer(2, restore)
        timer.daemon = True
        timer.start()

    def show(self, title, message='', *, subtitle=None):
        print(title + (': ' + message if message else ''), flush=True)
        if title == 'Result':
            state = next((key for key, label in LABELS.items() if label == message), 'error')
        else:
            state = self.STATES.get(title, 'idle')
        self.render(state, subtitle=subtitle or (message if state == 'listen' else None))

    @contextmanager
    def animate(self, title, message, duration=None, *, subtitle=None):
        print(title + ': ' + message, flush=True)
        if self.panel is None:
            yield
            return

        state = self.STATES[title]
        start = time.monotonic()
        stop = threading.Event()
        self.render(state, duration=duration, subtitle=subtitle)

        def update():
            while not stop.wait(.16):
                self.render(state, time.monotonic() - start, duration, subtitle)

        worker = threading.Thread(target=update, daemon=True)
        worker.start()
        try:
            yield
        finally:
            stop.set()
            worker.join()

def speak(text,device):
    with tempfile.TemporaryDirectory() as directory:
        wav=Path(directory)/'speech.wav'
        subprocess.run(['espeak-ng','-v','en','-s','145','-w',str(wav),'--',text],check=True)
        command=['aplay','-q']
        if device:command+=['-D',device]
        subprocess.run(command+[str(wav)],check=True)

def run(args):
    url=os.environ.get('SPEAKSURE_URL','').rstrip('/')
    token=os.environ.get('SPEAKSURE_DEVICE_TOKEN','')
    if not url.startswith('https://') or not token:
        raise ValueError('Set HTTPS SPEAKSURE_URL and SPEAKSURE_DEVICE_TOKEN first.')
    display=Display(args.lcd)
    microphone=os.environ.get('SPEAKSURE_MICROPHONE') or None
    speaker=os.environ.get('SPEAKSURE_SPEAKER') or None
    if args.retry:
        attempt_args=argparse.Namespace(retry=args.retry,exercise=None,play=None,prompt_audio=None,seconds=args.seconds,microphone=microphone)
    else:
        response=requests.get(url+'/api/exercises',timeout=(10,30));response.raise_for_status()
        exercise=next((x for x in response.json()['exercises'] if x['id']==args.exercise),None)
        if exercise is None:raise ValueError('Exercise ID not found in /api/exercises.')
        display.show('Listen',exercise['english'])
        if not getattr(args, 'no_audio', False):
            speak(exercise['english'],speaker)
        input('Press Enter to record your Arabic answer...')
        attempt_args=argparse.Namespace(retry=None,exercise=args.exercise,play=None,prompt_audio=None,seconds=args.seconds,microphone=microphone)
    if args.retry:
        manifest,attempt=client.select_attempt(attempt_args)
    else:
        with display.animate('Recording', 'Speak Arabic now', args.seconds):
            manifest,attempt=client.select_attempt(attempt_args)
    try:
        with display.animate('Processing', 'Waiting for website'):
            result=client.submit(url,token,attempt)
        (manifest.parent/(attempt['id']+'.result.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    except Exception:
        display.show('Retry saved',attempt['id'][:8])
        print('Retry with: python3 run_device.py --retry '+attempt['id'],file=sys.stderr)
        raise
    Path(attempt['answer']).unlink(missing_ok=True)
    manifest.unlink(missing_ok=True)
    label=LABELS[result['grade']]
    display.show('Result', label, subtitle=result.get('feedback') or result.get('correction'))
    print(json.dumps(result,ensure_ascii=False,indent=2))
    # Speech is a separate output step. An output failure must not resubmit a saved attempt.
    if not getattr(args, 'no_audio', False):
        speak(label,speaker)
    if result.get('feedback'):
        print('Full Arabic feedback is available on the website.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--exercise',default='meeting')
    parser.add_argument('--seconds',type=int,choices=range(1,31),default=8)
    parser.add_argument('--retry')
    parser.add_argument('--no-audio',action='store_true',help='Record and display only; use website controls for audio output.')
    parser.add_argument('--lcd',action='store_true',help='Enable the vendor GC9A01 driver after its standalone test passes.')
    args=parser.parse_args()
    try:run(args)
    except (ValueError,OSError,requests.RequestException,subprocess.CalledProcessError,ImportError) as error:
        print(str(error),file=sys.stderr);sys.exit(1)
