import json
import os
from threading import Thread
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException

from backend import voice


class Fake(BaseHTTPRequestHandler):
    seen = []
    status = 200

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self.seen.append((self.path, self.headers["Authorization"], body))
        self.send_response(self.status)
        self.end_headers()
        self.wfile.write(b"mp3" if "speech" in self.path else '{"text": " বেতন ৩০০ ডলার "}'.encode())

    def log_message(self, *args):
        pass


class Voice(TestCase):
    def setUp(self):
        Fake.seen, Fake.status = [], 200
        server = HTTPServer(("127.0.0.1", 0), Fake)
        Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.enterContext(patch.dict(os.environ, {
            "OPENAI_API_KEY": "test", "PK_OPENAI_URL": f"http://127.0.0.1:{server.server_port}"}))
        voice.say.cache_clear()

    def test_audio_becomes_text(self):
        self.assertEqual(voice.transcribe(b"sound", "webm", "bn"), "বেতন ৩০০ ডলার")
        path, key, body = Fake.seen[0]
        self.assertEqual((path, key), ("/audio/transcriptions", "Bearer test"))
        for part in (b"gpt-transcribe", b'name="languages[]"\r\n\r\nbn', b'filename="a.webm"', b"sound"):
            self.assertIn(part, body)

    def test_the_same_words_are_bought_once(self):
        self.assertEqual(voice.say("এখন টাকা দেবেন না", "bn"), b"mp3")
        voice.say("এখন টাকা দেবেন না", "bn")
        self.assertEqual(len(Fake.seen), 1)
        self.assertEqual(json.loads(Fake.seen[0][2])["input"], "এখন টাকা দেবেন না")

    def test_a_refusal_shows_only_its_status(self):
        Fake.status = 401
        with self.assertRaises(HTTPException) as caught:
            voice.say("private words", "en")
        self.assertEqual((caught.exception.status_code, caught.exception.detail), (502, "voice_401"))
