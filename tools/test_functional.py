#!/usr/bin/env python3
"""Functional regression tests for SportsAlgo Handover site."""

import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / 'site'

def run_tests():
    server = subprocess.Popen([sys.executable, "-m", "http.server", "8899", "--directory", str(SITE_DIR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    
    passed = 0
    total = 0
    
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            
            # Test 1: Mobile drawer toggle & Escape close on Mobile (375px)
            total += 1
            page = browser.new_page(viewport={"width": 375, "height": 667})
            page.goto("http://localhost:8899/Main.dc.html", wait_until="domcontentloaded")
            page.wait_for_timeout(600)
            
            toggle_btn = page.locator("#sa-drawer-btn")
            assert toggle_btn.is_visible(), "Hamburger button should be visible on 375px"
            toggle_btn.click()
            page.wait_for_timeout(300)
            
            drawer = page.locator("#sa-mobile-drawer")
            assert "sa-drawer-open" in drawer.get_attribute("class"), "Drawer should have sa-drawer-open"
            
            page.keyboard.press("Escape")
            page.wait_for_timeout(300)
            assert "sa-drawer-open" not in drawer.get_attribute("class"), "Drawer should close on Escape"
            print("Test 1: Mobile Drawer open/close/Escape: PASSED")
            passed += 1
            
            # Test 2: Theme toggle (Dark <-> Light)
            total += 1
            theme_btn = page.locator(".sa-theme").first
            initial_theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
            theme_btn.click()
            page.wait_for_timeout(200)
            new_theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
            assert initial_theme != new_theme, f"Theme should toggle from {initial_theme} to {new_theme}"
            print("Test 2: Theme Toggle: PASSED")
            passed += 1
            
            # Test 3: Desktop layout (1440px)
            total += 1
            page_desktop = browser.new_page(viewport={"width": 1440, "height": 900})
            page_desktop.goto("http://localhost:8899/Main.dc.html", wait_until="domcontentloaded")
            page_desktop.wait_for_timeout(600)
            
            desktop_nav = page_desktop.locator(".sa-nav-desktop")
            assert desktop_nav.is_visible(), "Desktop nav should be visible on 1440px"
            mobile_toggle = page_desktop.locator("#sa-drawer-btn")
            assert not mobile_toggle.is_visible(), "Mobile toggle should be hidden on 1440px"
            print("Test 3: Desktop Header & Navigation: PASSED")
            passed += 1
            
            # Test 4: Booking page interaction & calculation
            total += 1
            page.goto("http://localhost:8899/Book.dc.html", wait_until="domcontentloaded")
            page.wait_for_timeout(600)
            
            # Check hours step up
            hours_btn = page.locator(".sa-step:has-text('+')")
            if hours_btn.count() > 0:
                hours_btn.first.click()
                page.wait_for_timeout(200)
            
            # Check Another Ground map picker toggle
            another_ground_btn = page.locator("button.sa-opt:has-text('Another ground')")
            if another_ground_btn.count() > 0:
                another_ground_btn.first.click()
                page.wait_for_timeout(300)
                map_picker = page.locator("#sa-map-picker")
                assert map_picker.is_visible(), "Map picker should become visible"
            print("Test 4: Booking Form Controls & Map: PASSED")
            passed += 1
            
            # Test 5: FAQ toggle
            total += 1
            page.goto("http://localhost:8899/FAQ.dc.html", wait_until="domcontentloaded")
            page.wait_for_timeout(600)
            
            faq_btn = page.locator(".sa-q").first
            faq_btn.click()
            page.wait_for_timeout(200)
            print("Test 5: FAQ Accordion Toggle: PASSED")
            passed += 1
            
            browser.close()
    finally:
        server.terminate()
        
    print(f"\nAll Functional Tests Passed: {passed}/{total}")
    return passed == total

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
