"""The government pages are replaced here, so these checks never use the network."""
import os
from unittest import TestCase
from unittest.mock import patch

from backend import live

CARD = """<article class="jc-card"><span class="jc-country"><span class="fi"></span><span>{country}</span> </span>
<div class="jc-card-employer"><i></i><span>{employer}</span></div><a href="https://www.oep.gov.bd/job-circulars/{slug}">x</a></article>"""
LIST = "Showing 1–2 of 2 circulars" + CARD.format(country="Malaysia", employer="Blue Mill (Malaysia) Sdn Bhd", slug="blue") + \
    CARD.format(country="Brunei", employer="Kita Trading", slug="kita")
PAGE = """JC-2026-RL0147-600001 Application fee <strong>Free</strong> <span>Application deadline</span><strong>08 Nov 2026, 04:00 PM</strong>
<div class="jc-post-head"><h4>অপারেটর (Machine Operator)</h4><div class="jc-post-salary"> <span>Monthly salary</span> <strong>1,700 MYR</strong></div></div>"""
OFFER = "Malaysia. {firm}. Machine Operators, monthly basic salary MYR {pay}"


class Live(TestCase):
    def setUp(self):
        live._kept.clear()
        self.enterContext(patch.dict(os.environ, PK_LIVE="1"))
        self.pages = {live.LIST: LIST, live.LIST + "/blue": PAGE}
        self.asked = []
        self.enterContext(patch.object(live, "fetch", self.fetch))

    def fetch(self, url, size=0, raw=False):
        self.asked.append(url)
        if url not in self.pages:
            raise OSError("offline")
        return self.pages[url]

    def look(self, firm="Blue Mill (Malaysia) Sdn Bhd", pay=1700):
        return live.look(OFFER.format(firm=firm, pay=pay))

    def test_match_and_changed_pay(self):
        found = self.look()
        self.assertEqual((found["state"], found["count"]), ("found", 2))
        self.assertEqual([found["circular"][k] for k in ("sameJobs", "samePay", "closed", "fee")], [True, True, True, "Free"])
        self.assertIs(self.look(pay=2700)["circular"]["samePay"], False)
        self.assertEqual(self.asked.count(live.LIST), 1)

    def test_only_public_pages_are_requested(self):
        self.look()
        self.assertEqual(set(self.asked), {live.LIST, live.LIST + "/blue"})

    def test_other_company_and_country(self):
        self.assertEqual(self.look(firm="Red River Sdn Bhd")["state"], "none")
        self.assertEqual(live.look("Brunei. Blue Mill Sdn Bhd. Machine Operator BND 600")["state"], "none")

    def test_cancelled_is_not_called_expired(self):
        rows = {"records": [["RL0549", "Demo Travels", "Cancelled", "2020-01-01"], ["RL0550", "Other", "Active", "2020-01-01"]]}
        self.pages[live.SOURCE] = "x"
        with patch.object(live, "candidate", return_value=rows):
            self.assertEqual([live.agency(x)["status"] for x in ("RL 549", "RL-0549, আরএল ৫৪৯", "RL 550", "RL 7")],
                             ["cancelled", "cancelled", "expired", "unlisted"])

    def test_slow_page_does_not_hold_up_another(self):
        inner = live.kept("a", lambda: live.kept("b", lambda: "ok"))
        self.assertEqual(inner[0][0], "ok")

    def test_site_down_or_changed(self):
        self.pages.clear()
        self.assertEqual(self.look()["state"], "offline")
        live._kept.clear()
        self.pages[live.LIST] = "<h1>New design</h1>"
        self.assertEqual(self.look()["state"], "offline")
