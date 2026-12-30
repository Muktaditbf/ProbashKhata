from copy import deepcopy
import json
import unittest

from backend.engine import Check, analyze, trade_name
from backend.permissions import FILE, PERMISSIONS, validate


def offer(row, job, pay="", **changes):
    y, m, d = row["date"].split("-")
    parts = dict(rl=row["rl"], memo=row["memo"], date=f"{d}-{m}-{y}", country=row["country"][0],
                 employer=job.employer, role=job.role)
    return " | ".join({**parts, **changes}.values()) + " " + pay


class Permissions(unittest.TestCase):
    def test_every_row_finds_only_its_own_letter(self):
        for row in PERMISSIONS:
            for job in row["jobs"]:
                with self.subTest(memo=row["memo"], role=job.role):
                    r = analyze(Check(offer=offer(row, job)))
                    self.assertEqual(r["reference"], [job.employer, job.role, job.low])
                    self.assertEqual(r["url"], row["url"])
                    self.assertEqual(r["permission"]["currency"], row["currency"])
                    self.assertEqual((r["fee"] or {}).get("limit"), (row["fee"] or {}).get("limit"))

    def test_any_missing_identifier_withholds_the_row(self):
        for row in PERMISSIONS:
            for key in ("rl", "memo", "date", "country", "employer", "role"):
                if key == "country" and row["country"][0] in row["jobs"][0].employer:
                    continue
                r = analyze(Check(offer=offer(row, row["jobs"][0], **{key: ""})))
                self.assertIsNone(r["reference"], (row["memo"], key))
                self.assertIsNone(r["fee"])

    def test_another_agency_or_employer_cannot_borrow_a_letter(self):
        first, second = PERMISSIONS[0], PERMISSIONS[3]
        for changed in (offer(first, first["jobs"][0], rl=second["rl"]),
                        offer(first, first["jobs"][0]) + second["jobs"][0].employer,
                        offer(first, first["jobs"][0]) + second["memo"]):
            self.assertIsNone(analyze(Check(offer=changed))["reference"])

    def test_dates_and_countries_in_bengali(self):
        row = PERMISSIONS[0]
        text = offer(row, row["jobs"][0], date="৩০ ডিসেম্বর ২০২৬", country="ভিয়েতনাম")
        for form in (text, text.replace("\u09df", "\u09af\u09bc")):
            self.assertTrue(analyze(Check(offer=form))["reference"])

    def test_pay_is_compared_only_on_the_same_basis(self):
        def result(basis, pay):
            row = next(r for r in PERMISSIONS if r["basis"] == basis and r["currency"] == "USD")
            r = analyze(Check(offer=offer(row, row["jobs"][0], pay)))
            return r["status"], r["delta"]
        # The letter allows 350 to 400 basic a month.
        self.assertEqual(result("basic_monthly", "Basic USD 380/month"), ("matched", 0))
        self.assertEqual(result("basic_monthly", "Basic USD 450/month"), ("mismatch", 50))
        self.assertEqual(result("basic_monthly", "Basic USD 300/month"), ("mismatch", -50))
        self.assertEqual(result("basic_monthly", "Salary USD 450/month"), ("unverified", None))
        self.assertEqual(result("monthly", "Salary USD 350/month"), ("mismatch", 50))
        self.assertEqual(result("monthly", "Basic USD 350/month"), ("unverified", None))
        self.assertEqual(result("stated", "Basic USD 900/month"), ("unverified", None))

    def test_foreign_currency_is_not_compared(self):
        for row in PERMISSIONS:
            if row["currency"] != "USD":
                r = analyze(Check(offer=offer(row, row["jobs"][0], "Basic USD 650/month")))
                self.assertIsNone(r["delta"])
                self.assertEqual(r["alternatives"], [])

    def test_written_pay_is_never_called_missing(self):
        for pay in ("EUR 650", "650 Euro", "৬৫০ ইউরো", "SAR 1200", "১২০০ রিয়াল", "USD 300-400", "$400"):
            self.assertEqual(analyze(Check(offer="Driver " + pay))["status"], "unverified", pay)
        for text in ("Driver", "Driver 24 months", "Eurozone 24 jobs"):
            self.assertEqual(analyze(Check(offer=text))["status"], "missing", text)

    def test_contract_gap_without_an_official_row(self):
        def gap(contract):
            return analyze(Check(offer="ABC Company Driver Basic USD 400/month", contract=contract))
        r = gap("ABC Company Driver Basic USD 300/month")
        self.assertEqual((r["gap"], r["change"], r["contractMonthly"]), (-100, None, True))
        for other in ("", "USD 300", "Basic USD 300 per day",
                      "Mastermind One Plus Doo Basic USD 300/month"):
            self.assertIsNone(gap(other)["gap"], other)

    def test_agency_name_form(self):
        self.assertEqual(trade_name("M/S. R.S. Linkers Limited"), trade_name("RS LINKERS LTD"))
        self.assertNotEqual(trade_name("Khulna Overseas"), trade_name("Khulna Travels"))
        for name, status in (("M/S Mihir Overseas Ltd.", "listed"), ("মিহির ওভারসীজ", "name_unchecked"),
                             ("Mihir Travels", "conflict")):
            r = analyze(Check(offer="RL2818\nAgency: " + name))
            self.assertEqual(r["agencyStatus"], status, name)

    def test_bad_data_stops_the_server(self):
        good = json.loads(FILE.read_text(encoding="utf8"))
        changes = [("url", "https://example.com/a.pdf"), ("rl", "RL999999"), ("currency", "XXX"),
                   ("basis", "weekly"), ("date", "2027-01-01"), ("jobs", []),
                   ("jobs", [["Name A12345678", "Role", 1, 1]]), ("jobs", [["A", "B", 5, 1]]),
                   ("fee", {"limit": 10, "clause": "", "pages": [1]}), ("memo", good["records"][1]["memo"])]
        for key, value in changes:
            data = deepcopy(good)
            data["records"][0][key] = value
            with self.assertRaises(ValueError, msg=key):
                validate(data)
