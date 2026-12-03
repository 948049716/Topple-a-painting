#!/usr/bin/env python3
"""
Render the documentation art overview sheets for all 100 levels (docs/assets/levels_*_art_sheet.png).

Two house styles (matching the historical sheets):
  - "album" (Lv.1-20 / Lv.21-50): cream page, wooden panel, card per level with number badge,
    tier-colored `L{limit}` pill, artwork, name and `WxH · dominoes`.
  - "night" (Lv.51-100): navy page, 10 columns, card per level with artwork, `Lv. N 名称` and
    `L=limit · WxH` + Heavy/Bridge mechanic tag (重 / 桥 / 重+桥).

Artwork is drawn exactly like the in-game `drawMiniArt` (thin #3b2216 outer contour + crisp 1x1
palette pixels, no smoothing). Pure docs output: nothing here is packed into `minigame/`.

Usage:
  python3 tools/render-level-art-sheets.py                 # all three sheets
  python3 tools/render-level-art-sheets.py --sheets=21_50  # selected sheet(s), comma-separated

Font: ChillRoundGothic Bold (SIL OFL). Looked up at $SOURCE_FONT_TTF, /tmp/ChillRoundGothic_Bold.ttf
(the same cache `npm run build:font` downloads), then falls back to minigame/assets/game_font.ttf
(subset; may miss glyphs) or Noto CJK.
"""
import json
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.environ.get('SHEET_OUT_DIR') or os.path.join(ROOT, 'docs', 'assets')
CONTOUR = (59, 34, 22)


def load_palette():
    src = open(os.path.join(ROOT, 'minigame', 'src', 'core', 'constants.js'), encoding='utf8').read()
    block = src[src.index('export const ART_PALETTE'):]
    block = block[:block.index('};')]
    return {k: tuple(int(v[i:i + 2], 16) for i in (1, 3, 5))
            for k, v in re.findall(r"\b([A-Za-z]):\s*'(#[0-9a-fA-F]{6})'", block)}


PAL = load_palette()


def load_levels():
    out = []
    for f in ('levels_001_020', 'levels_021_050', 'levels_051_100'):
        with open(os.path.join(ROOT, 'minigame', 'levels', f + '.json'), encoding='utf8') as fh:
            out.extend(json.load(fh))
    return {d['levelId']: d for d in out}


def find_font():
    cands = [os.environ.get('SOURCE_FONT_TTF', ''), '/tmp/ChillRoundGothic_Bold.ttf',
             os.path.join(ROOT, 'minigame', 'assets', 'game_font.ttf'),
             '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
             '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc']
    for c in cands:
        if c and os.path.exists(c):
            return c
    raise SystemExit('No CJK font found (set SOURCE_FONT_TTF)')


FONT_PATH = find_font()
_font_cache = {}


def font(size):
    if size not in _font_cache:
        _font_cache[size] = ImageFont.truetype(FONT_PATH, size)
    return _font_cache[size]


def level_stats(d):
    art, types = d['art'], d['types']
    total = heavies = bridges = 0
    for y, row in enumerate(art):
        for x, ch in enumerate(row):
            if ch == '.':
                continue
            t = types[y][x]
            if t == '=':
                bridges += 1
                continue
            total += 1
            if t == '2':
                heavies += 1
    return total, heavies, bridges


def draw_art(dr, art, cx, cy, box_w, box_h, max_cell):
    H, W = len(art), len(art[0])
    sub = min(box_w / W, box_h / H, max_cell)
    ox = cx - sub * W / 2
    oy = cy - sub * H / 2
    out = max(2.0, min(4.0, sub * 0.2))
    for y in range(H):
        for x in range(W):
            if art[y][x] != '.':
                dr.rectangle([round(ox + x * sub - out), round(oy + y * sub - out),
                              round(ox + (x + 1) * sub + out) - 1, round(oy + (y + 1) * sub + out) - 1], fill=CONTOUR)
    for y in range(H):
        for x in range(W):
            ch = art[y][x]
            if ch != '.':
                dr.rectangle([round(ox + x * sub), round(oy + y * sub),
                              round(ox + (x + 1) * sub) - 1, round(oy + (y + 1) * sub) - 1], fill=PAL[ch])


def pill(dr, x, y, w, h, fill, outline, text, color, size):
    dr.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=fill, outline=outline, width=1)
    dr.text((x + w / 2, y + h / 2 + 0.5), text, fill=color, font=font(size), anchor='mm')


TIER_COLORS = {'易': (78, 152, 74), '中': (64, 132, 206), '难': (194, 58, 72), '爽': (232, 134, 34)}


def render_album(levels, ids, cols, rows, size, title, out_file):
    W, H = size
    im = Image.new('RGB', size, (249, 241, 224))
    dr = ImageDraw.Draw(im)
    dr.text((W / 2, 40), title, fill=(74, 38, 8), font=font(30), anchor='mm')
    dr.rounded_rectangle([28, 76, W - 28, H - 25], radius=20, fill=(144, 168, 118), outline=(176, 126, 56), width=5)
    for i, lid in enumerate(ids):
        d = levels[lid]
        c, r = i % cols, i // cols
        x0, y0 = 44 + c * 189, 92 + r * 204
        dr.rounded_rectangle([x0, y0, x0 + 177, y0 + 194], radius=12, fill=(166, 187, 139), outline=(238, 232, 212), width=2)
        pill(dr, x0 + 8, y0 + 8, 32, 20, (238, 198, 92), (112, 70, 24), f'{lid:02d}', (74, 38, 8), 13)
        pill(dr, x0 + 134, y0 + 8, 36, 20, TIER_COLORS.get(d['tier'], (78, 152, 74)), (56, 36, 20),
             f"L{d['limit']}", (255, 252, 244), 13)
        draw_art(dr, d['art'], x0 + 89, y0 + 95, 147, 135, 22)
        total, _, _ = level_stats(d)
        dr.text((x0 + 89, y0 + 168), d['name'], fill=(59, 34, 22), font=font(16), anchor='mm',
                stroke_width=2, stroke_fill=(238, 232, 212))
        dr.text((x0 + 89, y0 + 184), f"{len(d['art'][0])}x{len(d['art'])} · {total}", fill=(112, 107, 73),
                font=font(11), anchor='mm')
    im.save(out_file, optimize=True)


def render_night(levels, ids, cols, rows, size, title, out_file):
    W, H = size
    im = Image.new('RGB', size, (38, 43, 79))
    dr = ImageDraw.Draw(im)
    dr.text((20, 28), title, fill=(255, 236, 190), font=font(22), anchor='lm')
    for i, lid in enumerate(ids):
        d = levels[lid]
        c, r = i % cols, i // cols
        x0, y0 = 20 + c * 152, 60 + r * 178
        dr.rounded_rectangle([x0, y0, x0 + 142, y0 + 164], radius=10, fill=(148, 177, 121), outline=(92, 54, 28), width=4)
        draw_art(dr, d['art'], x0 + 71, y0 + 66, 122, 112, 14)
        _, heavies, bridges = level_stats(d)
        tag = '重+桥' if heavies and bridges else ('重' if heavies else ('桥' if bridges else ''))
        dr.text((x0 + 9, y0 + 134), f"Lv. {lid} {d['name']}", fill=(62, 36, 19), font=font(15), anchor='lm')
        dr.text((x0 + 9, y0 + 152), f"L={d['limit']} · {len(d['art'][0])}x{len(d['art'])}" + (f' {tag}' if tag else ''),
                fill=(98, 66, 38), font=font(12), anchor='lm')
    im.save(out_file, optimize=True)


SHEETS = {
    '01_20': lambda L: render_album(L, list(range(1, 21)), 5, 4, (1018, 940),
                                    '《推出一幅画》第 1-20 关像素画册（1x1 画幅）',
                                    os.path.join(OUT_DIR, 'levels_01_20_art_sheet.png')),
    '21_50': lambda L: render_album(L, list(range(21, 51)), 6, 5, (1206, 1144),
                                    '《推出一幅画》第 21-50 关像素画册（1x1 画幅）',
                                    os.path.join(OUT_DIR, 'levels_21_50_art_sheet.png')),
    '51_100': lambda L: render_night(L, list(range(51, 101)), 10, 5, (1552, 952),
                                     '《推出一幅画》第 51~100 关 纯色 1x1 像素画总览（含 P2 重骨牌 / 桥牌 / 3推 / 精绘重制）',
                                     os.path.join(OUT_DIR, 'levels_51_100_art_sheet.png')),
}


def main():
    arg = next((a for a in sys.argv[1:] if a.startswith('--sheets=')), '')
    keys = arg[len('--sheets='):].split(',') if arg else list(SHEETS)
    levels = load_levels()
    for k in keys:
        if k not in SHEETS:
            raise SystemExit(f'Unknown sheet "{k}" (choose from {", ".join(SHEETS)})')
        SHEETS[k](levels)
        print(f'Rendered docs/assets/levels_{k}_art_sheet.png (font: {os.path.basename(FONT_PATH)})')


if __name__ == '__main__':
    main()
