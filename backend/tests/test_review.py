import unittest
from datetime import date
from backend.engine import Check, analyze, Budget, budget

ROW = ("RL2062 Vietnam 048.31.0016.26.348 29-12-2026 "
       "ACT Construction Company Limited | Construction Technician USD 345")


def review(text):
    return analyze(Check(offer=text))


class Review(unittest.TestCase):
    def test_agency(self):
        self.assertFalse(review("RL2062\nAgency: Other")["license"])
        self.assertTrue(review("RL2062\nAgency: Sundarban  Overseas")["license"])
        self.assertFalse(review("RL2062\nএজেন্সি: অন্য প্রতিষ্ঠান")["license"])
        self.assertFalse(review("RL2062\nAgency: SUNDARBAN OVERSEAS\nAgency: Other")["license"])

    def test_expiry(self):
        from backend.engine import agency_status
        self.assertEqual(agency_status("RL2062", "", date(2028, 5, 31)), "listed")
        self.assertEqual(agency_status("RL2062", "", date(2028, 6, 1)), "expired")
        self.assertEqual(agency_status("RL9999", "", date(2026, 12, 31)), "unknown")

    def test_source(self):
        for old, new in [("048.31.0016.26.348", "048 0016 348"),
                         ("2026", "20260"), ("Vietnam", "Vietnamese"),
                         ("USD", "Plastic Product Production Technician USD")]:
            self.assertIsNone(review(ROW.replace(old, new))["reference"], new)
        self.assertIsNotNone(review(ROW.replace("29-12-2026", "২৯ ডিসেম্বর ২০২৬"))["reference"])

    def test_pressure(self):
        for warning in ["Do not pay today", "Don't send today", "আজই টাকা দেবেন না",
                        "আজই send করবেন না", "Today do not send money"]:
            self.assertFalse(review(warning)["clauses"], warning)
            hits = review(warning + "। Send money today")["clauses"]
            self.assertEqual([h["quote"] for h in hits], ["Send money today"])

    def test_ranges(self):
        for pay in ["USD 300 to 350", "300–350 USD", "৩০০ থেকে ৩৫০ ডলার"]:
            self.assertIsNone(review(pay)["pay"], pay)
        for pay in ["USD 300 - 29-12-2026", "2026-12-29 - 300 USD"]:
            self.assertEqual(review(pay)["pay"], 300)

    def test_zero(self):
        self.assertIsNone(budget(Budget(wage=300, cost=10, rate=1,
                                        living=300, family=0, months=12))["months"])
