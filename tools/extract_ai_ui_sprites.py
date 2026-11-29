#!/usr/bin/env python3
"""
Extract crisp, halo-free RGBA UI sprites from AI-generated white-background sheets.
Uses exterior flood-fill + connected-component isolation + white-fringe decontamination.
"""
import os
import collections
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ART_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a8c8f300-e31b-45e1-8953-73f1772af580'
OUT_DIR = os.path.join(ROOT, 'design', 'ui-assets', 'ai-sprites')
RAW_DIR = os.path.join(ROOT, 'design', 'ui-assets', 'ai-raw')
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(RAW_DIR, exist_ok=True)


def luma(rgb):
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]


def matte_region(crop_rgb, fallback_outline=(58, 30, 14), white_thresh=238, max_chroma=22, keep_largest_cc=True):
    """
    Flood-fill exterior white background, optionally keep only the main connected foreground
    component (eliminates any stray neighbor bleed), then decontaminate the 2px anti-aliased fringe.
    """
    w, h = crop_rgb.size
    pix = crop_rgb.load()

    # Step 1: BFS exterior white flood fill
    bg = [[False] * w for _ in range(h)]
    q = collections.deque()

    def is_bg_candidate(x, y):
        r, g, b = pix[x, y]
        mn = min(r, g, b)
        mx = max(r, g, b)
        return mn >= white_thresh and (mx - mn) <= max_chroma

    for x in range(w):
        if is_bg_candidate(x, 0):
            bg[0][x] = True
            q.append((x, 0))
        if is_bg_candidate(x, h - 1) and not bg[h - 1][x]:
            bg[h - 1][x] = True
            q.append((x, h - 1))
    for y in range(h):
        if is_bg_candidate(0, y) and not bg[y][0]:
            bg[y][0] = True
            q.append((0, y))
        if is_bg_candidate(w - 1, y) and not bg[y][w - 1]:
            bg[y][w - 1] = True
            q.append((w - 1, y))

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                if is_bg_candidate(nx, ny):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Optional: discard tiny stray neighbor fragments by keeping only the largest connected component
    # (or components > 5% of largest, in case an icon has disconnected parts like speaker waves / '?')
    if keep_largest_cc:
        vis = [[False] * w for _ in range(h)]
        comps = []
        for y in range(h):
            for x in range(w):
                if not bg[y][x] and not vis[y][x]:
                    comp = []
                    cq = collections.deque([(x, y)])
                    vis[y][x] = True
                    touches_border = False
                    while cq:
                        cx, cy = cq.popleft()
                        comp.append((cx, cy))
                        if cx == 0 or cy == 0 or cx == w - 1 or cy == h - 1:
                            touches_border = True
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and not vis[ny][nx]:
                                vis[ny][nx] = True
                                cq.append((nx, ny))
                    comps.append((len(comp), touches_border, comp))
        if comps:
            # Prefer non-border largest component
            non_border = [c for c in comps if not c[1]]
            main_size = max((c[0] for c in (non_border or comps)))
            for sz, tb, comp in comps:
                if (tb and sz < main_size * 0.5) or sz < main_size * 0.04:
                    for cx, cy in comp:
                        bg[cy][cx] = True

    # Step 2: Distance from background into foreground
    dist = [[99] * w for _ in range(h)]
    dq = collections.deque()
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                dist[y][x] = 0
                dq.append((x, y))
    while dq:
        x, y = dq.popleft()
        d = dist[y][x]
        if d >= 3:
            continue
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and dist[ny][nx] > d + 1:
                dist[ny][nx] = d + 1
                dq.append((nx, ny))

    # Step 3: Build RGBA with smooth alpha + white decontamination
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    opix = out.load()

    for y in range(h):
        for x in range(w):
            d = dist[y][x]
            if d == 0:
                continue
            r, g, b = pix[x, y]
            if d >= 3:
                opix[x, y] = (r, g, b, 255)
                continue

            best_fg = fallback_outline
            best_y = luma(fallback_outline)
            found = False
            for oy in range(max(0, y - 2), min(h, y + 3)):
                for ox in range(max(0, x - 2), min(w, x + 3)):
                    if dist[oy][ox] >= 3:
                        c = pix[ox, oy]
                        cy = luma(c)
                        if not found or cy < best_y:
                            found = True
                            best_fg = c
                            best_y = cy

            cur_y = luma((r, g, b))
            if d == 1:
                denom = max(35.0, 252.0 - best_y)
                alpha_f = max(0.0, min(1.0, (250.0 - cur_y) / denom))
                if alpha_f < 0.08:
                    continue
                if alpha_f >= 0.96:
                    opix[x, y] = (r, g, b, 255)
                else:
                    ur = (r - (1.0 - alpha_f) * 255.0) / max(0.18, alpha_f)
                    ug = (g - (1.0 - alpha_f) * 255.0) / max(0.18, alpha_f)
                    ub = (b - (1.0 - alpha_f) * 255.0) / max(0.18, alpha_f)
                    mix = min(1.0, alpha_f * 1.15)
                    fr = int(max(0, min(255, ur * mix + best_fg[0] * (1.0 - mix))))
                    fg_c = int(max(0, min(255, ug * mix + best_fg[1] * (1.0 - mix))))
                    fb = int(max(0, min(255, ub * mix + best_fg[2] * (1.0 - mix))))
                    opix[x, y] = (fr, fg_c, fb, int(round(alpha_f * 255)))
            else:
                if cur_y > 180 and best_y < 110:
                    denom = max(35.0, 252.0 - best_y)
                    alpha_f = max(0.25, min(1.0, (252.0 - cur_y) / denom))
                    opix[x, y] = (best_fg[0], best_fg[1], best_fg[2], int(round(alpha_f * 255)))
                else:
                    opix[x, y] = (r, g, b, 255)

    alpha_band = out.getchannel('A')
    mask = alpha_band.point(lambda a: 255 if a > 12 else 0)
    bbox = mask.getbbox()
    if bbox:
        out = out.crop(bbox)
    return out


def extract_all_components(img_rgb, white_thresh=238, max_chroma=22, min_pixels=4000):
    """Find every major separated sprite on a white sheet via whole-image connected components."""
    w, h = img_rgb.size
    pix = img_rgb.load()
    bg = [[False] * w for _ in range(h)]
    q = collections.deque()

    def is_bg(x, y):
        r, g, b = pix[x, y]
        mn = min(r, g, b)
        mx = max(r, g, b)
        return mn >= white_thresh and (mx - mn) <= max_chroma

    for x in range(w):
        if is_bg(x, 0): bg[0][x] = True; q.append((x, 0))
        if is_bg(x, h - 1) and not bg[h - 1][x]: bg[h - 1][x] = True; q.append((x, h - 1))
    for y in range(h):
        if is_bg(0, y) and not bg[y][0]: bg[y][0] = True; q.append((0, y))
        if is_bg(w - 1, y) and not bg[y][w - 1]: bg[y][w - 1] = True; q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and is_bg(nx, ny):
                bg[ny][nx] = True
                q.append((nx, ny))

    vis = [[False] * w for _ in range(h)]
    found = []
    for y in range(h):
        for x in range(w):
            if not bg[y][x] and not vis[y][x]:
                cq = collections.deque([(x, y)])
                vis[y][x] = True
                minx = maxx = x
                miny = maxy = y
                count = 0
                while cq:
                    cx, cy = cq.popleft()
                    count += 1
                    if cx < minx: minx = cx
                    if cx > maxx: maxx = cx
                    if cy < miny: miny = cy
                    if cy > maxy: maxy = cy
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            cq.append((nx, ny))
                if count >= min_pixels:
                    pad = 8
                    box = (max(0, minx - pad), max(0, miny - pad), min(w, maxx + 1 + pad), min(h, maxy + 1 + pad))
                    found.append(((minx + maxx) / 2, (miny + maxy) / 2, box, count))
    return found


def fit_centered(im, target_w, target_h, fill_ratio=0.92):
    max_w = target_w * fill_ratio
    max_h = target_h * fill_ratio
    scale = min(max_w / max(1, im.width), max_h / max(1, im.height))
    nw = max(1, int(round(im.width * scale)))
    nh = max(1, int(round(im.height * scale)))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2), resized)
    return canvas


def main():
    src_circle = os.path.join(ART_DIR, 'ui_ai_circle_buttons_1795939199047.jpg')
    src_icons = os.path.join(ART_DIR, 'ui_ai_action_icons_1795939209488.jpg')
    src_domino = os.path.join(ART_DIR, 'ui_ai_domino_icons_1795939219232.jpg')

    im_circle = Image.open(src_circle).convert('RGB')
    im_icons = Image.open(src_icons).convert('RGB')
    im_domino = Image.open(src_domino).convert('RGB')
    im_circle.save(os.path.join(RAW_DIR, 'ui_ai_circle_buttons.jpg'), quality=95)
    im_icons.save(os.path.join(RAW_DIR, 'ui_ai_action_icons.jpg'), quality=95)
    im_domino.save(os.path.join(RAW_DIR, 'ui_ai_domino_icons.jpg'), quality=95)

    extracted = {}

    # 1) 3x3 Circle Wood Buttons -> 100x106 (fits exact atlas slot)
    cw, ch = im_circle.size
    circle_names = [
        ['btn_circle_sound', 'btn_circle_mute', 'btn_circle_trophy'],
        ['btn_circle_palette', 'btn_circle_gear', 'btn_circle_back'],
        ['btn_circle_close', 'btn_circle_share', 'btn_circle_help']
    ]
    for r in range(3):
        for c in range(3):
            box = (int(c * cw / 3), int(r * ch / 3), int((c + 1) * cw / 3), int((r + 1) * ch / 3))
            sp = matte_region(im_circle.crop(box), fallback_outline=(56, 28, 14), white_thresh=238, keep_largest_cc=True)
            norm = fit_centered(sp, 100, 100, fill_ratio=0.94)
            # Place inside 100x106 slot with slight vertical center for crisp parity
            slot = Image.new('RGBA', (100, 106), (0, 0, 0, 0))
            slot.paste(norm, (0, 3), norm)
            name = circle_names[r][c]
            slot.save(os.path.join(OUT_DIR, f'{name}.png'))
            extracted[name] = slot
            print(f'  {name}: crop={sp.size} -> {slot.size}')

    # 2) 3x3 Action Icons & Medals -> exact atlas slot sizes
    iw, ih = im_icons.size
    icon_specs = [
        [('icon_undo', 64, 0.90), ('icon_bulb', 64, 0.92), ('icon_reset', 64, 0.90)],
        [('icon_play', 64, 0.88), ('icon_star_gold', 64, 0.92), ('badge_red_dot', 40, 0.90)],
        [('medal_rank_1', 76, 0.92), ('medal_rank_2', 76, 0.92), ('medal_rank_3', 76, 0.92)]
    ]
    for r in range(3):
        for c in range(3):
            box = (int(c * iw / 3), int(r * ih / 3), int((c + 1) * iw / 3), int((r + 1) * ih / 3))
            name, sz, ratio = icon_specs[r][c]
            sp = matte_region(im_icons.crop(box), fallback_outline=(62, 32, 16), white_thresh=238, keep_largest_cc=True)
            norm = fit_centered(sp, sz, sz, fill_ratio=ratio)
            norm.save(os.path.join(OUT_DIR, f'{name}.png'))
            extracted[name] = norm
            print(f'  {name}: crop={sp.size} -> {norm.size}')

    # 3) Connected-component extraction for the 5 domino emblems -> ZERO neighbor bleed!
    comps = extract_all_components(im_domino, white_thresh=238, min_pixels=5000)
    assert len(comps) == 5, f'Expected 5 domino emblems, found {len(comps)}: {comps}'
    # Sort into top row (y < h*0.5, sorted by x) and bottom row (y >= h*0.5, sorted by x)
    dh = im_domino.height
    top_row = sorted([c for c in comps if c[1] < dh * 0.50], key=lambda c: c[0])
    bot_row = sorted([c for c in comps if c[1] >= dh * 0.50], key=lambda c: c[0])
    ordered = [
        ('domino_emblem_up', top_row[0][2], (26, 48, 98), 0.88),
        ('domino_emblem_right', top_row[1][2], (26, 48, 98), 0.88),
        ('domino_emblem_down', top_row[2][2], (26, 48, 98), 0.88),
        ('domino_emblem_left', bot_row[0][2], (26, 48, 98), 0.88),
        ('domino_emblem_split', bot_row[1][2], (92, 38, 8), 0.94),
    ]
    for name, box, outline, ratio in ordered:
        sp = matte_region(im_domino.crop(box), fallback_outline=outline, white_thresh=238, keep_largest_cc=True)
        norm = fit_centered(sp, 96, 96, fill_ratio=ratio)
        norm.save(os.path.join(OUT_DIR, f'{name}.png'))
        extracted[name] = norm
        print(f'  {name}: crop={sp.size} -> {norm.size}')

    # Visual QA contact sheet
    qa = Image.new('RGB', (1200, 620), (38, 43, 79))
    draw = ImageDraw.Draw(qa)
    for i, name in enumerate([n for row in circle_names for n in row]):
        im = extracted[name]
        qa.paste(im, (28 + i * 128, 30), im)
    draw.rounded_rectangle((16, 175, 1184, 300), radius=24, fill=(132, 78, 42), outline=(58, 30, 14), width=4)
    flat_icons = [spec[0] for row in icon_specs for spec in row]
    for i, name in enumerate(flat_icons):
        im = extracted[name]
        x = 34 + i * 126 + (84 - im.width) // 2
        y = 195 + (84 - im.height) // 2
        qa.paste(im, (x, y), im)
    tile_bgs = [
        ('domino_emblem_up', (208, 232, 252), (126, 174, 214)),
        ('domino_emblem_right', (208, 232, 252), (126, 174, 214)),
        ('domino_emblem_down', (208, 232, 252), (126, 174, 214)),
        ('domino_emblem_left', (208, 232, 252), (126, 174, 214)),
        ('domino_emblem_split', (252, 216, 152), (208, 136, 56)),
    ]
    draw.rounded_rectangle((16, 330, 1184, 580), radius=24, fill=(154, 172, 126), outline=(104, 62, 34), width=6)
    for i, (name, face, edge) in enumerate(tile_bgs):
        tx = 85 + i * 215
        ty = 385
        ts = 132
        draw.rounded_rectangle((tx, ty + 10, tx + ts, ty + ts + 10), radius=28, fill=edge)
        draw.rounded_rectangle((tx, ty, tx + ts, ty + ts), radius=28, fill=face, outline=edge, width=3)
        im = extracted[name]
        em = im.resize((int(ts * 0.78), int(ts * 0.78)), Image.Resampling.LANCZOS)
        qa.paste(em, (tx + (ts - em.width) // 2, ty + (ts - em.height) // 2), em)

    qa_path = os.path.join(ART_DIR, 'scratch', 'ai_sprites_qa.png')
    qa.save(qa_path)
    print('Saved clean QA sheet:', qa_path)


if __name__ == '__main__':
    main()
