"""Shapes seen in real notices and contracts. The names here are invented."""
from io import BytesIO
from unittest import TestCase

from PIL import Image

from backend.documents import DocumentError, extract_pages
from backend.engine import Check, analyze
from backend.stated import stated

NOTICE = """সরকারিভাবে মালয়েশিয়ায় কর্মী নিয়োগ
পদের নাম সংখ্যা | মাসিক মূল বেতন আবেদনের লিংক
১. | সহকারী (Operations Assistant) ১১২ ১৭০০ আরএম
২. | কর্মী (Technical Skill Workers) | জন | {second} আরএম
২। কর্মঘন্টা দৈনিক ০৮ (আট) ঘণ্টা, সপ্তাহে ০৬ (ছয়) দিন;
নির্বাচিত কর্মীকে কোন পর্যায়ে কোন অর্থ ব্যয় করতে হবে না"""


class Originals(TestCase):
    def test_pay_in_a_table(self):
        result = analyze(Check(offer=NOTICE.format(second="১৭০০")))
        self.assertEqual(result["localPay"], {"currency": "MYR", "amount": 1700.0})
        self.assertIn("no_worker_cost", {c["kind"] for c in result["clauses"]})

    def test_names_are_read_as_written(self):
        text = "মালয়েশিয়ার RED RIVER SUPPLY (MALAYSIA) SDN. BHD. কোম্পানি-এর অধীনে\n" + NOTICE.format(second="১৭০০")
        self.assertEqual(stated(text), {"employer": "RED RIVER SUPPLY (MALAYSIA) SDN. BHD.",
                                        "jobs": ["Operations Assistant", "Technical Skill Workers"], "boesl": False})
        self.assertIsNone(analyze(Check(offer=text))["reference"])

    def test_blank_form_and_two_employers_give_no_name(self):
        self.assertEqual(stated("Employer: ________\nPosition: ......")["jobs"], [])
        self.assertIsNone(stated("Employer: ________")["employer"])
        self.assertIsNone(stated("Employer: Red Mill\nCompany: Blue Mill")["employer"])
        self.assertEqual(stated("Agency: Star Overseas Ltd RL-12")["employer"], None)

    def test_one_line_message(self):
        text = "Brunei. Red Mill Sdn. Bhd. Monthly basic salary BND 600. Agency: BOESL RL-0147. Call today"
        result = analyze(Check(offer=text))
        self.assertEqual(result["localPay"], {"currency": "BND", "amount": 600.0})
        self.assertEqual(result["stated"]["employer"], "Red Mill Sdn. Bhd.")
        self.assertEqual(result["agencyStatus"], "listed")

    def test_two_different_rows_stay_open(self):
        self.assertIsNone(analyze(Check(offer=NOTICE.format(second="১৯০০")))["localPay"])

    def test_pay_in_a_long_contract_given_as_the_offer(self):
        text = "Doha, Qatar. 3. Basic Monthly Salary : 400 US $(four hundred US Dollar)\n" + \
            "Overtime is paid weekly at gross rates. " * 20
        result = analyze(Check(offer=text))
        self.assertEqual((result["pay"], result["monthly"]), (400, True))

    def test_a_phone_photo_is_not_refused_for_its_size(self):
        file = BytesIO()
        Image.new("RGB", (8000, 6000), "white").save(file, "JPEG")
        with self.assertRaises(DocumentError) as caught:
            extract_pages(file.getvalue())
        self.assertIn(caught.exception.detail, {"review_text", "ocr_unavailable"})

    def test_state_notice(self):
        def check(pay="১৭০০", number="৪৯.০২.০০০০.০০০.০০০.৯৯.০০০৯.২৬/৩১৫৫", day="০৫.১১.২০২৬", firm="DHL SUPPLY CHAIN"):
            text = f"বোয়েসেল\nবিজ্ঞপ্তি নম্বর: {number} তারিখ: {day}\nমালয়েশিয়ার {firm} (MALAYSIA) SDN. BHD.\n"
            return analyze(Check(offer=text + NOTICE.format(second=pay).replace("১৭০০", pay)))["circular"]
        found = check()
        self.assertEqual((found["samePay"], found["sameJobs"], found["closed"]), (True, True, True))
        self.assertFalse(check(pay="২৭০০")["samePay"])
        for changed in (dict(number="৪৯.০২.০০০০.০০০.০০০.৯৯.০০০৯.২৬/৩১৫৬"), dict(day="০৬.১১.২০২৬"), dict(firm="RED RIVER")):
            self.assertIsNone(check(**changed), changed)
