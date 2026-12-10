#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""출시 전 점검 하네스 H1~H7.

  H1 파일·발행 메타·KO/EN 사전   H2 표본 엔진 수치   H3 비밀값·개인정보·외부 전송
  H4 단위 테스트                   H5 화면 실조작(Python Playwright)   H6 디자인 감사      H7 외부 의존(CDN 0)

빠른 점검(기본): H1·H2·H3·H4·H7
전체 점검: --with-e2e --with-audit  (브라우저 필요)

사용법: python3 harness/check.py [--with-e2e] [--with-audit] [--json 보고서경로]
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import struct
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PB: list[tuple[str, str, bool, str]] = []
NODE_BIN = pathlib.Path("/workspace/.node/node-v22.23.5-linux-x64/bin")
NODE = str(NODE_BIN / "node") if (NODE_BIN / "node").exists() else "node"


def ok(key: str, name: str, detail: str = "") -> None:
    PB.append((key, name, True, detail))
    print(f"  ✓ {key} {name}" + (f" — {detail}" if detail else ""))


def bad(key: str, name: str, detail: str = "") -> None:
    PB.append((key, name, False, detail))
    print(f"  ✗ {key} {name}" + (f" — {detail}" if detail else ""))


def png_size(path: pathlib.Path):
    with open(path, "rb") as fh:
        head = fh.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", head[16:24])


def h1_files() -> None:
    need = [
        "index.html", "og.png", "robots.txt", "sitemap.xml", "manifest.webmanifest",
        "assets/app.css", "assets/app.js", "assets/waste.js",
        "assets/favicon.svg", "assets/favicon-32.png", "assets/apple-touch-icon.png",
        "assets/icon-192.png", "assets/icon-512.png",
        "data/samples.js", "i18n.js", "README.md", "LICENSE", "tests/waste.test.js",
    ]
    missing = [f for f in need if not (ROOT / f).exists()]
    if missing:
        bad("H1", "필수 파일", ",".join(missing))
    else:
        ok("H1", "필수 파일", f"{len(need)}개")

    html = (ROOT / "index.html").read_text(encoding="utf-8")
    meta_need = [
        'property="og:image"', 'property="og:image:width"', 'property="og:image:height"',
        'rel="canonical"', 'property="og:url"', 'rel="apple-touch-icon"', 'rel="icon"',
        'name="viewport"', 'name="twitter:card"', 'name="theme-color"', "application/ld+json",
    ]
    missing_meta = [m for m in meta_need if m not in html]
    if missing_meta:
        bad("H1", "발행 메타", ", ".join(missing_meta))
    else:
        ok("H1", "발행 메타", "og·canonical·아이콘·viewport·JSON-LD")

    size = png_size(ROOT / "og.png")
    if size == (1200, 630):
        ok("H1", "공유 카드 크기", "1200×630")
    else:
        bad("H1", "공유 카드 크기", str(size))

    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    if "<urlset" in sitemap and "wastebook" in sitemap and "Sitemap:" in robots:
        ok("H1", "sitemap·robots", "wastebook 주소")
    else:
        bad("H1", "sitemap·robots")

    manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
    if manifest.get("name") == "Wastebook" and len(manifest.get("icons", [])) >= 2:
        ok("H1", "웹 앱 매니페스트", f"{len(manifest['icons'])}개 아이콘")
    else:
        bad("H1", "웹 앱 매니페스트")

    ko_en = len(re.findall(r"data-en=", html))
    if ko_en >= 120:
        ok("H1", "KO/EN 사전", f"{ko_en}개 문구")
    else:
        bad("H1", "KO/EN 사전", f"{ko_en}개")

    if html.count("<h1") >= 1 and "lang" in html and "data-lang" in html:
        ok("H1", "언어 스위치", "?lang=en · lang-boot")
    else:
        bad("H1", "언어 스위치")


def h2_samples() -> None:
    script = r"""
import { analyze } from './assets/waste.js';
import { SAMPLE_BAD_KO, SAMPLE_CLEAN_KO, SAMPLE_BAD_EN, SAMPLE_CLEAN_EN } from './data/samples.js';
const bad = analyze(SAMPLE_BAD_KO);
const clean = analyze(SAMPLE_CLEAN_KO);
const en = analyze(SAMPLE_BAD_EN);
const enClean = analyze(SAMPLE_CLEAN_EN);
const got = {
  badScore: bad.score, badGrade: bad.grade, badFindings: bad.findings.length,
  high: bad.stats.highCount, med: bad.stats.medCount, low: bad.stats.lowCount,
  rows: bad.stats.rows, designated: bad.stats.designated, general: bad.stats.general, construction: bad.stats.construction,
  storageOver: bad.stats.storageOver, inputLate: bad.stats.inputLate, clear: bad.stats.clear, band: bad.band,
  cleanScore: clean.score, cleanFindings: clean.findings.length,
  enScore: en.score, enFindings: en.findings.length,
  enCleanScore: enClean.score, enCleanFindings: enClean.findings.length,
};
const want = {
  badScore: 77.8, badGrade: 'B', badFindings: 9, high: 5, med: 3, low: 1,
  rows: 10, designated: 5, general: 4, construction: 1, storageOver: 5, inputLate: 5,
  clear: 1, band: 'blocked',
  cleanScore: 100, cleanFindings: 0, enScore: 77.8, enFindings: 9,
  enCleanScore: 100, enCleanFindings: 0,
};
const diff = Object.keys(want).filter((k) => {
  const a = got[k], b = want[k];
  return typeof b === 'number' ? Math.abs(Number(a) - b) > 1e-9 : a !== b;
});
console.log(JSON.stringify({ ok: diff.length === 0, diff, got }));
"""
    (ROOT / "_harness.mjs").write_text(script, encoding="utf-8")
    r = subprocess.run([NODE, str(ROOT / "_harness.mjs")], capture_output=True, text=True, cwd=str(ROOT))
    (ROOT / "_harness.mjs").unlink(missing_ok=True)
    try:
        out = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        bad("H2", "표본 엔진", (r.stdout + r.stderr)[-200:])
        return
    if out["ok"]:
        ok("H2", "표본 엔진 수치", "bad 77.8 B · 9건 · clean 100.0 · EN 동일")
    else:
        bad("H2", "표본 엔진 수치", json.dumps(out["diff"], ensure_ascii=False) + " " + json.dumps(out["got"], ensure_ascii=False))


def h3_privacy() -> None:
    files = [p for p in ROOT.rglob("*") if p.is_file() and "node_modules" not in p.parts and ".git" not in p.parts and p.suffix in {".js", ".html", ".css", ".json", ".md"}]
    secret = re.compile(r"(sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_\-]{20,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)")
    hits = []
    for p in files:
        t = p.read_text(encoding="utf-8", errors="ignore")
        if secret.search(t):
            hits.append(p.name)
    if hits:
        bad("H3", "비밀값", ", ".join(hits))
    else:
        ok("H3", "비밀값", f"{len(files)}개 파일")

    app = (ROOT / "assets" / "app.js").read_text(encoding="utf-8")
    engine = (ROOT / "assets" / "charter.js").read_text(encoding="utf-8")
    net = re.findall(r"\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b", app + engine)
    if net:
        bad("H3", "전송 코드", ", ".join(sorted(set(net))))
    else:
        ok("H3", "전송 코드", "fetch·XHR·beacon 0")

    store = re.findall(r"localStorage|sessionStorage|indexedDB", app + engine)
    if store:
        bad("H3", "저장 코드", ", ".join(sorted(set(store))))
    else:
        ok("H3", "저장 코드", "대장 저장 0")


def h4_tests() -> None:
    r = subprocess.run(
        [NODE, "node_modules/vitest/vitest.mjs", "run", "--pool=forks", "--reporter=dot"],
        capture_output=True, text=True, cwd=str(ROOT),
        env={**__import__("os").environ, "NODE_OPTIONS": "--require ./scripts/local-dns.cjs"},
    )
    m = re.search(r"Tests\s+(\d+) passed", r.stdout)
    if m:
        ok("H4", "단위 테스트", f"{m.group(1)} passed")
    else:
        bad("H4", "단위 테스트", (r.stdout + r.stderr)[-300:])


def h7_external() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    ext = re.findall(r'(?:src|href)="(https?://[^"]+)"', html)
    ext = [u for u in ext if not any(k in u for k in ("changgi.github.io", "github.com/changgi", "changgi.archives.ai.kr"))]
    if ext:
        bad("H7", "외부 참조", ", ".join(ext[:4]))
    else:
        ok("H7", "외부 참조", "CDN 0")
    css = (ROOT / "assets" / "app.css").read_text(encoding="utf-8")
    if re.search(r"@import\s+url\(['\"]?https?:", css) or re.search(r"url\(['\"]?https?://", css):
        bad("H7", "CSS 외부 자원")
    else:
        ok("H7", "CSS 외부 자원", "0")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--with-e2e", action="store_true")
    ap.add_argument("--with-audit", action="store_true")
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    print("Wastebook 출시 전 점검")
    h1_files()
    h2_samples()
    h3_privacy()
    h4_tests()
    h7_external()

    if args.with_e2e:
        r = subprocess.run(["python3", "scripts/e2e_check.py"], capture_output=True, text=True, cwd=str(ROOT))
        last = [l for l in r.stdout.strip().splitlines() if "통과" in l]
        if r.returncode == 0:
            ok("H5", "화면 실조작", last[-1] if last else "")
        else:
            bad("H5", "화면 실조작", last[-1] if last else r.stdout[-200:])

    if args.with_audit:
        r = subprocess.run(["python3", "scripts/audit_local.py"], capture_output=True, text=True, cwd=str(ROOT))
        scores = re.findall(r"(\d+\.\d)/100 \((A\+|[A-F])\)", r.stdout)
        if scores and all(float(s) >= 99.95 for s, _ in scores):
            ok("H6", "디자인 감사", " · ".join(f"{s} {g}" for s, g in scores))
        else:
            bad("H6", "디자인 감사", str(scores))

    failed = [p for p in PB if not p[2]]
    print(f"\n{len(PB) - len(failed)}/{len(PB)} 통과")
    if args.json:
        pathlib.Path(args.json).write_text(json.dumps({"passed": len(PB) - len(failed), "total": len(PB), "checks": PB}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
