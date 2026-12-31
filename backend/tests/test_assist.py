"""Google is replaced here. A value stays only if its quote supports it, and doubt is never hidden."""
import json
import os
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException

from backend import assist
from backend.engine import Check, analyze


def answer(**values):
    return [{"text": json.dumps({k: dict(zip(("value", "quote"), values.get(k, ("", "")))) for k in assist.FIELDS})}]


class Assist(TestCase):
    def read(self, first, second, text=""):
        replies = {assist.MODELS[0][0]: first, assist.MODELS[1][0]: second}

        def ask(model, *_):
            if replies.get(model) is None:
                raise HTTPException(502, "x")
            return replies[model]
        with patch.object(assist, "ask", ask):
            return assist.read([], text)["found"]

    def test_agreement_and_doubt(self):
        found = self.read(answer(pay=("2700", "২,৭০০ রিঙ্গিত"), country=("Malaysia", "মালয়েশিয়া")),
                          answer(pay=("1500", "১৫০০ রিঙ্গিত"), country=("malaysia", "মালয়েশিয়া")))
        self.assertEqual((found["pay"]["value"], found["pay"]["other"], found["pay"]["agreed"]), ("2700", "1500", False))
        self.assertTrue(found["country"]["agreed"])
        self.assertFalse(self.read(answer(job=("Cook", "Cook")), None)["job"]["agreed"])

    def test_unsupported_values_are_dropped(self):
        found = self.read(answer(pay=("2700", "700 only"), employer=("0000 000", "0000 000"), licence=("RL9", "RL9"),
                                 currency=("ringgit", "x"), job=("Cook", "")), None)
        self.assertEqual(found, {})
        self.assertEqual(self.read(answer(employer=("Red River", "Red River")), None, "Work at Blue Mill"), {})

    def test_total_wait_is_bounded(self):
        waits, clock = [], [0]

        def ask(model, parts, config, timeout):
            waits.append(timeout)
            clock[0] += timeout
            raise HTTPException(502, "voice_offline")
        with patch.object(assist, "ask", ask), patch.object(assist.time, "monotonic", lambda: clock[0]):
            self.assertIsNone(assist.one(assist.MODELS[0], [], ""))
        self.assertEqual(waits, [assist.WAIT])

    def test_all_models_down(self):
        with self.assertRaises(HTTPException):
            self.read(None, None)

    def test_private_numbers_stay_here(self):
        text = assist.masked("Call ০১৭০০-০০০০০০, passport AB1234567, NID 1234567890123, pay MYR 1,900")
        self.assertEqual(text, "Call [number], passport [number], NID [number], pay MYR 1,900")

    def test_confirmed_facts_reach_the_rules(self):
        scan = "খালায়েনিয়া MYR 21700 MYR 5\nCountry: Malaysia\nEmployer: Red River\nPosition: Packing\nConfirmed pay: monthly basic salary MYR 2700"
        found = analyze(Check(offer=scan))
        self.assertEqual((found["destination"], found["localPay"], found["stated"]["employer"], found["stated"]["jobs"]),
                         ("MY", {"currency": "MYR", "amount": 2700.0}, "Red River", ["Packing"]))
