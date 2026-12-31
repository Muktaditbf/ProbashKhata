"""The files handed to evaluators in test-files/ must give the answers its README promises."""
from pathlib import Path
import unittest

from backend.engine import Check, analyze
from backend.evidence import payslip
from backend.reader import read_file
from backend.receipts import receipt
from backend.watch import flags

FILES = Path(__file__).parents[2] / "test-files"


def text(start):
    path = next(FILES.glob(start + "-*"))
    return path.read_text(encoding="utf-8") if path.suffix == ".txt" else "\n".join(read_file(path.read_bytes())[0])


def signs(value):
    return {flag["kind"] for flag in flags(value)}


class Samples(unittest.TestCase):
    def test_contract_lowers_the_offered_pay(self):
        for offer, contract, change in (("01", "02", -45), ("03", "04", -200)):
            with self.subTest(offer):
                result = analyze(Check(offer=text(offer), contract=text(contract)))
                self.assertEqual(result["change"] or result["gap"], change)

    def test_scam_message_is_warned_and_ordinary_offer_is_not(self):
        self.assertEqual(signs(text("05")), {"cash_now", "wallet", "no_interview", "guarantee", "secret", "no_receipt"})
        self.assertEqual(signs(text("06")), set())

    def test_missing_pay_stays_unknown(self):
        result = analyze(Check(offer=text("07")))
        self.assertEqual((result["destination"], result["pay"], result["localPay"]), ("QA", None, None))

    def test_payslip_and_receipt(self):
        slip = payslip([text("08")])["fields"]
        self.assertEqual((slip["basic"]["value"], slip["deductions"]["value"], slip["net"]["value"]), (2000, 450, 1900))
        self.assertEqual(float(receipt([text("09")])["fields"]["amount"]["value"]), 8500)

    def test_official_row_and_shaded_photo(self):
        result = analyze(Check(offer=text("10")))
        self.assertEqual((result["status"], result["fee"]["limit"]), ("matched", 166640))
        self.assertEqual(analyze(Check(offer=text("11")))["localPay"], {"currency": "SAR", "amount": 1000.0})


if __name__ == "__main__":
    unittest.main()
