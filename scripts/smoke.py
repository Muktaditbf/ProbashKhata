"""Optional Playwright client. Start the API serving frontend/dist before running."""

import os
from playwright.sync_api import sync_playwright

url = os.environ.get("TEST_URL", "http://127.0.0.1:8000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH") or None)
    p = browser.new_page()
    p.set_default_timeout(10000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(url, wait_until="networkidle")

    def click(label):
        p.get_by_text(label, exact=True).filter(visible=True).first.click()

    def see(text):
        p.get_by_text(text, exact=False).filter(visible=True).first.wait_for()

    def fits():
        assert p.evaluate(
            "[document.documentElement,document.querySelector('main')]"
            ".every(e=>e.scrollWidth<=e.clientWidth+1)"
        )

    for width in [360, 390, 768, 1280]:
        p.set_viewport_size({"width": width, "height": 840})
        fits()
        click("EN")
        fits()
        click("বাংলা")
    p.set_viewport_size({"width": 390, "height": 830})
    click("বেতন বাড়িয়ে লেখা")
    see("বেতনে অমিল")
    click("EN")
    see("Salary mismatch")
    click("Compare")
    see("Builder B")
    fits()
    click("Cost")
    click("Calculate")
    see("32 months")
    see("1,20,000")
    click("Offer $345")
    see("24 months to")
    fits()
    click("Back to results")
    click("To do")
    click("Edit")
    p.locator("textarea").first.fill(
        p.locator("textarea").first.input_value().replace("345", "300")
    )
    click("Check offer")
    see("Salary matches")
    click("Records")
    p.locator(".grid input").nth(0).fill("Medical")
    p.locator(".grid input").nth(1).fill("10000")
    p.get_by_text("Add payment").click()
    see("10,000")
    click("Complaint")
    click("Create draft")
    assert "Medical" in p.locator("textarea.draft").input_value()
    fits()
    assert p.request.get(url + "/docs").ok
    assert p.request.post(url + "/api/read", data=b"wrong").status == 422
    assert p.request.post(url + "/api/budget", data={"rate": 0}).status == 422
    assert not errors, errors
    browser.close()
    print(
        "PASS: locale, mobile, salary edits, budget, receipts, draft, docs and malformed input"
    )
