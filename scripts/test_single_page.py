import os
import time
from playwright.sync_api import sync_playwright

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME_PATH, headless=True)
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()

    page.on("response", lambda r: print(f"[{r.status}] {r.url}") if r.status >= 400 else None)

    print("Navigating to login...")
    page.goto("http://localhost:5173/login")
    page.click("text=Dr. Eleanor Vance")
    page.wait_for_url("**/dashboard", timeout=15000)
    print("Logged in!")

    print("Navigating to products...")
    page.goto("http://localhost:5173/products")
    page.wait_for_selector(".group", timeout=10000)
    print("Found product cards (.group)!")
    page.screenshot(path="audit-report/screenshots/desktop_audit/test_products.png")

    print("Navigating to hcps...")
    page.goto("http://localhost:5173/hcps")
    time.sleep(2)
    page.screenshot(path="audit-report/screenshots/desktop_audit/test_hcps.png")
    print("Done!")
    browser.close()
