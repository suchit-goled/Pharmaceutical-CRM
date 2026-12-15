import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
SCREENSHOT_DIR = ROOT_DIR / "audit-report" / "screenshots" / "desktop_audit"
SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

def run_desktop_audit():
    console_errors = []
    console_warnings = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            headless=True
        )

        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            locale="en-IN",
            timezone_id="Asia/Kolkata"
        )
        page = context.new_page()

        def handle_console(msg):
            if msg.type == "error":
                console_errors.append(f"[{msg.type.upper()}] {msg.text}")
            elif msg.type == "warning":
                console_warnings.append(f"[{msg.type.upper()}] {msg.text}")

        page.on("console", handle_console)
        page.on("pageerror", lambda err: console_errors.append(f"[UNHANDLED_EXCEPTION] {err}"))

        print("[1/3] Logging in as Administrator...")
        page.goto("http://localhost:5173/login")
        page.click("text=Dr. Eleanor Vance")
        page.wait_for_url("**/dashboard", timeout=15000)
        time.sleep(2)
        page.screenshot(path=str(SCREENSHOT_DIR / "01_admin_dashboard.png"))
        print("  [OK] Admin Dashboard captured")

        admin_routes = [
            ("/products", "02_admin_products.png"),
            ("/hcps", "03_admin_hcps.png"),
            ("/hcos", "04_admin_hcos.png"),
            ("/interactions", "05_admin_interactions.png"),
            ("/leads", "06_admin_leads.png"),
            ("/tasks", "07_admin_tasks.png"),
            ("/campaigns", "08_admin_campaigns.png"),
            ("/reports", "09_admin_reports.png"),
            ("/admin/users", "10_admin_users.png"),
            ("/admin/audit-logs", "11_admin_audit_logs.png"),
        ]

        for route, filename in admin_routes:
            try:
                page.goto(f"http://localhost:5173{route}")
                page.wait_for_load_state("networkidle")
                time.sleep(2)
                page.screenshot(path=str(SCREENSHOT_DIR / filename))
                print(f"  [OK] Route {route} captured -> {filename}")
            except Exception as e:
                print(f"  [WARN] Route {route} error: {e}")

        context.close()

        print("[2/3] Inspecting Doctor clinical workflows...")
        doc_context = browser.new_context(viewport={"width": 1440, "height": 900})
        doc_page = doc_context.new_page()
        doc_page.on("console", handle_console)
        doc_page.goto("http://localhost:5173/login")
        doc_page.click("text=Dr. Gregory House")
        doc_page.wait_for_url("**/dashboard", timeout=15000)
        time.sleep(2)

        for route, filename in [
            ("/appointments", "12_doctor_appointments.png"),
            ("/medical-reports", "13_doctor_medical_reports.png"),
            ("/nearby-healthcare", "14_doctor_nearby_map.png")
        ]:
            doc_page.goto(f"http://localhost:5173{route}")
            doc_page.wait_for_load_state("networkidle")
            time.sleep(2)
            doc_page.screenshot(path=str(SCREENSHOT_DIR / filename))
            print(f"  [OK] Doctor Route {route} captured -> {filename}")

        doc_context.close()

        print("[3/3] Inspecting Pharmacist dispensing workflows...")
        pharm_context = browser.new_context(viewport={"width": 1440, "height": 900})
        pharm_page = pharm_context.new_page()
        pharm_page.on("console", handle_console)
        pharm_page.goto("http://localhost:5173/login")
        pharm_page.click("text=Mike Ross, R.Ph")
        pharm_page.wait_for_url("**/dashboard", timeout=15000)
        time.sleep(2)

        for route, filename in [
            ("/pharmacy-orders", "15_pharmacy_orders.png"),
            ("/pharmacy-inventory", "16_pharmacy_inventory.png")
        ]:
            pharm_page.goto(f"http://localhost:5173{route}")
            pharm_page.wait_for_load_state("networkidle")
            time.sleep(2)
            pharm_page.screenshot(path=str(SCREENSHOT_DIR / filename))
            print(f"  [OK] Pharmacist Route {route} captured -> {filename}")

        pharm_context.close()
        browser.close()

    print("\n--- CONSOLE AUDIT SUMMARY ---")
    print(f"Console Errors: {len(console_errors)}")
    for err in console_errors[:10]:
        print(f"  ! {err}")
    print(f"Console Warnings: {len(console_warnings)}")
    for warn in console_warnings[:5]:
        print(f"  * {warn}")
    print(f"[SUCCESS] Desktop visual inspection complete! Total screenshots: 16 saved to {SCREENSHOT_DIR}")

if __name__ == "__main__":
    run_desktop_audit()
