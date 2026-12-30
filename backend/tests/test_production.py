"""Runtime contract and production configuration. No connection to the live database."""

import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch

from backend.main import app
from backend.accounts import cookie


class Release(unittest.TestCase):
    def test_contract(self):
        schema = Path(__file__).parents[2] / "shared" / "openapi.json"
        self.assertEqual(app.openapi(), json.loads(schema.read_text()))

    def test_secure_cookie_name(self):
        with patch.dict(os.environ, PK_ENV="production"):
            self.assertEqual(cookie(), "__Host-pk")
