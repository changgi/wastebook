#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""배포된 Wastebook을 실제 브라우저로 확인한다 (읽기 전용).

사용법: python3 scripts/live_check.py [URL] [--shots 폴더]
"""
from __future__ import annotations

import argparse
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")
sys.path.insert(0, str(ROOT / "scripts"))

import sandbox_browser as sb  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

HANGUL = re.compile(r"[\uac00-\ud7af]")
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))
    print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?", default="https://changgi.github.io/wastebook/")
    ap.add_argument("--shots", default="")
    args = ap.parse_args()
    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    errors: list[str] = []
    with sync_playwright() as p:
        browser = sb.launch(p, attempts=5, retry_wait=(1.0, 2.0, 4.0))
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        resp = page.goto(args.url, wait_until="load", timeout=45000)
        page.wait_for_function("document.querySelector('#score').textContent.trim() !== '—'", timeout=30000)
        check("응답 200", resp is not None and resp.status == 200, str(resp.status if resp else "none"))
        check("표본 77.8 · B", page.inner_text("#score") == "77.8" and page.inner_text("#grade") == "B", page.inner_text("#score"))
        check("지적 9건", page.locator("#findings li").count() == 9, str(page.locator("#findings li").count()))
        check("여덟 신호", page.locator("#axis-bars .axis").count() == 8)
        check("단계 판", page.locator("#stage-grid .qrow").count() == 10)
        check("단계 칸 80", page.locator("#stage-grid .cell").count() == 80)
        check("기한표", page.locator("#due-table tbody tr").count() == 10)
        check("보고서 5문장", page.locator("#report-body li").count() == 5)
        check("할 일 카드 3장", page.locator("#fix-cards .fixcard").count() == 3)
        check("공유 카드 200", page.evaluate("""async () => { const r = await fetch('og.png', {method:'HEAD'}); return r.status === 200; }"""))
        page.click("#sample-clean")
        page.wait_for_function("document.querySelector('#score').textContent.trim() === '100.0'", timeout=20000)
        check("바로 선 표본 100.0", page.inner_text("#score") == "100.0", page.inner_text("#score"))
        if shots:
            page.screenshot(path=str(shots / "wastebook-1920-ko.png"), full_page=True)

        en = ctx.new_page()
        en.on("console", lambda m: errors.append("en: " + m.text) if m.type == "error" else None)
        en.on("pageerror", lambda e: errors.append("en: " + str(e)))
        en.goto(args.url + "?lang=en", wait_until="load", timeout=45000)
        en.wait_for_function("document.querySelector('#score').textContent.trim() !== '—'", timeout=30000)
        check("영문판 77.8", en.inner_text("#score") == "77.8", en.inner_text("#score"))
        check("영문판 lang", en.evaluate("document.documentElement.lang") == "en")
        check("영문 h1", "Within the storage limit" in en.inner_text("h1"))
        check("영문판 낱말", "lots" in en.inner_text("#input-status"))
        body = en.inner_text("body")
        ratio = len(HANGUL.findall(body)) / max(1, len(re.findall(r"[A-Za-z\uac00-\ud7af]", body)))
        check("영문판 한글 0.02 미만", ratio < 0.02, f"{ratio:.4f}")
        if shots:
            en.screenshot(path=str(shots / "wastebook-1920-en.png"), full_page=True)

        m = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.goto(args.url, wait_until="load", timeout=45000)
        mp.wait_for_timeout(1500)
        over = mp.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth")
        check("390px 넘침 0", over <= 0, f"{over}px")
        browser.close()

    check("콘솔 오류 0", len([e for e in errors if "favicon" not in e.lower()]) == 0, "; ".join(errors[:3]))
    ok = sum(1 for _, passed, _ in results if passed)
    print(f"\n{ok}/{len(results)} 통과")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
