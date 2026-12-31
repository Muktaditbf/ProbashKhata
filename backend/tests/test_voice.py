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
    words = " বেতন ৩০০ ডলার "

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.seen.append((self.path, self.headers["x-goog-api-key"], body))
        self.send_response(self.status)
        self.end_headers()
        part = {"inlineData": {"data": "d2F2"}} if "tts" in self.path else {"text": self.words}
        self.wfile.write(json.dumps({"candidates": [{"content": {"parts": [part]}}]}).encode())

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
            "GEMINI_API_KEY": "test", "PK_GEMINI_URL": f"http://127.0.0.1:{server.server_port}/"}))
        voice.say.cache_clear()

    def test_audio_becomes_text(self):
        self.assertEqual(voice.transcribe(b"sound", "audio/webm", "bn"), "বেতন ৩০০ ডলার")
        path, key, body = Fake.seen[0]
        self.assertEqual((path, key), ("/gemini-3.5-flash-lite:generateContent", "test"))
        self.assertEqual(body["contents"][0]["parts"][0]["inlineData"], {"mimeType": "audio/webm", "data": "c291bmQ="})

    def test_silence_is_not_written_down(self):
        with patch.object(Fake, "words", "NONE."):
            self.assertEqual(voice.transcribe(b"hum", "audio/webm", "bn"), "")

    def test_the_same_words_are_asked_once(self):
        self.assertEqual(voice.say("এখন টাকা দেবেন না"), b"wav")
        voice.say("এখন টাকা দেবেন না")
        self.assertEqual(len(Fake.seen), 1)

    def test_a_refusal_shows_only_its_status(self):
        Fake.status = 401
        with self.assertRaises(HTTPException) as caught:
            voice.say("private words")
        self.assertEqual((caught.exception.status_code, caught.exception.detail), (502, "voice_401"))
