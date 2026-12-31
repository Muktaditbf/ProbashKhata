"""Wordings that were once misread. Names and numbers are invented."""
import unittest

from backend import watch
from backend.engine import Check, analyze
from backend.evidence import payslip


def read(text):
    r = analyze(Check(offer=text))
    pay = r["localPay"] or ({"currency": "USD", "amount": r["pay"]} if r["pay"] else None)
    return r["destination"], pay and (pay["currency"], pay["amount"])


class Accuracy(unittest.TestCase):
    def test_country_and_pay(self):
        for text, *expected in (
            ("কুয়েতে ক্লিনার, মাসিক বেতন ৭৫ দিনার", "KW", ("KWD", 75)),
            ("Urgent Kuwait cleaner. Salary KD 75", "KW", ("KWD", 75)),
            ("ওমানের মাস্কাটে দর্জি, মাসিক বেতন ওমানি রিয়াল ৯০", "OM", ("OMR", 90)),
            ("ইতালির রোমে কাজ, মাসে ১০০০ ইউরো বেতন", "IT", ("EUR", 1000)),
            ("লিবিয়াতে ফিটার, মাসিক বেতন ৬০০ মার্কিন ডলার", "LY", ("USD", 600)),
            ("দক্ষিণ কোরিয়াতে মাসিক বেতন ২০,১০,৫৮০ ওন", "KR", ("KRW", 2010580)),
            # The basic wage, not the overtime, the fee or the total.
            ("Riyadh: salary SAR 1,400, OT SAR 9 per hour, visa fee BDT 350,000", "SA", ("SAR", 1400)),
            ("saudi arabia salary sar 1200/-", "SA", ("SAR", 1200)),
            ("Salary- 1200 riyal\nCountry- Saudi Arabia\nFood- 200 riyal", "SA", ("SAR", 1200)),
            ("Malaysia, Johor factory, basic RM1700", "MY", ("MYR", 1700)),
            # Unclear pay stays unknown.
            ("Saudi salary 1200-1500 riyal", "SA", None),
            ("Kuwait driver salary 120 KD, after 6 months 140 KD", "KW", None),
            ("লন্ডনে কেয়ার ভিসা, যুক্তরাজ্য। বার্ষিক বেতন £23,000", "GB", None),
            ("Malaysia: gross salary RM 2,400", "MY", None),
            # "Bhd" in a company name is not Bahraini money.
            ("Malaysia. Employer: Blue Mill Sdn. Bhd. 20 workers", "MY", None),
        ):
            with self.subTest(text):
                self.assertEqual(list(read(text)), expected)

    def test_pay_deep_in_a_long_paper(self):
        for pay in ("Basic USD 345/month", "Monthly salary USD 345", "USD 345 per month"):
            with self.subTest(pay):
                self.assertEqual(read("line\n" * 200 + pay)[1], ("USD", 345))
        # A fee is not pay, however long the paper is.
        self.assertIsNone(read("line\n" * 200 + "Visa stamping USD 80")[1])

    def test_contract_pays_less_in_its_own_currency(self):
        paper = "Malaysia. Employer: Blue Mill. Position: Packer. Basic monthly salary MYR {}"
        r = analyze(Check(offer=paper.format("1,700"), contract=paper.format("1,500")))
        self.assertEqual((r["gap"], r["contractMonthly"]), (-200, True))
        self.assertIsNone(analyze(Check(offer=paper.format("1,700"), contract="Malaysia. Monthly gross salary MYR 1,500"))["gap"])

    def test_signs(self):
        for text, expected in (
            ("ভিসা প্রসেসিং এর জন্য ৩০ হাজার টাকা অগ্রিম দিবেন", {"pay_first"}),
            ("No experience, no interview, direct flight", {"no_interview"}),
            ("All recruitment fees will be paid by the employer", set()),
            ("সরকারি ফি ব্যাংকের মাধ্যমে পে-অর্ডারে জমা দিতে হবে", set()),
            ("দালালের কাছে টাকা দেবেন না", set()),
        ):
            with self.subTest(text):
                self.assertEqual({f["kind"] for f in watch.flags(text)}, expected)

    def test_banglish(self):
        """Bangla typed in English letters, as brokers write."""
        for text, country, pay, signs in (
            ("Vai Malaysia te lok lagbe, beton 1700 ringgit, thaka free. Interview Dhaka te.", "MY", ("MYR", 1700), set()),
            ("Kuwait cleaner, beton 75 KD. Dalal ke taka diben na.", "KW", ("KWD", 75), set()),
            ("Jordan operator, beton 125 dinar, kono taka lagbe na.", "JO", ("JOD", 125), set()),
            ("Dubai cleaner, betan 900 dirham. Aj CV pathan, interview kal.", "AE", ("AED", 900), set()),
            ("Oman e lok lagbe, beton 110 rial. Age kaj er obhiggota lagbe.", "OM", ("OMR", 110), set()),
            ("Saudi visa ready, 2 lakh taka advance lagbe.", "SA", None, {"pay_first"}),
            ("Malaysia jete ajkei 20 hajar taka bkash koren.", "MY", None, {"cash_now", "wallet"}),
            ("Qatar er visa. Rosid dewa hobe na, taka den.", "QA", None, {"no_receipt"}),
            ("Oman er visa. Kauke bolben na.", "OM", None, {"secret"}),
        ):
            with self.subTest(text):
                self.assertEqual(read(text), (country, pay))
                self.assertEqual({f["kind"] for f in watch.flags(text)}, signs)

    def test_one_demand_is_one_sign(self):
        kinds = [f["kind"] for f in watch.flags("আজই ৫০ হাজার টাকা পাঠান, রসিদ পরে।")]
        self.assertEqual(kinds, ["cash_now", "no_receipt"])

    def test_payslip_currency(self):
        slip = "Payslip\nBasic pay {0}1,200.00\nAllowances {0}100.00\nOvertime {0}50.00\nDeductions {0}30.00\nNet pay {0}1,320.00"
        for mark, currency in (("SGD ", "SGD"), ("RM ", "MYR"), ("$", None), ("", None)):
            with self.subTest(mark):
                basic = payslip([slip.format(mark)])["fields"]["basic"]
                self.assertEqual((basic["value"], basic["currency"]), (1200, currency))


if __name__ == "__main__":
    unittest.main()
