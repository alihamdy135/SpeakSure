#!/usr/bin/env python3
"""Serve the portable SauLTC benchmark tree with an authenticated HTTP API."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets

from predict import predict

ROOT = Path(__file__).resolve().parent
MODEL = json.loads((ROOT / "02_SauLTC" / "model.json").read_text(encoding="utf-8"))


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, code=200):
        encoded = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path == "/health":
            self.reply({"status": "ready", "scope": MODEL["scope"]})
        else:
            self.reply({"error": "Not found"}, 404)

    def do_POST(self):
        if self.path != "/grade":
            return self.reply({"error": "Not found"}, 404)
        expected = ("Bearer " + os.environ["GRADER_API_KEY"]).encode()
        supplied = self.headers.get("Authorization", "").encode()
        if not secrets.compare_digest(supplied, expected):
            return self.reply({"error": "Invalid grader key"}, 401)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 20000:
                return self.reply({"error": "Invalid request size"}, 413)
            body = json.loads(self.rfile.read(length))
            reference, answer = body["reference"], body["answer"]
            if not isinstance(reference, str) or not isinstance(answer, str) or not reference.strip() or not answer.strip():
                raise ValueError("Both text fields must be nonempty.")
            if max(len(reference), len(answer)) > 2000:
                raise ValueError("Input exceeds 2000 characters.")
            row = {"reference_arabic": reference, "student_arabic": answer}
            self.reply({"grade": predict(MODEL, row), "scope": MODEL["scope"]})
        except (ValueError, KeyError, TypeError):
            self.reply({"error": "Provide reference and answer as nonempty JSON strings."}, 422)


def main():
    if not os.environ.get("GRADER_API_KEY"):
        raise SystemExit("Set GRADER_API_KEY before starting the service.")
    address = (os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", "8000")))
    ThreadingHTTPServer(address, Handler).serve_forever()


if __name__ == "__main__":
    main()
