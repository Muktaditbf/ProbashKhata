"""The ministry's page is replaced here, so these checks never use the network."""
from hashlib import sha256
import os
from unittest import TestCase
from unittest.mock import patch

from backend import live, notices
from backend.engine import Check, analyze

TITLE = "নতুন দেশে কর্মী প্রেরণের সুযোগ: এজেন্ট বাছাইয়ের নিয়ম"
LETTER = f"গণপ্রজাতন্ত্রী বাংলাদেশ সরকার\nতারিখ: ১৮ নভেম্বর ২০২৫\nবিষয়: {TITLE}\nএজেন্টদের ৫ বছরের অভিজ্ঞতা থাকতে হবে।"
FILE = notices.HOST + "office/abc.pdf"
ROW = """<tr class="table-tr"><td data-column="title"> {title} </td><td><a href="{file}">f</a></td>
<td data-column="publish_date"> <span>{day}</span> </td><td><a href="/pages/notices/{slug}">x</a></td></tr>"""
PAGE = '<table id="noticeTable">' + ROW.format(title=TITLE, file=FILE.replace("abc", "old"), day="২৯-১০-২০২৫", slug="old") + \
    ROW.format(title=TITLE + " (18-11-25)", file=FILE, day="১৮-১১-২০২৫", slug="new")


class Notices(TestCase):
    def setUp(self):
        live._kept.clear()
        self.enterContext(patch.dict(os.environ, PK_LIVE="1"))
        self.page, self.asked = PAGE, []
        self.enterContext(patch.object(notices, "fetch", self.fetch))

    def fetch(self, url, size=0, raw=False):
        self.asked.append(url)
        if self.page is None:
            raise OSError("offline")
        return url.encode() if raw else self.page

    def test_same_file_and_same_title(self):
        found = live.look(LETTER, sha256(FILE.encode()).hexdigest())
        self.assertEqual((found["state"], found["notice"]["sameFile"], found["notice"]["date"]), ("found", True, "2025-11-18"))
        found = live.look(LETTER, "0" * 64)
        self.assertEqual((found["notice"]["sameFile"], found["notice"]["url"]), (False, notices.LIST + "/new"))
        self.assertTrue(all(url.startswith((notices.LIST, notices.HOST)) for url in self.asked))

    def test_other_title_down_or_changed(self):
        other = LETTER.replace(TITLE, "ফ্রি ভিসায় বিদেশ যাওয়ার শেষ সুযোগ আজই")
        self.assertEqual((live.look(other)["state"], live.look(other)["notice"]), ("none", None))
        for page in (None, "<h1>new site</h1>"):
            live._kept.clear()
            self.page = page
            self.assertEqual(live.look(LETTER)["state"], "offline")

    def test_only_letters_without_a_job(self):
        def notice(text):
            return bool(analyze(Check(offer=text))["notice"])
        self.assertTrue(notice(LETTER))
        self.assertFalse(notice(LETTER + "\nকোম্পানি: Blue Harbor Sdn Bhd"))
        self.assertFalse(notice(LETTER.replace(TITLE, "নিয়োগানুমতি প্রদান প্রসঙ্গে")))
        self.assertFalse(notice("Subject: job in Malaysia for you\nBring money today"))
