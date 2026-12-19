#!/usr/bin/env python3
"""Record or submit one SpeakSure attempt from Raspberry Pi OS."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import uuid

import requests

GRADES = {
    "correct": "Correct",
    "partially_correct": "Partially Correct",
    "incorrect": "Incorrect",
}
OUTBOX = Path.home() / ".local/share/speaksure/outbox"


def select_attempt(args):
    if args.retry:
        path = OUTBOX / (str(uuid.UUID(args.retry)) + ".json")
        return path, json.loads(path.read_text(encoding="utf-8"))
    if not args.exercise:
        raise ValueError("Provide --exercise or --retry.")
    attempt_id = str(uuid.uuid4())
    OUTBOX.mkdir(mode=0o700, parents=True, exist_ok=True)
    answer = OUTBOX / (attempt_id + ".wav")
    if args.play:
        subprocess.run(["aplay", str(args.play)], check=True)
    command = ["arecord", "-q", "-f", "S16_LE", "-r", "16000", "-c", "1", "-d", str(args.seconds)]
    if args.microphone:
        command.extend(["-D", args.microphone])
    try:
        print("Recording Arabic answer…", flush=True)
        subprocess.run([*command, str(answer)], check=True)
    except (OSError, subprocess.CalledProcessError):
        answer.unlink(missing_ok=True)
        raise
    path = OUTBOX / (attempt_id + ".json")
    attempt = {"id": attempt_id, "exercise": args.exercise, "answer": str(answer)}
    if args.prompt_audio:
        attempt["prompt"] = str(args.prompt_audio.resolve())
    path.write_text(json.dumps(attempt), encoding="utf-8")
    return path, attempt


def submit(url, token, attempt):
    with Path(attempt["answer"]).open("rb") as answer:
        files = {"answerAudio": ("answer.wav", answer, "audio/wav")}
        data = {"attemptId": attempt["id"], "exerciseId": attempt["exercise"]}
        headers = {"Authorization": "Bearer " + token}
        if "prompt" in attempt:
            with Path(attempt["prompt"]).open("rb") as prompt:
                files["promptAudio"] = ("prompt.wav", prompt, "audio/wav")
                response = requests.post(url, headers=headers, files=files, data=data, timeout=(10, 100))
        else:
            response = requests.post(url, headers=headers, files=files, data=data, timeout=(10, 100))
    if not response.ok:
        try:
            detail = response.json().get("error")
        except ValueError:
            detail = None
        raise ValueError(detail or f"API returned HTTP {response.status_code}.")
    return response.json()["attempt"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exercise", help="Use an exercise ID from /api/exercises.")
    parser.add_argument("--microphone", help="ALSA capture device, for example plughw:1,0.")
    parser.add_argument("--seconds", type=int, choices=range(1, 31), default=8, metavar="1–30")
    parser.add_argument("--play", type=Path, help="Optional English WAV to play before recording.")
    parser.add_argument("--prompt-audio", type=Path, help="Optional separate English WAV to transcribe.")
    parser.add_argument("--retry", help="Retry a previously recorded attempt UUID.")
    args = parser.parse_args()
    token = os.environ.get("SPEAKSURE_DEVICE_TOKEN")
    base_url = os.environ.get("SPEAKSURE_URL", "").rstrip("/")
    if not token or not base_url.startswith("https://"):
        parser.error("Set SPEAKSURE_URL to the HTTPS deployment URL and SPEAKSURE_DEVICE_TOKEN to the device key.")
    for path in (args.play, args.prompt_audio):
        if path and not path.is_file():
            parser.error(f"File not found: {path}")
    try:
        manifest, attempt = select_attempt(args)
        try:
            result = submit(base_url + "/api/attempts", token, attempt)
        except (requests.RequestException, OSError, ValueError) as error:
            print(f"{error}\nSaved for retry: --retry {attempt['id']}", file=sys.stderr)
            return 1
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(error, file=sys.stderr)
        return 1
    print(GRADES[result["grade"]])
    if result.get("feedback"):
        print(result["feedback"])
    print(result["correction"])
    Path(attempt["answer"]).unlink(missing_ok=True)
    manifest.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
