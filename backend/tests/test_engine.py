import json, unittest
from pathlib import Path
from backend.engine import analyze, Check, budget, Budget

S = json.loads((Path(__file__).parents[2] / "shared/sample.json").read_text())


def run(text):
    return analyze(Check(offer=text, contract=S["contract"]))


class Rules(unittest.TestCase):
    def test_offer(self):
        a = run(S["offer"])
        self.assertEqual(
            (a["delta"], a["change"], a["cross"][0]), (45, -45, "Builder B")
        )
        self.assertEqual(run(S["offer"].replace("345", "৩০০"))["status"], "matched")

    def test_equivalent_bengali_spellings(self):
        for name in ["ভি\u09dfেতনাম", "ভি\u09af\u09bcেতনাম"]:
            self.assertEqual(run(S["offer"].replace("Vietnam", name))["status"], "mismatch")
        self.assertEqual(run("RL2062\nAgency: Other")["agencyStatus"], "conflict")

    def test_unknown(self):
        for t in ("Basic", "Plastic Technician", "RL-DEMO", "Vietnam", "DEMO-01"):
            self.assertEqual(run(S["offer"].replace(t, ""))["status"], "unverified")

    def test_different_salary_basis(self):
        for v in ("Gross", "Weekly", "Net pay"):
            self.assertIsNone(run(S["offer"].replace("Basic", v))["delta"])

    def test_no_pressure(self):
        self.assertNotIn("pay_now", [c["kind"] for c in run("অগ্রিম লাগবে না")["clauses"]])

    def test_published(self):
        result = run(
            "RL2062 Vietnam 048.31.0016.26.348 29-12-2026 ACT Construction Company Limited | Construction Technician USD 345"
        )
        self.assertEqual(result["reference"][2], 345)
        self.assertEqual(result["pay"],345)
        self.assertIsNone(result["delta"])

    def test_math(self):
        for wage, months, net in [
            (345, 24, 9600),
            (300, 32, -120000),
            (350, 23, 24000),
            (175, None, -480000),
        ]:
            x = budget(Budget(wage=wage, **S))
            self.assertEqual((x["months"], x["balance"]), (months, net))
