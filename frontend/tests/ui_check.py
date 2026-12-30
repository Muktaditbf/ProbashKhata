"""UI lane browser checks. Needs Playwright and a server at TEST_URL.

Usage: python frontend/tests/ui_check.py [check name ...]
"""

import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("TEST_URL", "http://127.0.0.1:8000")
PUBLISHED = (
    "RL2062 Vietnam 048.31.0016.26.348 29-12-2026 "
    "ACT Construction Company Limited | Construction Technician USD 345"
)


def language(p, en):
    p.locator(".lang button").nth(1 if en else 0).click()


def fits(p):
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "overflow"


def sample(p):
    p.locator(".sub button").first.click()
    p.locator(".match").wait_for()


def submit(p, text):
    """Replace the offer from the report or home screen and check it."""
    p.goto(URL)
    p.locator(".hero .outline").click()
    p.locator("#offer-text").fill(text)
    p.locator(".space .primary").click()
    p.locator(".between").wait_for()


def u1_source(p):
    """Each amount shows its own words, and Fix selects exactly those digits."""
    sample(p)
    for en, label in ((False, "যা লেখা আছে"), (True, "As written")):
        language(p, en)
        quotes = p.locator(".source small").all_inner_texts()
        assert label in quotes[0] and "Basic USD 345/month" in quotes[0], quotes
        assert "Basic USD 300/month" in quotes[1], quotes
        fits(p)
    for i, (box, digits) in enumerate((("#offer-text", "345"), ("#contract-text", "300"))):
        p.locator(".source button").nth(i).click()
        picked = p.evaluate(
            "s=>{const b=document.querySelector(s);return [document.activeElement===b,"
            "b.value.slice(b.selectionStart,b.selectionEnd)]}",
            box,
        )
        assert picked == [True, digits], picked
        if not i:
            p.get_by_text("Back to results").click()
    p.locator("#offer-text").focus()
    p.locator("#offer-text").fill(p.locator("#offer-text").input_value().replace("345", "300"))
    p.locator(".space .primary").click()
    p.get_by_text("Salary matches").wait_for()
    assert p.locator(".warn").count() == 0


def u1_long_offer(p):
    """A salary far down a long offer is scrolled into view for fixing."""
    submit(p, "line\n" * 200 + "Basic USD 345/month")
    p.locator(".source button").first.click()
    assert p.locator("#offer-text").evaluate("b=>b.scrollTop") > 1000


def u1_guidance(p):
    """Missing evidence names the missing piece and never claims fraud."""
    language(p, True)
    for text, expected in (
        ("Basic USD 345/month", "No agency RL number"),
        ("RL-1 and RL-2 USD 345", "Several RL numbers"),
        ("RL-9999 Basic USD 345/month", "does not prove the offer is false"),
        ("RL2062 Basic USD 345/month", "company, job title, country"),
        ("RL2062 USD 300 or USD 400", "one salary in USD"),
        (PUBLISHED, "basic monthly pay"),
        (PUBLISHED.replace("USD 345", "Basic USD 345/month"), "side by side"),
    ):
        submit(p, text)
        shown = p.locator("article ul").inner_text()
        assert expected in shown, (text, shown)
        language(p, False)
        bengali = p.locator("article ul").inner_text()
        assert not any(c.isascii() and c.isalpha() for c in bengali), bengali
        language(p, True)
        fits(p)


def main():
    checks = {k: v for k, v in globals().items() if k.startswith("u") and k[1].isdigit()}
    chosen = sys.argv[1:] or list(checks)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH") or None)
        for name in chosen:
            page = browser.new_page(viewport={"width": 360, "height": 780})
            page.set_default_timeout(5000)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(URL, wait_until="networkidle")
            checks[name](page)
            assert not errors, errors
            page.close()
            print("PASS", name)
        browser.close()


if __name__ == "__main__":
    main()
