#!/usr/bin/env python3
"""Audit responsiveness of SportsAlgo Handover site across viewports."""

import os
import sys
import time
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / 'site'

VIEWPORTS = [
    {"name": "small_mobile_320", "width": 320, "height": 568},
    {"name": "mobile_360", "width": 360, "height": 640},
    {"name": "mobile_375", "width": 375, "height": 667},
    {"name": "mobile_390", "width": 390, "height": 844},
    {"name": "mobile_412", "width": 412, "height": 915},
    {"name": "large_mobile_430", "width": 430, "height": 932},
    {"name": "tablet_768", "width": 768, "height": 1024},
    {"name": "tablet_landscape_1024", "width": 1024, "height": 768},
    {"name": "laptop_1280", "width": 1280, "height": 800},
    {"name": "desktop_1440", "width": 1440, "height": 900},
    {"name": "ultrawide_1920", "width": 1920, "height": 1080},
]

PAGES = [
    {"path": "/Main.dc.html", "name": "home"},
    {"path": "/Services.dc.html", "name": "services"},
    {"path": "/Process.dc.html", "name": "process"},
    {"path": "/About.dc.html", "name": "about"},
    {"path": "/FAQ.dc.html", "name": "faq"},
    {"path": "/Contact.dc.html", "name": "contact"},
    {"path": "/Book.dc.html", "name": "book"},
]

def run_audit(save_screenshots=False, prefix="baseline"):
    server = subprocess.Popen([sys.executable, "-m", "http.server", "8899", "--directory", str(SITE_DIR)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    
    screenshot_dir = ROOT / "docs" / "audit_screenshots"
    screenshot_dir.mkdir(parents=True, exist_ok=True)
    
    results = []
    total_checks = 0
    passed_checks = 0
    overflow_errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for vp in VIEWPORTS:
                context = browser.new_context(viewport={"width": vp["width"], "height": vp["height"]})
                page = context.new_page()
                
                for pg in PAGES:
                    total_checks += 1
                    url = f"http://localhost:8899{pg['path']}"
                    try:
                        page.goto(url, wait_until="domcontentloaded", timeout=10000)
                        page.wait_for_timeout(800) # allow support.js boot and DOM render
                        
                        metrics = page.evaluate("""() => {
                            const scrollW = document.documentElement.scrollWidth;
                            const clientW = document.documentElement.clientWidth;
                            const bodyScrollW = document.body ? document.body.scrollWidth : 0;
                            const diff = Math.max(scrollW - clientW, bodyScrollW - clientW);
                            
                            // find elements wider than viewport
                            const overflowing = [];
                            document.querySelectorAll('*').forEach(el => {
                                const rect = el.getBoundingClientRect();
                                if (rect.width > clientW + 2) {
                                    overflowing.push({
                                        tag: el.tagName,
                                        className: el.className || '',
                                        id: el.id || '',
                                        width: Math.round(rect.width)
                                    });
                                }
                            });
                            
                            return {
                                scrollW, clientW, diff,
                                overflowing: overflowing.slice(0, 5)
                            };
                        }""")
                        
                        has_overflow = metrics["diff"] > 1
                        if not has_overflow:
                            passed_checks += 1
                        else:
                            overflow_errors.append({
                                "viewport": vp["name"],
                                "width": vp["width"],
                                "page": pg["name"],
                                "overflow_px": metrics["diff"],
                                "culprits": metrics["overflowing"]
                            })
                            
                        if save_screenshots and (vp["width"] in [320, 375, 768, 1440]):
                            ss_path = screenshot_dir / f"{prefix}_{vp['name']}_{pg['name']}.png"
                            page.screenshot(path=str(ss_path), full_page=False)
                            
                        results.append({
                            "viewport": vp["name"],
                            "width": vp["width"],
                            "page": pg["name"],
                            "passed": not has_overflow,
                            "overflow_px": metrics["diff"]
                        })
                    except Exception as e:
                        print(f"Error testing {pg['name']} on {vp['name']}: {e}")
                context.close()
            browser.close()
    finally:
        server.terminate()
        
    print(f"Audit Complete: {passed_checks}/{total_checks} checks passed.")
    if overflow_errors:
        print(f"Found {len(overflow_errors)} overflow issues:")
        for err in overflow_errors[:10]:
            print(f"  - {err['page']} at {err['width']}px: {err['overflow_px']}px overflow. Culprits: {err['culprits']}")
    return results, overflow_errors

if __name__ == "__main__":
    save = "--screenshot" in sys.argv
    run_audit(save_screenshots=save, prefix="baseline")
