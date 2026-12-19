#!/usr/bin/env python3
"""Serve both controlled benchmark trees; put behind authenticated HTTPS ingress."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import json
import os
import secrets
import sys
ROOT = Path(__file__).resolve().parents[1] / '03_Raspberry_Pi_Models'
sys.path.insert(0, str(ROOT))
from serve import Handler as BaseHandler
from predict import predict
COUNT = json.loads((ROOT/'01_Arabic_NLI/model.json').read_text())

class Handler(BaseHandler):
    def do_GET(self):
        if self.path == '/health':
            return self.reply({'status':'ready', 'models':['saultc_completeness','arabic_count_inference'], 'scope':'controlled benchmarks'})
        return super().do_GET()

    def do_POST(self):
        if self.path != '/count':
            return super().do_POST()
        expected = ('Bearer '+os.environ['GRADER_API_KEY']).encode()
        if not secrets.compare_digest(self.headers.get('Authorization','').encode(), expected):
            return self.reply({'error':'Invalid grader key'},401)
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0 < length <= 20000:
                return self.reply({'error':'Invalid request size'},413)
            body=json.loads(self.rfile.read(length))
            if any(not isinstance(body[k],str) or len(body[k])>2000 for k in ['premise','hypothesis']):
                raise ValueError('Invalid fields')
            return self.reply({'grade':predict(COUNT,body),'scope':COUNT['scope']})
        except (ValueError,KeyError,TypeError):
            return self.reply({'error':'Use premise and hypothesis from the structured count benchmark.'},422)

if __name__=='__main__':
    if not os.environ.get('GRADER_API_KEY'):
        raise SystemExit('Set GRADER_API_KEY first.')
    ThreadingHTTPServer((os.environ.get('HOST','127.0.0.1'),int(os.environ.get('PORT','8000'))),Handler).serve_forever()
