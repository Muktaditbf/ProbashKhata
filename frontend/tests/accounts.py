"""Playwright smoke journey for a disposable local test environment only."""
import secrets
from playwright.sync_api import sync_playwright, expect


with sync_playwright() as runtime:
    browser = runtime.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("dialog", lambda popup: popup.accept())
    page.goto("http://127.0.0.1:8000/")
    page.get_by_text("English", exact=True).click()

    def click(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    click("Try a sample")
    click("Plan your budget")
    page.locator(".import summary").click()
    page.locator(".import input").fill("240000")
    page.locator(".import textarea").fill("24 10000 500 50")
    click("Calculate")
    expect(page.locator(".summary")).to_contain_text("33 months")
    click("My cases")
    click("Create account")
    password = secrets.token_urlsafe(22)
    page.locator("[name=username]").fill("test_" + secrets.token_hex(6))
    page.locator("[name=password]").fill(password)
    page.locator("dialog button[type=submit]").click()
    page.get_by_label("Case name").fill("Synthetic case")
    click("Save case")
    expect(page.locator("dialog [role=status]")).to_have_text("Case saved.")
    page.reload()
    click("My cases")
    page.locator(".case-item button").first.click()
    expect(page.locator(".match")).to_be_visible()
    click("Plan your budget")
    click("Calculate")
    expect(page.locator(".summary")).to_contain_text("33 months")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    click("My cases")
    click("Delete account")
    page.locator("[name=password]").fill(password)
    page.locator("dialog button[type=submit]").click()
    expect(page.locator("dialog")).not_to_be_visible()
    assert page.request.get("http://127.0.0.1:8000/api/auth/me").status == 401
    browser.close()
