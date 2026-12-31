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


LONG = (
    "RL-DEMO DEMO-01 Vietnam Factory A | Plastic Technician Basic USD 345/month "
    + "Internationalrecruitmentandmanpowerdevelopmentservices" * 4
    + " বাংলাদেশজনশক্তিকর্মসংস্থানওপ্রশিক্ষণব্যুরোঅনুমোদিতপ্রতিষ্ঠান" * 4
)
SPEECH = """
window.spoken=[]; window.cancelled=0; window.voiceList=[{lang:'bn-BD'},{lang:'en-US'}];
window.SpeechSynthesisUtterance=function(t){this.text=t};
Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>window.voiceList,
  speak:u=>spoken.push(u),cancel:()=>{cancelled++}}});
window.SpeechRecognition=function(){window.session=this;this.start=()=>{};this.abort=()=>{this.gone=1}};
"""


def u2_messages(p):
    """A message on screen follows the language switch, and input survives it."""
    p.locator(".hero .outline").click()
    p.locator(".space .primary").click()
    alert = p.locator("[role=alert]")
    assert "আগে" in alert.inner_text()
    language(p, True)
    assert alert.inner_text() == "Enter an offer first."
    p.locator("#offer-text").fill("আমার লেখা ৩৪৫ my text")
    language(p, False)
    assert p.locator("#offer-text").input_value() == "আমার লেখা ৩৪৫ my text"


def u2_focus(p):
    """Keyboard and screen reader users land on the new screen's heading."""
    sample(p)
    on_heading = "document.activeElement.matches('#read h2')"
    assert p.evaluate(on_heading)
    p.locator(".space .primary").focus()
    p.keyboard.press("Enter")
    p.locator(".grid").wait_for()
    assert p.evaluate(on_heading)


def u2_long_text(p):
    """Very long names fit in both languages at every target width."""
    submit(p, LONG)
    for width in (360, 390, 768, 1280):
        p.set_viewport_size({"width": width, "height": 780})
        for en in (False, True):
            language(p, en)
            fits(p)


def u2_listen(p):
    """The whole report is queued in short lines, and Stop really stops."""
    p.add_init_script(SPEECH)
    p.goto(URL)
    sample(p)
    listen = p.locator(".top button").nth(1)
    listen.click()
    lines = p.evaluate("spoken.map(u=>[u.text,u.lang])")
    assert lines[0][0] == "বেতনে অমিল" and lines[0][1] == "bn-BD", lines[0]
    assert any("Overtime subject to availability" in x for x, _ in lines), lines
    assert any("৩৪৫ ডলার" in x for x, _ in lines) and not any("$" in x for x, _ in lines)
    assert "থামান" in listen.inner_text()
    before = p.evaluate("cancelled")
    listen.click()
    assert p.evaluate("cancelled") > before and "শুনুন" in listen.inner_text()
    p.evaluate("voiceList=[{lang:'en-US'}]")
    listen.click()
    p.locator("[role=alert]").wait_for()
    assert "শুনুন" in listen.inner_text()


def u2_dictate(p):
    """Each microphone failure has its own advice, and Stop discards late words."""
    p.add_init_script(SPEECH)
    p.on("dialog", lambda d: d.accept())
    p.goto(URL)
    language(p, True)
    p.locator(".hero .outline").click()
    mic = p.locator("article .row .button").nth(1)
    for code, advice in (
        ("not-allowed", "blocked"),
        ("no-speech", "Nothing was heard"),
        ("audio-capture", "No microphone"),
        ("network", "Check internet"),
    ):
        mic.click()
        p.evaluate("c=>{session.onerror({error:c});session.onend()}", code)
        assert advice in p.locator("[role=alert]").inner_text(), code
        assert "Dictate" in mic.inner_text()
    say = "t=>session.onresult({results:[[{transcript:t}]]})"
    mic.click()
    p.evaluate(say, "five lakh")
    p.evaluate("session.onend()")
    p.locator("main [role=status]").wait_for()
    assert p.locator("#offer-text").input_value() == "five lakh"
    mic.click()
    mic.click()
    p.evaluate(say, "late words")
    assert p.evaluate("session.gone") == 1
    p.wait_for_timeout(200)
    assert p.locator("#offer-text").input_value() == "five lakh"


def u2_late_reply(p):
    """Clearing the case during a slow check must not bring the old case back."""
    p.on("dialog", lambda d: d.accept())
    held = []
    p.route("**/api/check", held.append)
    p.locator(".sub button").first.click()
    p.wait_for_timeout(200)
    p.locator("footer button").click()
    held[0].continue_()
    p.wait_for_timeout(400)
    assert p.locator(".hero").count() == 1 and p.locator(".resume").count() == 0


def records(p):
    """Open the sample's record screen in English."""
    sample(p)
    language(p, True)
    p.locator(".space button").last.click()
    p.locator("input[name=month]").first.wait_for()


def fill_slip(p, base, cut, extra):
    for i, v in enumerate((base, cut, extra)):
        p.locator(".grid").nth(1).locator("input").nth(i).fill(v)


def u3_payslip(p):
    """Only a full month is compared, and a deduction is a question, not a debt."""
    records(p)
    fill_slip(p, "280", "20", "0")
    assert p.get_by_text("below the contract").count() == 0
    p.get_by_label("Yes, a full month").check()
    result = p.locator("[aria-live]").inner_text()
    assert "$20 below the contract" in result and "$20 was deducted" in result, result
    assert "$260" in result, result
    p.get_by_label("No, or I had absences").check()
    result = p.locator("[aria-live]").inner_text()
    assert "partial month" in result and "$20" not in result, result
    assert p.get_by_label("Payslip figures").count() == 0
    p.get_by_label("Yes, a full month").check()
    fill_slip(p, "10", "20", "0")
    assert "Check the values" in p.locator("[aria-live]").inner_text()
    fits(p)


def u3_draft(p):
    """The draft holds only chosen evidence, and later changes never erase edits."""
    answers = [False, True]
    asked = []

    def answer(d):
        asked.append(d.message)
        d.accept() if answers.pop(0) else d.dismiss()

    p.on("dialog", answer)
    records(p)
    for title, amount, receipt in (("Medical", "10000", True), ("Broker", "20000", False)):
        p.locator(".grid input").nth(0).fill(title)
        p.locator(".grid input").nth(1).fill(amount)
        p.get_by_label("Have receipt").set_checked(receipt)
        p.get_by_text("Add payment").click()
    tops = p.locator("fieldset").last.locator("label").evaluate_all(
        "all=>all.map(e=>e.getBoundingClientRect().top)"
    )
    assert len(tops) == len(set(tops)) == 5, tops  # one choice per line
    create, box = p.get_by_text("Create draft"), p.locator(".draft")
    create.click()
    text = box.input_value()
    for part in ("Sample data", "Food at employee", "$45 more", "30,000", "20,000", "1. My account"):
        assert part in text, (part, text)
    p.get_by_label("Contract text").uncheck()
    p.get_by_label("Broker").uncheck()
    assert p.get_by_text("Your wording is kept").count() == 1
    box.fill("MY OWN WORDS")
    create.click()  # dismissed
    assert box.input_value() == "MY OWN WORDS"
    create.click()  # accepted
    text = box.input_value()
    assert "Food at employee" not in text and "Broker" not in text, text
    assert "Medical" in text and "Copy of the contract" not in text, text
    printer = p.get_by_text("Print or PDF")
    assert printer.is_disabled()
    p.get_by_label("I reviewed the draft").check()
    assert printer.is_enabled()
    assert p.locator(".print").text_content() == text
    p.get_by_label("Medical").uncheck()
    assert printer.is_disabled() and p.locator(".print").text_content() == ""
    assert len(asked) == 2
    fits(p)


def u4_destinations(p):
    language(p, True)
    choose = p.locator(".dest-head select")
    for code in ("SA", "MY", "SG", "AE", "QA"):
        choose.select_option(code)
        assert p.locator(".destinations a").first.get_attribute("href").startswith("https://")
        fits(p)
    p.locator(".wage summary").click()
    p.locator(".wage select").select_option("basic")
    p.locator(".wage input").fill("৯০০")
    assert "Shortfall QAR 100" in p.locator(".wage").inner_text()
    p.locator(".wage select").select_option("food")
    assert p.locator(".wage input").input_value() == ""
    language(p, False)
    fits(p)
    language(p, True)
    submit(p, "Qatar monthly basic salary QAR 1800")
    assert "QAR 1,800" in p.locator(".data").first.inner_text()
    p.locator("article .space .primary").click()
    assert p.locator("article .field select").input_value() == "QAR"
    inputs = p.locator(".grid input")
    for i, value in enumerate(["1800", "120000", "10000", "8000", "12", "30", "0"]):
        inputs.nth(i).fill(value)
    p.get_by_role("button", name="Calculate", exact=True).click()
    p.locator(".summary h2").wait_for()
    assert "4 months" in p.locator(".summary h2").inner_text()
    p.locator(".rates summary").click()
    assert "BDT per QAR" in p.locator(".rates").inner_text()
    p.once("dialog", lambda dialog: dialog.accept())
    p.locator("article .field select").select_option("SGD")
    assert inputs.nth(0).input_value() == inputs.nth(5).input_value() == ""
    assert p.locator(".summary").count() == 0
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
