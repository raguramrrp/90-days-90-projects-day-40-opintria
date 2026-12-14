import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
SCREENSHOTS_DIR = ROOT_DIR / "screenshots"
EXTRA_DIR = SCREENSHOTS_DIR / "extra"
SCREENSHOTS_DIR.mkdir(exist_ok=True)
EXTRA_DIR.mkdir(parents=True, exist_ok=True)

PORT = 8042
BASE_URL = f"http://127.0.0.1:{PORT}"
VIEWPORT = {"width": 1920, "height": 1080}  # 16:9 @ 2x -> 3840x2160 (4K UHD)

SAMPLE_SHOT = Path(
    r"C:\Users\ragur\.gemini\antigravity\brain\07606d61-f1bb-4bfe-b62e-28ac9f137296\scratch\test_product_screenshot.png"
)


def wait_for_url(url: str, timeout: int = 30) -> bool:
    start = time.time()
    while time.time() - start < timeout:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=2) as resp:
                if resp.status in (200, 304, 404):
                    return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


def ensure_sample_screenshot() -> Path:
    if SAMPLE_SHOT.exists():
        return SAMPLE_SHOT
    # Fallback generator if scratch image is absent
    from PIL import Image, ImageDraw, ImageFont

    fallback = EXTRA_DIR / "_ocr_test_input.png"
    img = Image.new("RGB", (960, 420), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle([(0, 0), (960, 54)], fill=(19, 25, 33))
    try:
        f_title = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 30)
        f_body = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 22)
    except Exception:
        f_title = f_body = ImageFont.load_default()
    draw.text((36, 90), "Samsung Galaxy S24 5G AI Smartphone", fill=(15, 17, 17), font=f_title)
    draw.text((36, 145), "GTIN: 8806095367125  |  Model: SM-S921B", fill=(86, 89, 89), font=f_body)
    img.save(fallback, format="PNG")
    return fallback


def capture_all():
    server_proc = None
    db_path = ROOT_DIR / "backend" / "opintria.db"
    db_backup = EXTRA_DIR / "_opintria_db_backup.tmp"
    if db_path.exists():
        shutil.copy2(db_path, db_backup)
    try:
        print(f"[*] Starting OPINTRIA server on {BASE_URL}...", flush=True)
        server_proc = subprocess.Popen(
            [
                str(ROOT_DIR / ".venv" / "Scripts" / "python.exe"),
                "-m",
                "uvicorn",
                "app.main:app",
                "--app-dir",
                "backend",
                "--host",
                "127.0.0.1",
                "--port",
                str(PORT),
            ],
            cwd=str(ROOT_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if not wait_for_url(f"{BASE_URL}/api/health", timeout=25):
            raise RuntimeError(f"OPINTRIA server failed to start on {BASE_URL}")
        print(f"[+] Server ready on {BASE_URL}", flush=True)

        ocr_image = ensure_sample_screenshot()

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport=VIEWPORT, device_scale_factor=2)
            page = context.new_page()

            # Ensure unauthenticated public shopper session first
            page.goto(f"{BASE_URL}/dashboard")
            page.evaluate("() => { localStorage.clear(); }")
            page.goto(f"{BASE_URL}/dashboard", wait_until="networkidle")
            page.wait_for_timeout(1200)

            # ------------------------------------------------------------------
            # MAIN 1: Product Discovery Homepage
            # ------------------------------------------------------------------
            print("[+] Capturing main 01_product_discovery.png...", flush=True)
            page.screenshot(path=str(SCREENSHOTS_DIR / "01_product_discovery.png"))

            # ------------------------------------------------------------------
            # MAIN 2 & EXTRA: URL Lookup & Screenshot OCR Lookup
            # ------------------------------------------------------------------
            print("[+] Testing URL lookup & capturing extra/07_url_link_lookup.png...", flush=True)
            search_input = page.locator("input[placeholder*='marketplace link']")
            search_input.fill("https://www.amazon.in/dp/B09XS7JWHH")
            page.get_by_role("button", name="Compare Reviews").click()
            page.wait_for_selector("text=Link Lookup", timeout=10000)
            page.wait_for_timeout(800)
            page.screenshot(path=str(EXTRA_DIR / "07_url_link_lookup.png"))

            # Clear and test Screenshot OCR Lookup -> MAIN 2
            page.get_by_role("button", name="Clear", exact=True).click()
            page.wait_for_timeout(400)
            print("[+] Testing Screenshot OCR lookup & capturing 02_screenshot_and_link_lookup.png...", flush=True)
            file_input = page.locator("input[type='file'][accept*='image/png']")
            file_input.set_input_files(str(ocr_image))
            page.wait_for_selector("text=Screenshot OCR Match", timeout=15000)
            page.wait_for_timeout(800)
            page.screenshot(path=str(SCREENSHOTS_DIR / "02_screenshot_and_link_lookup.png"))
            page.screenshot(path=str(EXTRA_DIR / "08_screenshot_ocr_lookup.png"))

            # ------------------------------------------------------------------
            # MAIN 3 & EXTRA: Product Detail, Offers, Real Price, Pros/Cons & Q&A
            # ------------------------------------------------------------------
            print("[+] Capturing Product Detail, Real Price, Verified Pros/Cons & Q&A...", flush=True)
            page.goto(f"{BASE_URL}/products/1", wait_until="networkidle")
            page.wait_for_timeout(1000)
            # Top 3-part Product Detail view -> EXTRA 09
            page.screenshot(path=str(EXTRA_DIR / "09_product_detail_offers_and_brief.png"))

            # Scroll to Verified Pros/Cons + Ask About This Product and ask a question
            qa_input = page.locator("input[placeholder*='Ask buyers anything']")
            qa_input.scroll_into_view_if_needed()
            qa_input.fill("battery life")
            page.get_by_role("button", name="Ask Reviews").click()
            page.wait_for_selector("text=matching customer review", timeout=10000)
            page.wait_for_timeout(700)
            # Scroll slightly above Pros & Cons so Pros/Cons + Q&A + Reviews frame cleanly -> MAIN 3 & EXTRA 10
            pros_header = page.locator("text=What Verified Buyers Praise")
            if pros_header.count() > 0:
                pros_header.scroll_into_view_if_needed()
                page.evaluate("() => window.scrollBy(0, -140)")
                page.wait_for_timeout(500)
            page.screenshot(path=str(SCREENSHOTS_DIR / "03_product_detail_reviews_qa.png"))
            page.screenshot(path=str(EXTRA_DIR / "10_product_pros_cons_and_qa.png"))

            # ------------------------------------------------------------------
            # MAIN 4: Side-by-Side Compare Products (/compare)
            # ------------------------------------------------------------------
            print("[+] Capturing main 04_compare_products_side_by_side.png...", flush=True)
            page.goto(f"{BASE_URL}/compare?ids=1,7", wait_until="networkidle")
            page.wait_for_timeout(1000)
            page.screenshot(path=str(SCREENSHOTS_DIR / "04_compare_products_side_by_side.png"))

            # ------------------------------------------------------------------
            # MAIN 5: Cross-Platform Price Comparison (/price-comparison)
            # ------------------------------------------------------------------
            print("[+] Capturing main 05_price_comparison_offers.png...", flush=True)
            page.goto(f"{BASE_URL}/price-comparison?product_id=1", wait_until="networkidle")
            page.wait_for_timeout(1000)
            page.screenshot(path=str(SCREENSHOTS_DIR / "05_price_comparison_offers.png"))

            # ------------------------------------------------------------------
            # MAIN 6: Cross-Marketplace Trust Intelligence (/trust-intelligence)
            # ------------------------------------------------------------------
            print("[+] Capturing main 06_trust_intelligence_comparison.png...", flush=True)
            page.goto(f"{BASE_URL}/trust-intelligence?product_id=1", wait_until="networkidle")
            page.wait_for_timeout(1000)
            page.screenshot(path=str(SCREENSHOTS_DIR / "06_trust_intelligence_comparison.png"))

            # ------------------------------------------------------------------
            # EXTRA: Public Reviews Explorer, Saved Watchlist & Bookmarklet
            # ------------------------------------------------------------------
            print("[+] Capturing extra public feature views...", flush=True)
            page.goto(f"{BASE_URL}/reviews", wait_until="networkidle")
            page.wait_for_timeout(900)
            page.screenshot(path=str(EXTRA_DIR / "11_reviews_explorer.png"))

            page.goto(f"{BASE_URL}/dashboard", wait_until="networkidle")
            page.wait_for_timeout(600)
            page.get_by_role("button", name="Saved products").click()
            page.wait_for_timeout(500)
            page.screenshot(path=str(EXTRA_DIR / "12_saved_watchlist_dropdown.png"))

            page.locator("header button:has-text('Account')").click()
            page.wait_for_timeout(300)
            page.get_by_role("button", name="Browser Check Button").click()
            page.wait_for_timeout(400)
            page.screenshot(path=str(EXTRA_DIR / "13_browser_check_bookmarklet.png"))

            # ------------------------------------------------------------------
            # EXTRA: Authenticate as Manager (temp session, DB restored on exit)
            # ------------------------------------------------------------------
            print("[+] Authenticating temporary manager session for manager feature screenshots...", flush=True)
            page.evaluate(
                """async () => {
                    const res = await fetch('/api/auth/register', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({
                            name: 'OPINTRIA Lead Analyst',
                            email: 'capture_mgr@opintria.local',
                            password: 'OpintriaCapture!2026'
                        })
                    });
                    if (res.ok) {
                        const data = await res.json();
                        localStorage.setItem('opintria_token', data.access_token);
                    }
                }"""
            )
            page.wait_for_timeout(400)

            # Review Analyzer with real analysis execution (on existing product Sony WH-1000XM5)
            page.goto(f"{BASE_URL}/review-analyzer", wait_until="networkidle")
            page.wait_for_timeout(800)
            ta = page.locator("main textarea").first
            if ta.count() > 0:
                ta.fill("Battery lasts over 28 hours on flights and noise cancellation is reliable in busy offices.")
                analyze_btn = page.get_by_role("button", name="Run Review Analysis")
                if analyze_btn.count() > 0:
                    analyze_btn.click()
                    page.wait_for_selector("text=Risk Indicators", timeout=10000)
                    page.wait_for_timeout(600)
            page.screenshot(path=str(EXTRA_DIR / "14_manager_review_analyzer.png"))

            for path, fname in [
                ("/investigations", "15_manager_investigations.png"),
                ("/reports", "16_manager_reports_analytics.png"),
                ("/data-sources", "17_manager_data_sources.png"),
                ("/reviewer-intelligence", "18_manager_reviewer_intelligence.png"),
            ]:
                print(f"[+] Capturing extra/{fname}...", flush=True)
                page.goto(f"{BASE_URL}{path}", wait_until="networkidle")
                page.wait_for_timeout(1000)
                page.screenshot(path=str(EXTRA_DIR / fname))

            browser.close()
        print("[SUCCESS] All 4K 16:9 screenshots captured cleanly.", flush=True)
    finally:
        if server_proc:
            server_proc.terminate()
            try:
                server_proc.wait(timeout=5)
            except Exception:
                server_proc.kill()
        if db_backup.exists():
            shutil.copy2(db_backup, db_path)
            db_backup.unlink(missing_ok=True)


if __name__ == "__main__":
    capture_all()
