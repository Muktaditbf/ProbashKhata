"""Shapes seen in real notices and contracts. The names here are invented."""
from io import BytesIO
from unittest import TestCase

from PIL import Image

from backend.documents import DocumentError, extract_pages
from backend.engine import Check, analyze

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
