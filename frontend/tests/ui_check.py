"""UI lane browser checks. Needs Playwright and a server at TEST_URL.

Usage: python frontend/tests/ui_check.py [check name ...]
"""

import os
import re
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
    # The answer pane scrolls on its own, so it is measured as well as the page.
    assert p.evaluate(
        "[document.documentElement,document.querySelector('main')]"
        ".every(e=>e.scrollWidth<=e.clientWidth+1)"
    ), "overflow"


def part(p, name):
    """Open one part of the page, as a person would."""
    p.locator(f".parts [data-part={name}]").click()


def sample(p, name="fact"):
    p.locator(".sub button").first.click()
    p.locator(".parts").wait_for()
    if name:
        part(p, name)


def submit(p, text, name="fact"):
    """Replace the offer from the report or home screen and check it."""
    p.goto(URL)
    p.locator("#offer-text").fill(text)
    p.locator(".box .primary").click()
    p.locator(".parts").wait_for()
    part(p, name)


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
    p.locator(".box .primary").click()
    p.locator("h2.settled").wait_for()
    assert "Salary matches" in p.locator(".reason").inner_text() and p.locator(".warn").count() == 0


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
        submit(p, text, "next")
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
    p.locator(".box .primary").click()
    alert = p.locator("[role=alert]")
    assert "আগে" in alert.inner_text()
    language(p, True)
    assert alert.inner_text() == "Enter an offer first."
    p.locator("#offer-text").fill("আমার লেখা ৩৪৫ my text")
    language(p, False)
    assert p.locator("#offer-text").input_value() == "আমার লেখা ৩৪৫ my text"


def u2_focus(p):
    """Keyboard and screen reader users land on the new screen's heading."""
    sample(p, None)
    on_heading = "document.activeElement.matches('#read h2')"
    assert p.evaluate(on_heading)
    part(p, "next")
    p.locator(".space button").first.focus()
    p.keyboard.press("Enter")
    p.locator(".knob").first.wait_for()
    assert p.evaluate(on_heading)


def u2_long_text(p):
    """Very long names fit in both languages at every target width."""
    submit(p, LONG)
    for width in (320, 360, 390, 640, 768, 1280):  # 320, 640: 200% zoom
        p.set_viewport_size({"width": width, "height": 780})
        for en in (False, True):
            language(p, en)
            fits(p)


def u2_listen(p):
    """The whole report is queued in short lines, and Stop really stops."""
    p.add_init_script(SPEECH)
    p.on("dialog", lambda d: d.accept())
    p.route("**/api/voice", lambda r: r.fulfill(json={"on": False}))
    p.goto(URL)
    sample(p)
    listen = p.locator(".listen")
    listen.click()
    listen.get_by_text("থামান").wait_for()
    lines = p.evaluate("spoken.map(u=>[u.text,u.lang])")
    assert lines[0] == ["এখন টাকা দেবেন না", "bn-BD"], lines[0]
    assert lines[1][0].startswith("বেতনে অমিল"), lines[1]
    assert any("Overtime subject to availability" in x for x, _ in lines), lines
    assert any("৩৪৫ ডলার" in x for x, _ in lines) and not any("$" in x for x, _ in lines)
    assert "থামান" in listen.inner_text()
    before = p.evaluate("cancelled")
    listen.click()
    assert p.evaluate("cancelled") > before and "শুনুন" in listen.inner_text()
    p.evaluate("voiceList=[{lang:'en-US'}]")
    listen.click()
    p.locator("[role=alert]").get_by_text("কণ্ঠ পাওয়া যায়নি").wait_for()
    assert "শুনুন" in listen.inner_text()


def u2_dictate(p):
    """Each microphone failure has its own advice, and Stop discards late words."""
    p.add_init_script(SPEECH)
    p.on("dialog", lambda d: d.accept())
    p.route("**/api/voice", lambda r: r.fulfill(json={"on": False}))
    p.goto(URL)
    language(p, True)
    mic = p.locator(".mic")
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
    p.locator(".toast[role=status]").wait_for()
    assert p.locator("#offer-text").input_value() == "five lakh"
    mic.click()
    mic.click()
    p.evaluate(say, "late words")
    assert p.evaluate("session.gone") == 1
    p.wait_for_timeout(200)
    assert p.locator("#offer-text").input_value() == "five lakh"



RECORDER = """
navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){window.freed=1}}]});
window.MediaRecorder=class{static isTypeSupported(){return true}
start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable({data:new Blob(['sound'])});this.onstop()}};
"""


def u5_government(p):
    """The first answer comes at once, then the government site fills in its column."""
    held = []
    p.route("**/api/live", lambda r: held.append(r))
    p.goto(URL)
    p.locator("#offer-text").fill("Malaysia. Blue Mill Sdn Bhd. Machine Operator, monthly basic salary MYR 2700")
    p.locator(".box .primary").click()
    p.locator(".live").get_by_text("খুঁজছি").wait_for()
    held[0].fulfill(json={"state": "found", "at": "12:30", "count": 37, "agency": None, "circular": {
        "notice": "JC-1", "date": None, "closes": "2026-11-08", "closed": True, "employer": "Blue Mill Sdn Bhd",
        "jobs": ["Machine Operator"], "currency": "MYR", "pay": 1700, "high": 1700, "period": "monthly", "fee": "Free",
        "url": "https://www.oep.gov.bd/job-circulars/blue", "sameJobs": True, "samePay": False, "otherName": False}})
    p.locator(".say.bad").wait_for()
    part(p, "fact")
    assert "MYR ১,৭০০" in p.locator(".board").inner_text() and "১২:৩০" in p.locator(".live").inner_text()
    assert p.locator(".live a").get_attribute("href").endswith("/blue")
    fits(p)


def u6_server_voice(p):
    """With server voice on, a recording becomes text and a failure says so."""
    p.add_init_script(RECORDER)
    p.on("dialog", lambda d: d.accept())
    p.route("**/api/voice", lambda r: r.fulfill(json={"on": True}))
    p.route("**/api/voice/hear?lang=bn", lambda r: r.fulfill(json={"text": "বেতন ৩৪৫ ডলার"}))
    p.route("**/api/voice/speak", lambda r: r.fulfill(status=502, json={"detail": "voice_401"}))
    p.goto(URL)
    mic = p.locator(".mic")
    mic.click()
    p.get_by_text("শুনছি, থামান").wait_for()
    mic.click()
    p.locator(".toast[role=status]").wait_for()
    assert p.locator("#offer-text").input_value() == "বেতন ৩৪৫ ডলার" and p.evaluate("freed")
    sample(p)
    p.locator(".listen").click()
    p.locator("[role=alert]").wait_for()
    assert "শুনুন" in p.locator(".listen").inner_text()


def u7_missing(p):
    """AI fills what the scan missed, doubtful pay stays empty, and the answers reach the rules."""
    p.route("**/api/voice", lambda r: r.fulfill(json={"on": True}))
    fact = lambda value, quote, other=None: {"value": value, "quote": quote, "other": other, "agreed": not other}
    p.route("**/api/assist/text", lambda r: r.fulfill(json={"found": {
        "country": fact("Malaysia", "মালয়শিয়ায়"), "employer": fact("Red River", "রেড রিভার"),
        "pay": fact("1700", "১৭০০", "1500"), "currency": fact("MYR", "রিঙ্গিত")}}))
    p.goto(URL)
    p.locator("#offer-text").fill("ভাই ভালো একটা প্যাকিং এর কাজ আছে, কোম্পানি ভালো, থাকা ফ্রি, তাড়াতাড়ি জানান")
    p.locator(".box .primary").click()
    p.get_by_role("button", name="এআই দিয়ে খুঁজুন").click()
    card = p.locator(".missing")
    card.get_by_text("কোন দেশে").wait_for()
    assert card.locator("select").input_value() == "Malaysia"
    card.locator(".primary").click()
    assert card.locator("input").input_value() == "Red River"
    card.locator(".primary").click()
    card.locator("input").fill("Packing")
    card.locator(".primary").click()
    assert card.locator("input").input_value() == "" and card.locator("select").input_value() == "MYR"
    fits(p)
    card.locator(".primary").click()
    card.locator("[role=alert]").wait_for()
    card.locator("input").fill("২,৭০০")
    card.locator(".primary").click()
    card.get_by_text("লাইসেন্স নম্বর").wait_for()
    card.get_by_role("button", name="জানি না").click()
    part(p, "fact")
    p.locator(".board").get_by_text("MYR ২,৭০০").wait_for()
    assert "Packing" in p.locator(".board").inner_text() and p.locator(".missing").count() == 0


def u7_watch(p):
    """Signs are shown with their words, a report can be sent and taken back."""
    submit(p, "Malaysia. Employer: Blue Mill. Position: Packing. আজই ৫০,০০০ টাকা বিকাশ করুন। রসিদ পরে দেব।", "signs")
    box = p.locator(".watch")
    box.get_by_text("প্রতারণার জোরালো লক্ষণ").wait_for()
    p.locator(".say.bad").wait_for()
    box.locator("input[type=tel]").fill("123")
    box.get_by_role("button", name="খোঁজ নিন").click()
    box.locator("[role=alert]").wait_for()
    box.locator("input[type=tel]").fill("01700-000000")
    box.get_by_role("button", name="খোঁজ নিন").click()
    box.get_by_role("button", name="রিপোর্ট করুন").click()
    assert box.locator("fieldset .primary").is_disabled()
    box.get_by_text("টাকা নিয়ে কাজ দেয়নি").click()
    fits(p)
    box.locator("fieldset .primary").click()
    box.get_by_text("১ জন 01700000000").wait_for()
    language(p, True)
    box.get_by_text("1 person reported 01700000000").wait_for()
    fits(p)
    box.get_by_role("button", name="Remove my report").click()
    box.get_by_text("Your report was removed").wait_for()
    assert box.get_by_text("person reported").count() == 0


def u7_news(p):
    """News names its source, and a paper without signs is not called safe."""
    p.route("**/api/news", lambda r: r.fulfill(json={"state": "done", "results": [{
        "name": "Blue Mill", "agency": False, "state": "done", "stories": [
            {"url": "https://bdnews24.com/x", "title": "Workers fly out", "source": "bdnews24", "date": "2026-11-24", "quote": "joined Blue Mill", "label": "neutral"},
            {"url": "https://www.tbsnews.net/y", "title": "Case filed", "source": "TBS", "date": "2026-10-04", "quote": "sued Blue Mill", "label": "accused"}]}]}))
    submit(p, "Malaysia. Employer: Blue Mill. Position: Packing. Monthly basic salary MYR 1700", "signs")
    box = p.locator(".watch")
    box.get_by_text("Case filed").wait_for()
    assert "Case filed" in box.locator(".line").first.inner_text() and "নিরাপদ ধরে নেবেন না" in box.inner_text()
    fits(p)


def u2_late_reply(p):
    """Clearing the case during a slow check must not bring the old case back."""
    p.on("dialog", lambda d: d.accept())
    held = []
    p.route("**/api/check", held.append)
    p.locator(".sub button").first.click()
    p.wait_for_timeout(200)
    p.locator(".new").click()
    held[0].continue_()
    p.wait_for_timeout(400)
    assert p.locator(".hero").count() == 1 and p.get_by_text("ফলাফলে ফিরুন").count() == 0


def records(p):
    """Open the sample's record screen in English."""
    sample(p, "next")
    language(p, True)
    p.get_by_role("button", name="Write a complaint").click()
    p.locator("#complaint").wait_for()


def fill_slip(p, base, cut, extra):
    for i, v in enumerate((base, cut, extra)):
        p.locator(".grid:visible input").nth(i).fill(v)


def u3_payslip(p):
    """Only a full month is compared, and a deduction is a question, not a debt."""
    records(p)
    part(p, "slip")
    fill_slip(p, "280", "20", "0")
    assert p.get_by_text("below the contract").count() == 0
    p.get_by_label("Yes, a full month").check()
    result = p.locator("[aria-live]:visible").inner_text()
    assert "$20 below the contract" in result and "$20 was deducted" in result, result
    assert "$260" in result, result
    p.get_by_label("No, or I had absences").check()
    result = p.locator("[aria-live]:visible").inner_text()
    assert "partial month" in result and "$20" not in result, result
    assert p.get_by_label("Payslip figures").count() == 0
    p.get_by_label("Yes, a full month").check()
    fill_slip(p, "10", "20", "0")
    assert "Check the values" in p.locator("[aria-live]:visible").inner_text()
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
    part(p, "paid")
    for title, amount, receipt in (("Medical", "10000", True), ("Broker", "20000", False)):
        p.locator(".grid input").nth(0).fill(title)
        p.locator(".grid input").nth(1).fill(amount)
        p.get_by_label("Have receipt").set_checked(receipt)
        p.get_by_text("Add payment").click()
    part(p, "letter")
    tops = p.locator("fieldset").last.locator("label").evaluate_all(
        "all=>all.map(e=>e.getBoundingClientRect().top)"
    )
    assert len(tops) == len(set(tops)) == 5, tops  # one choice per line
    create, box = p.get_by_text("Create draft"), p.locator(".draft")
    create.click()
    text = box.input_value()
    for words in ("Sample data", "Food at employee", "$45 more", "30,000", "20,000", "1. My account"):
        assert words in text, (words, text)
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


def u4_loan(p):
    """Two plain questions build the schedule. A cleared answer drops the old one."""
    sample(p, "next")
    language(p, True)
    p.get_by_role("button", name="When will I break even?").click()
    part(p, "loan")
    fields, box = p.locator(".loan input"), p.locator(".summary")

    def loan(*values):
        for i, value in enumerate(values):
            fields.nth(i).fill(value)
        p.get_by_text("Calculate", exact=True).click()

    loan("240000", "10550", "24")
    assert "33 months" in box.inner_text()
    fits(p)
    loan("240000", "10550", "")
    p.get_by_role("alert").wait_for()
    assert box.count() == 0, "used instalments the user had cleared"
    loan("240000", "100", "24")
    p.get_by_text("do not repay the loan").wait_for()
    assert box.count() == 0
    # Typing an uneven schedule is left as typed.
    p.get_by_text("Instalments are not equal").click()
    lines = p.locator(".loan textarea")
    lines.fill("12 10000 500 50\n12 10000 300 50")
    p.get_by_text("Calculate", exact=True).click()
    box.wait_for()
    assert lines.input_value().startswith("12 10000 500 50") and fields.nth(1).input_value() == ""
    fits(p)


def u4_permissions(p):
    """Real letters show their own currency and basis, and only like is compared with like."""
    language(p, True)
    base = "RL-1311 Libya 49.00.0000.000.000.11.0102.26.196 23-12-2026 Shaden Company for Clothing Manufactory Tailor "
    for pay, expected in (
        ("Salary USD 400/month", "promises $100 more"),
        ("Salary USD 300/month", "state the same pay"),
        ("Basic USD 300/month", "states pay differently"),
    ):
        submit(p, base + pay)
        shown = p.locator("article").inner_text()
        for name in ("agency", "next"):
            part(p, name)
            shown += p.locator("article").inner_text()
        assert expected in shown and "1,19,450" in shown, (pay, shown)
    submit(p, "RL-2818 Serbia 49.00.0000.000.047.00.0060.26.114 27/12/2026 SLABOLJUB LUKA PR GRADEVINSKA RADNJA VAVA 01 DUBOVAC Cleaning Worker EUR 650")
    shown = p.locator(".match").inner_text()
    assert "EUR 650" in shown and "period not stated" in shown, shown
    fits(p)


def u4_contract_gap(p):
    """A pay cut is shown even when no official row exists."""
    language(p, True)
    submit(p, "ABC Company Dubai Driver Basic USD 400/month")
    p.get_by_role("button", name="Add it", exact=True).click()
    p.locator("#contract-text").fill("ABC Company Dubai Driver Basic USD 300/month")
    p.locator(".box .primary").click()
    p.locator(".reason strong").get_by_text("pays $100 less").wait_for()
    fits(p)


def u4_local_currency(p):
    """A pay cut and a payslip are compared in the contract's own money."""
    language(p, True)
    paper = "Malaysia. Employer: Blue Mill. Position: Packer. Basic monthly salary MYR "
    submit(p, paper + "1700")
    p.get_by_role("button", name="Add it", exact=True).click()
    p.locator("#contract-text").fill(paper + "1500")
    p.locator(".box .primary").click()
    p.locator(".reason strong").get_by_text("pays MYR 200 less").wait_for()
    p.locator("nav > button").nth(2).click()
    part(p, "slip")
    fill_slip(p, "1400", "50", "0")
    p.get_by_label("Yes, a full month").check()
    result = p.locator("[aria-live]:visible").inner_text()
    assert "MYR 100 below the contract" in result and "MYR 1,350" in result and "$" not in result, result
    fits(p)


def u4_destinations(p):
    language(p, True)
    p.get_by_text("Facts about a country").click()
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
    part(p, "next")
    p.get_by_role("button", name="When will I break even?").click()
    part(p, "pay")
    assert p.locator(".pane .field select").input_value() == "QAR"
    inputs = p.locator(".grid input")
    assert inputs.nth(1).input_value() == ""  # a dollar rate is never reused for riyals
    for i, value in enumerate(["1800", "30", "12", "0"]):
        inputs.nth(i).fill(value)
    part(p, "cost")
    for i, value in enumerate(["120000", "10000", "8000"]):
        p.locator(".knob .field input").nth(i).fill(value)
    p.get_by_role("button", name="Calculate", exact=True).click()
    p.locator(".summary h2").wait_for()
    assert "4 months" in p.locator(".summary h2").inner_text()
    part(p, "more")
    assert "5% lower" in p.locator(".rates").inner_text()
    part(p, "pay")
    p.once("dialog", lambda dialog: dialog.accept())
    p.locator(".pane .field select").select_option("SGD")
    assert inputs.nth(0).input_value() == inputs.nth(1).input_value() == ""
    assert p.locator(".summary").count() == 0
    fits(p)


def u5_verdict(p):
    """The first words say whether to pay, and every line of both papers can be opened."""
    language(p, True)
    sample(p)
    head = p.locator("#read h2")
    assert head.inner_text() == "Don't pay yet"
    assert head.bounding_box()["y"] < 140
    p.get_by_role("button", name="What do I say?").click()
    assert p.locator(".ask input").count() == 3
    assert "2 problems" in p.locator(".say").inner_text()
    p.get_by_role("button", name="Contract", exact=True).click()
    title = p.locator("#fact h3")
    for line, expected in (("Meals", "disagree on meals"), ("Overtime", "Do not count"), ("Job", "job matches"), ("Pay", "$45 more")):
        p.locator(".taps").get_by_role("button", name=re.compile("^" + line)).click()
        assert expected in title.inner_text(), (line, title.inner_text())
    p.get_by_label("Next line").click()
    assert "meals" in title.inner_text()
    fits(p)


def u5_fix_pay(p):
    """Correcting a misread amount changes only those digits and the verdict."""
    language(p, True)
    sample(p)
    p.locator("#fix").fill("300")
    p.locator("h2.settled").wait_for()
    assert "Salary matches" in p.locator(".reason").inner_text()
    p.get_by_label("Add 5 dollars").click()
    p.locator("#read h2:not(.settled)").wait_for()
    assert "$5 more" in p.locator(".reason").inner_text()
    p.get_by_role("button", name="Back to the written 345").click()
    p.locator(".reason").get_by_text("$45 more").wait_for()
    p.locator("#fix").fill("305")
    p.locator(".reason").get_by_text("$5 more").wait_for()
    part(p, "next")
    p.get_by_role("button", name="Edit", exact=True).click()
    text = p.locator("#offer-text").input_value()
    assert "Basic USD 305/month | Free food" in text and "345" not in text, text


def u5_live(p):
    """Typing shows hints, the cost follows each change, and a slip can be marked."""
    language(p, True)
    p.locator("#offer-text").fill("Driver USD 400 pay today")
    assert "$400" in p.locator(".seen").inner_text()
    assert "warning sign" in p.locator("[role=alert]").inner_text()
    p.locator("nav button").nth(1).click()
    assert p.locator(".summary").count() == 0  # nothing invented before the worker's own figures
    for i, value in enumerate(("480000", "15000", "6000")):
        p.locator(".knob .field input").nth(i).fill(value)
    part(p, "pay")
    p.locator(".grid input").first.fill("300")
    p.get_by_text("32 months to break even").wait_for()
    p.locator(".grid input").first.fill("345")
    p.get_by_text("24 months to break even").wait_for()
    p.get_by_text("now covered within the contract").wait_for()
    p.locator("nav button").nth(2).click()
    p.locator(".grid input").nth(0).fill("Medical")
    p.locator(".grid input").nth(1).fill("10000")
    p.get_by_text("Add payment").click()
    assert "without a receipt" in p.locator("article").inner_text()
    p.locator(".slip").click()
    p.get_by_text("Every payment has a receipt").wait_for()
    assert p.locator(".receipt").get_attribute("aria-pressed") == "true"
    p.get_by_role("button", name="Undo").click()
    assert p.locator(".receipt").get_attribute("aria-pressed") == "false"
    p.get_by_label("Remove 1").click()
    assert p.locator(".receipt").count() == 0
    p.get_by_role("button", name="Undo").click()
    assert p.locator(".receipt").count() == 1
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
