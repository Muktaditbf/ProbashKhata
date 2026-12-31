"""Playwright smoke journey for a disposable local test environment only."""
import os
import secrets
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get("TEST_URL", "http://127.0.0.1:8000") + "/"


with sync_playwright() as runtime:
    browser = runtime.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("dialog", lambda popup: popup.accept())
    page.goto(URL)
    page.locator(".lang button").nth(1).click()

    def click(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    click("Overstated pay")
    page.locator("nav button").nth(1).click()
    page.locator(".parts [data-part=loan]").click()
    for i, value in enumerate(("240000", "10550", "24")):
        page.locator(".loan input").nth(i).fill(value)
    click("Calculate")
    expect(page.locator(".summary")).to_contain_text("33 months")
    click("Saved")
    click("Create account")
    password = secrets.token_urlsafe(22)
    page.locator("[name=username]").fill("test_" + secrets.token_hex(6))
    page.locator("[name=password]").fill(password)
    page.locator("dialog button[type=submit]").click()
    page.get_by_label("Case name").fill("Synthetic case")
    click("Save case")
    expect(page.locator("dialog [role=status]")).to_have_text("Case saved.")
    page.reload()
    click("Saved")
    page.locator(".case-item button").first.click()
    page.locator(".parts [data-part=fact]").click()
    expect(page.locator(".match")).to_be_visible()
    page.locator("nav button").nth(1).click()
    click("Calculate")
    expect(page.locator(".summary")).to_contain_text("33 months")
    assert page.locator("main").evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    click("Saved")
    click("Delete account")
    page.locator("[name=password]").fill(password)
    page.locator("dialog button[type=submit]").click()
    expect(page.locator("dialog")).not_to_be_visible()
    assert page.request.get(URL + "api/auth/me").status == 401
    browser.close()
