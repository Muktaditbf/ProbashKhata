from datetime import date
import unittest

from backend.engine import analyze, Check


JOB = "আরএল-২০৬২ Vietnam 048.31.0016.26.348 29-12-2026 CQS Precision Die Casting INC | Mechanical Machine Technician USD 304"


class Verification(unittest.TestCase):
    def test_published_terms_belong_to_one_permission(self):
        report = analyze(Check(offer=JOB))
        self.assertEqual(report["reference"][2], 304)
        self.assertEqual(report["fee"]["limit"], 167000)
        self.assertIsNone(report["delta"])
        for key in ["29-12-2026", "Vietnam", "CQS", "048.31.0016.26.348"]:
            self.assertIsNone(analyze(Check(offer=JOB.replace(key, "")))["fee"])
        self.assertIsNone(analyze(Check(offer=JOB+"\nAgency: Other"))["fee"])

    def test_multiple_salary_rows_do_not_choose_first(self):
        x = JOB.replace("CQS Precision Die Casting INC | Mechanical Machine Technician",
                        "ACT Construction Company Limited | Construction Technician")
        self.assertIsNone(analyze(Check(offer=x))["cross"])
        self.assertEqual(len(analyze(Check(offer=x))["alternatives"]), 2)

    def test_duration_is_not_a_salary_basis(self):
        x = "DEMO-01 RL-DEMO Vietnam Factory A Plastic Technician Basic USD 300 | 24 months"
        self.assertIsNone(analyze(Check(offer=x))["delta"])

    def test_annual_leave_and_hours_do_not_change_monthly_pay(self):
        base = "DEMO-01 RL-DEMO Vietnam Factory A Plastic Technician | Basic USD 300/month"
        for term in ("Annual leave: 12 days", "8 hours per day", "দৈনিক ৮ ঘণ্টা"):
            self.assertEqual(analyze(Check(offer=base+" | "+term))["status"], "matched")
        self.assertIsNone(analyze(Check(offer=base.replace("/month", " per day")))["delta"])

    def test_terms_compare_only_same_job_and_units(self):
        offer = "DEMO-01 RL-DEMO Vietnam Factory A Plastic Technician | 8 hours/day | 24 months | Free food"
        contract = "Factory A Plastic Technician | 48 hours/week | 12 months | Food at employee's expense"
        result = analyze(Check(offer=offer, contract=contract))
        self.assertEqual(result["terms"]["hours"]["status"], "unverified")
        self.assertEqual(result["terms"]["months"]["status"], "mismatch")
        self.assertEqual(result["terms"]["food"]["status"], "mismatch")
        self.assertEqual(sum(result["counts"].values()), len(result["terms"]))
        for suffix in (" | Builder B", " | 6 months"):
            result = analyze(Check(offer=offer, contract=contract+suffix))
            self.assertEqual(result["terms"]["months"]["status"], "unverified")

    def test_second_permission_and_ambiguous_memos(self):
        older = ("RL2062 Vietnam 06-12-2026 048.31.0016.26.301 Branch of Nhat Nam "
                 "Mechanical Company Limited Mechanical Engineering Technician USD 532")
        r = analyze(Check(offer=older))
        self.assertIn("924f5117", r["url"])
        self.assertEqual(r["reference"][2], 532)
        self.assertEqual(r["fee"]["pages"], [1])
        for other in (older.replace("06-12", "29-12"), older+" 048.31.0016.26.348"):
            self.assertIsNone(analyze(Check(offer=other))["reference"])

    def test_directory_does_not_authorize_collection(self):
        from backend.registry import DIRECTORY, CHECKED
        from backend.engine import agency_status
        self.assertGreater(len(DIRECTORY), 2000)
        for rl, (_, status, expiry) in DIRECTORY.items():
            outcome = agency_status(rl, "", CHECKED)
            self.assertEqual(outcome == "listed", status == "Active" and expiry >= CHECKED)
        self.assertIsNone(analyze(Check(offer="RL1394"))["fee"])

    def test_directory_rejects_partial_or_duplicate_imports(self):
        from backend.registry import candidate, DirectoryTable, SOURCE, validate
        html = "<tr><td>RL1234</td><td>Example</td><td>private</td><td>12345678</td><td>Active</td><td>31/Dec/2026</td></tr>"
        parser = DirectoryTable()
        parser.feed(html)
        self.assertEqual(parser.rows, [["RL1234", "Example", "Active", "2026-12-31"]])
        with self.assertRaises(ValueError):
            candidate(html)
        with self.assertRaises(ValueError):
            validate(dict(source=SOURCE, checked="2026-12-31", records=parser.rows*2))


class Imports(unittest.TestCase):
    def test_receipt(self):
        from backend.receipts import receipt
        data = receipt(["মোট টাকা: ১,৬৭,০০০ টাকা\nতারিখ: ৩১/১২/২০২৬", "Purpose: Medical"])
        self.assertEqual(data["fields"]["amount"]["value"], "167000.0")
        self.assertEqual(data["fields"]["date"]["value"], "2026-12-31")
        self.assertEqual(data["fields"]["purpose"]["page"], 2)

    def test_ambiguous_payment(self):
        from backend.receipts import receipt
        for text in ["Amount: USD 320", "Total paid: 450", "Amount: BDT 30,00",
                     "Paid: BDT 100\nAmount paid: BDT 200", "Paid: BDT 50-60"]:
            result = receipt([text])
            self.assertNotIn("amount", result["fields"])
            self.assertIn("amount", result["invalid"])

    def test_confidence_preserves_lines(self):
        from backend.documents import parse_words
        scores = []
        text = parse_words("header\n5\t1\t1\t1\t1\t1\t0\t0\t4\t5\t90.3\tBasic\n"
                           "5\t1\t1\t1\t2\t1\t0\t0\t4\t5\t32.5\tUSD", scores)
        self.assertEqual(text, "Basic\nUSD")
        self.assertEqual(scores, [("Basic",90.3),("USD",32.5)])
