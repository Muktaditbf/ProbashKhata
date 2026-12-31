"""Reports are counted by separate connections, kept as codes and never called proof."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException

from backend import watch
from backend.database import Database

PAPER = "মালয়েশিয়া। RL 1503। আজই ৫০,০০০ টাকা বিকাশ করুন 01700-000000। রসিদ পরে দেব।"
NUMBER = "01700000000"


def visitor(host):
    return watch.reporter(SimpleNamespace(client=SimpleNamespace(host=host)))


class Watch(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, PK_LIVE="0"))
        self.file = Path(self.enterContext(TemporaryDirectory())) / "db"
        self.db = Database(str(self.file))
        self.db.migrate()

    def send(self, host, offer="", phone=NUMBER, reasons=("no_job",)):
        watch.save(self.db, visitor(host), watch.Report(offer=offer, phone=phone, reasons=list(reasons)))

    def seen(self, host="9.9.9.9", offer="", phone=NUMBER):
        return watch.look(self.db, visitor(host), watch.Lookup(offer=offer, phone=phone))

    def test_signs_and_advice(self):
        self.assertEqual({x["kind"] for x in watch.flags(PAPER)}, {"cash_now", "wallet", "no_receipt"})
        self.assertEqual(watch.flags("কাউকে টাকা দেবেন না। Never pay without receipt. বিকাশে টাকা পাঠাবেন না।"), [])
        self.assertEqual(watch.flags("Machine Operator, monthly basic salary MYR 1700"), [])

    def test_number_forms(self):
        for text in ("01700-000000", "+88 01700 000000".replace("88 ", "88"), "০১৭০০০০০০০০", "8801700000000"):
            self.assertEqual(watch.phones(text), [NUMBER], text)
        self.assertEqual(watch.phones("A 12345678901234 and 0123456"), [])

    def test_more_people_make_it_stronger(self):
        self.assertEqual(self.seen()["level"], "none")
        for host, level in (("1.1.1.1", "some"), ("1.1.1.1", "some"), ("2.2.2.2", "some"), ("3.3.3.3", "strong")):
            self.send(host)
            self.assertEqual(self.seen()["level"], level)
        self.assertEqual(self.seen()["seen"][0]["people"], 3)

    def test_one_network_counts_once_on_ipv6(self):
        self.send("2001:db8::1")
        self.send("2001:db8::2")
        self.assertEqual(self.seen()["seen"][0]["people"], 1)

    def test_one_number_with_many_licences(self):
        for n, rl in enumerate((11, 12, 13)):
            self.send("1.1.1.1", offer=f"RL {rl}")
        found = self.seen()
        self.assertEqual((found["seen"][0]["licences"], found["level"]), (3, "strong"))

    def test_undo_and_evidence(self):
        self.send("1.1.1.1", offer=PAPER)
        found = self.seen("1.1.1.1", PAPER)["seen"]
        self.assertEqual([(x["kind"], x["people"], x["backed"], x["mine"]) for x in found],
                         [("phone", 1, 1, True), ("agency", 1, 1, True)])
        watch.drop(self.db, visitor("2.2.2.2"), watch.Lookup(offer=PAPER))
        self.assertEqual(self.seen()["seen"][0]["people"], 1)
        watch.drop(self.db, visitor("1.1.1.1"), watch.Lookup(offer=PAPER))
        self.assertEqual(self.seen()["seen"][0]["people"], 0)

    def test_nothing_readable_is_stored(self):
        self.send("1.1.1.1", offer=PAPER)
        raw = self.file.read_bytes()
        for secret in (NUMBER, "1.1.1.1", "RL1503", "বিকাশ"):
            self.assertNotIn(secret.encode(), raw)

    def test_limits(self):
        for n in range(watch.DAILY):
            self.send("1.1.1.1", phone=f"0170000000{n}")
        with self.assertRaises(HTTPException) as caught:
            self.send("1.1.1.1", phone="01800000000")
        self.assertEqual(caught.exception.status_code, 429)
        for phone in ("12345", ""):
            with self.assertRaises(HTTPException):
                self.send("2.2.2.2", phone=phone)

    def test_old_reports_fade(self):
        with patch.object(watch.time, "time", return_value=1):
            self.send("1.1.1.1")
        self.assertEqual(self.seen()["seen"][0]["people"], 0)

    def test_production_needs_its_own_key(self):
        with patch.dict(os.environ, PK_ENV="production"):
            self.assertIsNone(watch.key())
            self.assertFalse(watch.look(self.db, "", watch.Lookup(offer=PAPER))["on"])
