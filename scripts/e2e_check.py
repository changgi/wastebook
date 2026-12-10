#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""화면 실조작 검증 (Playwright) — 표본 → 점수 → 기한표 → 필터 → 단계 판 → 표 → 내보내기 → 영문판 → 모바일(Wastebook).

정적 서버를 이 프로세스 안에서 띄우고 실제 브라우저로 눌러 확인한다. 실패하면 종료코드 1.

사용법: python3 scripts/e2e_check.py [--shots snapshots]
"""
from __future__ import annotations

import argparse
import functools
import http.server
import os
import pathlib
import re
import socketserver
import sys
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")
sys.path.insert(0, str(ROOT / "scripts"))

import sandbox_browser as sb  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

HANGUL = re.compile(r"[\uac00-\ud7af]")


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass


def serve(directory: pathlib.Path, port: int = 0):
    handler = functools.partial(Quiet, directory=str(directory))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", default="")
    args = ap.parse_args()

    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    httpd = serve(ROOT)
    port = httpd.server_address[1]
    url = f"http://127.0.0.1:{port}/index.html"

    results: list[tuple[str, bool, str]] = []
    errors: list[str] = []
    err2: list[str] = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append((name, bool(ok), detail))
        print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))

    with sync_playwright() as p:
        browser = sb.launch(p, attempts=5, retry_wait=(0.5, 1.0, 2.0, 3.0))
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        resp = None
        for _ in range(3):
            try:
                resp = page.goto(url, wait_until="load", timeout=30000)
                break
            except Exception:
                page.wait_for_timeout(500)
        page.wait_for_function("document.querySelector('#score').textContent.trim() !== '—'", timeout=25000)

        check("응답 200", resp is not None and resp.status == 200, str(resp.status if resp else "none"))
        check("h1 하나", page.locator("h1").count() == 1)
        check("표본 점수 77.8", page.inner_text("#score") == "77.8", page.inner_text("#score"))
        check("등급 B", page.inner_text("#grade") == "B", page.inner_text("#grade"))
        check("입력 상태", "폐기물 10건" in page.inner_text("#input-status"), page.inner_text("#input-status"))
        check("발견 9건", page.locator("#findings li").count() == 9, str(page.locator("#findings li").count()))
        check("높음 5건", page.inner_text("#c-high") == "5", page.inner_text("#c-high"))
        check("보통 3건", page.inner_text("#c-med") == "3", page.inner_text("#c-med"))
        check("낮음 1건", page.inner_text("#c-low") == "1", page.inner_text("#c-low"))
        check("여덟 신호 막대", page.locator("#axis-bars .axis").count() == 8, str(page.locator("#axis-bars .axis").count()))
        check("행 막대 10", page.locator("#row-chart .srow").count() == 10, str(page.locator("#row-chart .srow").count()))
        check("기한표 10행", page.locator("#due-table tbody tr").count() == 10, str(page.locator("#due-table tbody tr").count()))
        check("기한표 붉은 칸", page.locator('#due-table td[data-k="over"]').count() >= 8, str(page.locator('#due-table td[data-k="over"]').count()))
        check("단계 판 10행", page.locator("#stage-grid .qrow").count() == 10, str(page.locator("#stage-grid .qrow").count()))
        check("단계 칸 80", page.locator("#stage-grid .cell").count() == 80, str(page.locator("#stage-grid .cell").count()))
        check("표 10행", page.locator("#ident-table tbody tr").count() == 10, str(page.locator("#ident-table tbody tr").count()))
        check("건 10", page.inner_text("#k-rows") == "10", page.inner_text("#k-rows"))
        check("지정 5", page.inner_text("#k-des") == "5", page.inner_text("#k-des"))
        check("일반 4", page.inner_text("#k-gen") == "4", page.inner_text("#k-gen"))
        check("보관 초과 5", page.inner_text("#k-over") == "5", page.inner_text("#k-over"))
        check("게이트 닫힘", "보관 기한이나 입력이 어긋났습니다" in page.inner_text("#gate"), page.inner_text("#gate"))
        check("보고서 5문장", page.locator("#report-body li").count() == 5, str(page.locator("#report-body li").count()))
        check("할 일 카드 3장", page.locator("#fix-cards .fixcard").count() == 3, str(page.locator("#fix-cards .fixcard").count()))
        check("보관 지적", "보관 기한을 넘긴" in page.inner_text("#findings"))
        check("허가번호 지적", "처리업 허가번호가 없는" in page.inner_text("#findings"))
        check("처리일 역전 지적", "처리일이 인계일보다 앞선" in page.inner_text("#findings"))
        check("단계 판 요약", "여덟 단계를 모두 채운 건 1 / 10건" in page.inner_text("#stage-note"), page.inner_text("#stage-note"))

        if shots:
            page.screenshot(path=str(shots / "wastebook-01-bad-1920.png"), full_page=True)

        page.click('.seg[data-sev="high"]')
        check("높음 필터 5건", page.locator("#findings li").count() == 5, str(page.locator("#findings li").count()))
        page.click('.seg[data-sev="med"]')
        check("보통 필터 3건", page.locator("#findings li").count() == 3, str(page.locator("#findings li").count()))
        page.click('.seg[data-sev="low"]')
        check("낮음 필터 1건", page.locator("#findings li").count() == 1, str(page.locator("#findings li").count()))
        page.click('.seg[data-sev="all"]')

        for code, want in (("storage", 5), ("manifest", 1), ("handler", 1), ("completion", 6), ("ledger", 1)):
            page.click(f'.seg2[data-code="{code}"]')
            page.wait_for_timeout(150)
            got = page.locator("#ident-table tbody tr").count()
            check(f"{code} 필터 {want}행", got == want, str(got))
        page.click('.seg2[data-code="all"]')
        page.wait_for_timeout(150)

        with page.expect_download(timeout=20000) as dl:
            page.click("#export-md")
        check("Markdown 내려받기", dl.value.suggested_filename == "wastebook-report.md", dl.value.suggested_filename)
        with page.expect_download(timeout=20000) as dl2:
            page.click("#export-csv")
        check("CSV 내려받기", dl2.value.suggested_filename == "wastebook-register.csv", dl2.value.suggested_filename)
        with page.expect_download(timeout=20000) as dl3:
            page.click("#export-json")
        check("JSON 내려받기", dl3.value.suggested_filename == "wastebook-report.json", dl3.value.suggested_filename)
        with page.expect_download(timeout=20000) as dl4:
            page.click("#export-txt")
        check("TXT 내려받기", dl4.value.suggested_filename == "wastebook-report.txt", dl4.value.suggested_filename)

        page.click("#sample-clean")
        page.wait_for_function("document.querySelector('#score').textContent.trim() === '100.0'", timeout=20000)
        page.wait_for_selector("#findings .finding--empty", timeout=10000)
        check("기한 맞는 표본 100.0", page.inner_text("#score") == "100.0", page.inner_text("#score"))
        check("A+ 등급", page.inner_text("#grade") == "A+", page.inner_text("#grade"))
        check("지적 0건", page.locator("#findings .finding--empty").count() == 1)
        check("기한 맞는 표본 게이트", "보관 기한과 입력이 대장에 남아 있습니다" in page.inner_text("#gate"), page.inner_text("#gate"))
        check("기한 맞는 표본 보관 초과 0", page.inner_text("#k-over") == "0", page.inner_text("#k-over"))

        page2 = ctx.new_page()
        page2.on("console", lambda m: err2.append(m.text) if m.type == "error" else None)
        page2.on("pageerror", lambda e: err2.append(str(e)))
        page2.goto(url + "?lang=en", wait_until="load")
        page2.wait_for_function("document.querySelector('#score').textContent.trim() !== '—'", timeout=25000)
        body = page2.inner_text("body")
        ratio = len(HANGUL.findall(body)) / max(1, len(re.findall(r"[A-Za-z\uac00-\ud7af]", body)))
        check("영문판 한글 0.02 미만", ratio < 0.02, f"{ratio:.4f}")
        check("영문 표본 점수 77.8", page2.inner_text("#score") == "77.8", page2.inner_text("#score"))
        check("영문판 lang=en", page2.evaluate("document.documentElement.lang") == "en")
        check("영문 h1", "Within the storage limit" in page2.inner_text("h1"), page2.inner_text("h1")[:40])
        check("영문판 낱말", "lots" in page2.inner_text("#input-status"), page2.inner_text("#input-status")[:80])
        check("영문판 보고서", "checked against eight signals" in page2.inner_text("#report-body"), page2.inner_text("#report-body")[:60])
        check("영문 신호 이름", "Storage limit" in page2.inner_text("#axis-bars"), page2.inner_text("#axis-bars")[:60])
        check("영문 기한표", "Accept" in page2.inner_text("#due-table"), page2.inner_text("#due-table")[:60])
        check("영문 인터페이스 한글 없음", not HANGUL.search(page2.inner_text("#input-status") + page2.inner_text("#gate") + page2.inner_text("#ident-hint")))
        check("영문판 콘솔 0", len(err2) == 0, "; ".join(err2[:2]))
        if shots:
            page2.screenshot(path=str(shots / "wastebook-01-bad-en-1920.png"), full_page=True)

        m = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.goto(url, wait_until="load")
        mp.wait_for_timeout(1200)
        over = mp.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth")
        check("390px 넘침 0", over <= 0, f"{over}px")
        tiny = mp.evaluate(
            """() => [...document.querySelectorAll('a,button,input:not([type=file]),label.file,summary')]
                 .filter(el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height < 44; }).length"""
        )
        check("390px 터치 44px", tiny == 0, f"{tiny}개")
        if shots:
            mp.screenshot(path=str(shots / "wastebook-01-bad-390.png"), full_page=True)
        browser.close()

    check("콘솔 오류 0", len([e for e in errors if "favicon" not in e.lower()]) == 0, "; ".join(errors[:3]))
    ok = sum(1 for _, passed, _ in results if passed)
    print(f"\n{ok}/{len(results)} 통과")
    httpd.shutdown()
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
