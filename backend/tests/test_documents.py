import unittest
from io import BytesIO
from importlib.util import find_spec
from unittest.mock import patch

from PIL import Image
from pydantic import ValidationError

from backend.engine import Check, analyze
from backend.documents import DocumentError, extract_pages, flatten, garbled, mended
from backend.evidence import findings, payslip, compare_basic, Confirmation


SLIP = [
    "Basic salary: USD 280\nOvertime: USD 0\nAllowance: USD 0",
    "Deductions: USD 20\nNet pay: USD 260",
]
CONFIRMED = dict(same_job=True, full_month=True, no_absence=True,
                 confirmed=True, monthly_basic=300, currency="USD")


class Evidence(unittest.TestCase):
    def test_arabic_in_existing_report(self):
        report = analyze(Check(offer="الطعام مجاني", contract=(
            "الطعام على نفقة العامل. السكن متوفر. العمل الإضافي حسب الحاجة."
        )))
        self.assertEqual([(c["source"], c["kind"]) for c in report["clauses"]], [
            ("offer", "food"), ("contract", "paid_food"),
            ("contract", "housing"), ("contract", "overtime"),
        ])
        self.assertEqual(report["clauses"][1]["quote"], "الطعام على نفقة العامل")

    def test_no_truncated_conditions(self):
        for text in ("No free food", "Accommodation provided only after probation",
                     "الطعام مجاني إذا توفر", "السكن غير متوفر", "খাবার ফ্রি নয়"):
            self.assertEqual(analyze(Check(offer=text))["clauses"], [], text)

    def test_actual_page_and_original_quote(self):
        pages = ["\n\nFree food.\n\n8 hours/day", "", "  ساعات العمل: ٤٨ ساعة أسبوعيا. "]
        rows = findings(pages)
        self.assertEqual([(r["kind"], r["page"]) for r in rows],
                         [("food", 1), ("hours_day", 1), ("hours_week", 3)])
        self.assertEqual(rows[-1]["quote"], "ساعات العمل: ٤٨ ساعة أسبوعيا")
        self.assertEqual(rows[-1]["value"], 48)
        self.assertEqual(findings(["দৈনিক ৮ ঘণ্টা | ২৪ মাস"])[1]["value"], 24)

    def test_ambiguous_hours(self):
        for text in ["8-12 hours/day", "25 hours/day", "8 hours", "8 overtime hours/day"]:
            self.assertFalse(findings([text]))

    def test_partial_slip_is_not_verified(self):
        for key in ["same_job", "full_month", "no_absence", "confirmed"]:
            check = Confirmation(**{**CONFIRMED, key: False})
            self.assertIsNone(compare_basic(payslip(SLIP), check)["change"])
        with self.assertRaises(ValidationError):
            Confirmation(**{**CONFIRMED, "confirmed": "false"})

    def test_net_is_not_basic(self):
        slip = payslip(SLIP)
        self.assertEqual(slip["fields"]["net"]["page"], 2)
        result = compare_basic(slip, Confirmation(**CONFIRMED))
        self.assertEqual(result, {"change": -20, "ask_deductions": True})
        self.assertEqual(slip["fields"]["net"]["value"], 260)

    def test_abstain_on_bad_evidence(self):
        for pages in [SLIP[:1], SLIP + ["Basic salary: USD 300"],
                      SLIP + ["Net pay: USD ???"], SLIP + ["Basic salary: EUR 280"],
                      [SLIP[0], SLIP[1].replace("260", "250")],
                      [SLIP[0], SLIP[1].replace("USD", "SAR")]]:
            with self.subTest(pages=pages):
                self.assertIsNone(compare_basic(payslip(pages), Confirmation(**CONFIRMED))["change"])

    def test_localized_digits(self):
        slip = payslip(["মূল বেতন: USD ২৮০\nالخصومات: SAR ٢٠"])
        self.assertEqual(slip["fields"]["basic"]["value"], 280)
        self.assertEqual(slip["fields"]["deductions"]["currency"], "SAR")


class Extraction(unittest.TestCase):
    def test_invalid_upload(self):
        for data in [b"", b"wrong", b"GIF89a", b"\x89PNG\r\n\x1a\n"]:
            with self.assertRaises(DocumentError) as problem:
                extract_pages(data)
            self.assertEqual(problem.exception.status, 422)

    def test_broken_pdf_or_missing_reader(self):
        with self.assertRaises(DocumentError) as problem:
            extract_pages(b"%PDF-broken")
        expected = 422 if find_spec("pypdf") else 503
        self.assertEqual(problem.exception.status, expected)

    @unittest.skipUnless(find_spec("pypdf"), "pypdf unavailable")
    def test_multi_page_pdf(self):
        from pypdf import PdfWriter
        writer = PdfWriter()
        for _ in range(2):
            writer.add_blank_page(width=300, height=300)
        buf = BytesIO()
        writer.write(buf)
        with patch("pypdf.PageObject.extract_text", side_effect=["a\n\nb", "c"]):
            self.assertEqual(extract_pages(buf.getvalue()), ["a\n\nb", "c"])

    def test_hidden_or_old_font_text_is_not_trusted(self):
        for text in ("*<tft +-ryt\"t s kfiFrs sfu(qr{ fti.ttffi 3ffiaq1c1sq1 i5ttr{ utti{, Trt;tl,",
                     "cÖevmx Kj¨vY I ˆe‡`wkK Kg©ms¯’vb gš¿Yvjq evsjv‡`k mwPevjq"):
            self.assertTrue(garbled(text, False), text)
        for text in ("Monthly basic salary: USD 300. Free food & housing (24 months).", "وقت العمل: 48 ساعة",
                     "বেতন ৩০০ ডলার, থাকা-খাওয়া ফ্রি। RL-549"):
            self.assertFalse(garbled(text, True), text)

    def test_look_alike_digits(self):
        self.assertEqual([mended(w) for w in ("8১০৩০", "৫0,000", "8,500", "RL-১8", "©")], ["৪১০৩০", "৫০,০০০", "8,500", "RL-১8", "৩"])

    def test_shadow_is_evened_out(self):
        img = Image.linear_gradient("L").resize((400, 400)).point(lambda v: 90 + v // 2)
        img.paste(20, (180, 60, 220, 340))
        done = flatten(img)
        scale = done.width / 400
        self.assertLess(done.getpixel((round(200 * scale), done.height // 2)), 90)
        for y in (40, 200, 360):
            self.assertGreater(done.getpixel((round(60 * scale), round(y * scale))), 225)

    def test_image_preserves_page(self):
        buf = BytesIO()
        Image.new("RGB", (32, 32)).save(buf, "PNG")
        with patch("backend.documents.ocr", return_value="Free food"):
            self.assertEqual(extract_pages(buf.getvalue()), ["Free food"])
