#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Wastebook 아이콘·공유 카드(og.png 1200×630)를 만든다. 화면과 같은 팔레트, Pillow 만 사용.

실행: python3 scripts/make_og.py
"""
from __future__ import annotations

import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

SANS = ["/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf", "/usr/share/fonts/truetype/nanum/NanumGothic.ttf"]
SERIF = ["/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf", "/usr/share/fonts/truetype/nanum/NanumMyeongjo.ttf"]
MONO = ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"]

PAPER = (237, 239, 238)
CARD = (251, 252, 251)
INK = (26, 29, 32)
DEEP = (45, 62, 80)
DEEP2 = (77, 96, 118)
MUT = (74, 79, 84)
FAINT = (91, 97, 102)
RULE = (204, 211, 209)
SIGNAL = (154, 74, 44)
SIGNAL_SOFT = (247, 229, 220)

NAME = "Wastebook"
SUB = "사업장 폐기물 대장 점검"
HEAD_1 = "보관은 기한 안에,"
HEAD_2 = "인계는 번호로"
CHIPS = [("10", "표본 사업장"), ("8", "점검 신호"), ("21", "대장 항목"), ("0", "전송")]


def _font(paths, size):
    for p in paths:
        if pathlib.Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                continue
    return ImageFont.load_default()


def sans(size):
    return _font(SANS, size)


def serif(size):
    return _font(SERIF, size)


def mono(size):
    return _font(MONO, size)


SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Wastebook">\n'
    '<rect width="64" height="64" rx="13" fill="#2d3e50"/>\n'
    '<rect x="14" y="20" width="36" height="34" rx="4" fill="#e3e9ed"/>\n'
    '<rect x="12" y="15" width="40" height="6" rx="3" fill="#b9c6cf"/>\n'
    '<rect x="22" y="27" width="20" height="13" rx="2" fill="#d9a520"/>\n'
    '<rect x="26" y="31" width="12" height="2.2" rx="1.1" fill="#2d3e50"/>\n'
    '<rect x="26" y="35" width="8" height="2.2" rx="1.1" fill="#2d3e50"/>\n'
    '<path d="M39 46l3-6 3 6z" fill="#9a4a2c"/>\n'
    '</svg>\n'
)


def main() -> int:
    ASSETS.mkdir(parents=True, exist_ok=True)
    (ASSETS / "favicon.svg").write_text(SVG, encoding="utf-8")

    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    for y in range(0, H, 4):
        d.line([(0, y), (W, y)], fill=(228, 232, 231))
    d.ellipse([-260, -260, 520, 300], fill=(222, 229, 227))
    d.ellipse([840, -180, 1480, 320], fill=(246, 230, 221))

    d.rounded_rectangle([72, 62, 130, 120], radius=13, fill=DEEP)
    d.text((83, 77), "WB", font=sans(24), fill=(223, 231, 236))
    d.text((148, 66), NAME, font=serif(38), fill=DEEP)
    d.text((148, 112), SUB, font=sans(19), fill=FAINT)
    d.text((W - 76, 74), "store, hand over, treat", font=mono(17), fill=FAINT, anchor="ra")

    d.text((74, 178), HEAD_1, font=serif(64), fill=INK)
    d.text((74, 262), HEAD_2, font=serif(72), fill=DEEP)

    body = "지정 45·60일 · 일반·건설 90일 · 인계 입력 2일 · 처리업 허가 · 대장 3년"
    d.text((78, 406), body, font=sans(21), fill=DEEP2)

    d.rounded_rectangle([74, 440, W - 74, 548], radius=14, fill=CARD, outline=RULE, width=1)
    x = 100
    for num, label in CHIPS:
        d.text((x, 456), num, font=serif(38), fill=DEEP)
        d.text((x, 506), label, font=sans(17), fill=FAINT)
        x += 185

    d.rounded_rectangle([W - 330, 452, W - 100, 536], radius=12, fill=SIGNAL_SOFT, outline=(216, 180, 168), width=1)
    d.text((W - 300, 462), "표본 77.8 · B", font=sans(24), fill=SIGNAL)
    d.text((W - 300, 500), "지적 9건 · 전송 0", font=sans(18), fill=MUT)

    d.text((76, 578), "changgi.github.io/wastebook", font=mono(17), fill=FAINT)
    d.text((W - 76, 578), "MIT · KO/EN · 0 bytes sent", font=mono(17), fill=FAINT, anchor="ra")

    img.save(ROOT / "og.png", optimize=True)

    def icon(size: int, path: pathlib.Path):
        icon_img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        di = ImageDraw.Draw(icon_img)
        r = max(2, size // 5)
        di.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=DEEP + (255,))
        di.rounded_rectangle([size * 0.22, size * 0.30, size * 0.78, size * 0.84], radius=max(1, size // 20), fill=(227, 233, 237, 255))
        di.rounded_rectangle([size * 0.19, size * 0.22, size * 0.81, size * 0.31], radius=max(1, size // 22), fill=(185, 198, 207, 255))
        di.rounded_rectangle([size * 0.32, size * 0.42, size * 0.68, size * 0.60], radius=max(1, size // 40), fill=(217, 165, 32, 255))
        di.rectangle([size * 0.37, size * 0.48, size * 0.63, size * 0.49 + max(1, size // 60)], fill=DEEP + (255,))
        di.rectangle([size * 0.37, size * 0.54, size * 0.55, size * 0.55 + max(1, size // 60)], fill=DEEP + (255,))
        di.polygon([(size * 0.62, size * 0.78), (size * 0.68, size * 0.66), (size * 0.74, size * 0.78)], fill=SIGNAL + (255,))
        icon_img.save(path)

    icon(512, ASSETS / "icon-512.png")
    icon(192, ASSETS / "icon-192.png")
    icon(180, ASSETS / "apple-touch-icon.png")
    icon(32, ASSETS / "favicon-32.png")
    print("wrote og.png, favicon.svg, icons")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
