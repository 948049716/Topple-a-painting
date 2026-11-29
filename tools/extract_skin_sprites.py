#!/usr/bin/env python3
"""
Extract crisp, halo-free RGBA skin sprites (3 themed awnings+mascots, 6 custom domino emblems,
and 4 board-frame corner ornaments) from AI-generated white-background sheets.
"""
import os
import collections
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ART_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f5362c94-1486-4a2d-972a-5fbf09d916b7'
OUT_DIR = os.path.join(ROOT, 'design', 'ui-assets', 'ai-sprites')
RAW_DIR = os.path.join(ROOT, 'design', 'ui-assets', 'ai-raw')
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(RAW_DIR, exist_ok=True)


def luma(rgb):
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]


def matte_region(
    crop_rgb,
    fallback_outline=(58, 30, 14),
    white_thresh=234,
    max_chroma=24,
    keep_largest_cc=False,
    strip_soft_shadow=False,
    interior_hole_boxes=None,
):
    """
    Flood-fill exterior white/near-white background, optionally strip faint low-chroma grey cast
    shadows touching the background and specified enclosed white holes, then decontaminate the
    2px anti-aliased fringe cleanly.
    """
    w, h = crop_rgb.size
    pix = crop_rgb.load()

    bg = [[False] * w for _ in range(h)]
    q = collections.deque()

    def is_bg_candidate(x, y):
        r, g, b = pix[x, y]
        mn = min(r, g, b)
        mx = max(r, g, b)
        chroma = mx - mn
        if mn >= white_thresh and chroma <= max_chroma:
            return True
        if strip_soft_shadow and mn >= 148 and chroma <= 24:
            return True
        return False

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

    if interior_hole_boxes:
        for bx0, by0, bx1, by1 in interior_hole_boxes:
            x0, y0 = int(bx0 * w), int(by0 * h)
            x1, y1 = int(bx1 * w), int(by1 * h)
            for y in range(max(0, y0), min(h, y1)):
                for x in range(max(0, x0), min(w, x1)):
                    if not bg[y][x]:
                        r, g, b = pix[x, y]
                        if min(r, g, b) >= 238 and (max(r, g, b) - min(r, g, b)) <= 14:
                            bg[y][x] = True
                            q.append((x, y))

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                if is_bg_candidate(nx, ny):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Remove tiny JPEG specks (< 16 px) and border-touching stray fragments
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
        non_border = [c for c in comps if not c[1]]
        main_size = max(c[0] for c in (non_border or comps))
        for sz, tb, comp in comps:
            if tb and sz < main_size * 0.5:
                for cx, cy in comp:
                    bg[cy][cx] = True
            elif keep_largest_cc and sz < main_size * 0.04:
                for cx, cy in comp:
                    bg[cy][cx] = True
            elif not keep_largest_cc and sz < 16:
                for cx, cy in comp:
                    bg[cy][cx] = True

    # Distance from background into foreground for 2px fringe decontamination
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
                alpha_f = max(0.0, min(1.0, (248.0 - cur_y) / denom))
                if alpha_f < 0.10:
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
                if cur_y > 176 and best_y < 115:
                    denom = max(35.0, 252.0 - best_y)
                    alpha_f = max(0.28, min(1.0, (250.0 - cur_y) / denom))
                    opix[x, y] = (best_fg[0], best_fg[1], best_fg[2], int(round(alpha_f * 255)))
                else:
                    opix[x, y] = (r, g, b, 255)

    alpha_band = out.getchannel('A')
    mask = alpha_band.point(lambda a: 255 if a > 16 else 0)
    bbox = mask.getbbox()
    if bbox:
        out = out.crop(bbox)
    return out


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


def fit_bottom_centered(im, target_w, target_h, width_ratio=0.98):
    """Fit an awning+mascot sprite cleanly aligned to the bottom edge so awning scallops line up identically."""
    scale = min((target_w * width_ratio) / max(1, im.width), (target_h * 0.96) / max(1, im.height))
    nw = max(1, int(round(im.width * scale)))
    nh = max(1, int(round(im.height * scale)))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - nw) // 2, target_h - nh - 2), resized)
    return canvas


def load_source(raw_name, art_name):
    art_path = os.path.join(ART_DIR, art_name)
    raw_path = os.path.join(RAW_DIR, raw_name)
    if os.path.exists(art_path):
        im = Image.open(art_path).convert('RGB')
        im.save(raw_path, quality=95)
        return im
    return Image.open(raw_path).convert('RGB')


def main():
    im_awn_sakura = load_source('ai_skin_awning_sakura_cat.jpg', 'ai_skin_awning_sakura_cat_1795951288372.jpg')
    im_awn_whale = load_source('ai_skin_awning_starlight_whale.jpg', 'ai_skin_awning_starlight_whale_1795951289893.jpg')
    im_awn_panda = load_source('ai_skin_awning_bamboo_panda.jpg', 'ai_skin_awning_bamboo_panda_1795951298016.jpg')
    im_emblems = load_source('ai_skin_domino_emblems.jpg', 'ai_skin_domino_emblems_1795951299095.jpg')
    im_ornaments = load_source('ai_skin_frame_ornaments.jpg', 'ai_skin_frame_ornaments_1795951299244.jpg')

    extracted = {}

    # 1) Three full-width themed awnings + mascots -> normalized 680x280 RGBA sprites (bottom-aligned)
    awn_specs = [
        ('skin_awning_sakura_cat', im_awn_sakura, (76, 38, 22), False, None),
        ('skin_awning_starlight_whale', im_awn_whale, (28, 40, 82), False, None),
        ('skin_awning_bamboo_panda', im_awn_panda, (62, 42, 22), True, [(0.585, 0.14, 0.70, 0.37)]),
    ]
    for name, src, outline, strip_shadow, hole_boxes in awn_specs:
        sp = matte_region(
            src,
            fallback_outline=outline,
            white_thresh=232,
            max_chroma=24,
            keep_largest_cc=False,
            strip_soft_shadow=strip_shadow,
            interior_hole_boxes=hole_boxes,
        )
        # Preserve aspect ratio neatly within a 680x280 slot, bottom-aligned so awning scallop edge sits at y=bottom-2
        norm = fit_bottom_centered(sp, 680, 280, width_ratio=0.985)
        norm.save(os.path.join(OUT_DIR, f'{name}.png'))
        extracted[name] = norm
        print(f'  {name}: crop={sp.size} -> {norm.size}')

    # 2) Six custom domino emblems (2 rows x 3 cols) -> 96x96 RGBA
    ew, eh = im_emblems.size
    emblem_grid = [
        [
            ('domino_sakura_normal', (84, 42, 34), 0.88),
            ('domino_whale_normal', (98, 56, 18), 0.90),
            ('domino_panda_normal', (56, 36, 26), 0.92),
        ],
        [
            ('domino_sakura_split', (86, 42, 14), 0.92),
            ('domino_whale_split', (78, 46, 32), 0.94),
            ('domino_panda_split', (92, 52, 16), 0.92),
        ],
    ]
    for r in range(2):
        for c in range(3):
            box = (int(c * ew / 3), int(r * eh / 2), int((c + 1) * ew / 3), int((r + 1) * eh / 2))
            name, outline, ratio = emblem_grid[r][c]
            sp = matte_region(
                im_emblems.crop(box),
                fallback_outline=outline,
                white_thresh=234,
                max_chroma=22,
                keep_largest_cc=False,
            )
            norm = fit_centered(sp, 96, 96, fill_ratio=ratio)
            norm.save(os.path.join(OUT_DIR, f'{name}.png'))
            extracted[name] = norm
            print(f'  {name}: crop={sp.size} -> {norm.size}')

    # 3) Four board-frame corner ornaments (1 row x 4 cols)
    ow, oh = im_ornaments.size
    orn_specs = [
        ('ornament_sakura_flower', 0, (90, 48, 16), 64, 0.92),
        ('ornament_sakura_petal', 1, (108, 56, 48), 64, 0.90),
        ('ornament_whale_corner', 2, (28, 40, 76), 84, 0.94),
        ('ornament_panda_knot', 3, (74, 46, 22), 72, 0.92),
    ]
    for name, c, outline, sz, ratio in orn_specs:
        box = (int(c * ow / 4), 0, int((c + 1) * ow / 4), oh)
        sp = matte_region(
            im_ornaments.crop(box),
            fallback_outline=outline,
            white_thresh=234,
            max_chroma=22,
            keep_largest_cc=True,
        )
        # Flip whale corner horizontally so default orientation is top-left (easier symmetric placement)
        if name == 'ornament_whale_corner':
            sp = sp.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        norm = fit_centered(sp, sz, sz, fill_ratio=ratio)
        norm.save(os.path.join(OUT_DIR, f'{name}.png'))
        extracted[name] = norm
        print(f'  {name}: crop={sp.size} -> {norm.size}')

    # Visual QA sheet on dark starry indigo background
    qa = Image.new('RGB', (1440, 820), (34, 40, 74))
    draw = ImageDraw.Draw(qa)

    # Top row: 3 awnings side by side (scaled down to 440x181)
    for i, name in enumerate(['skin_awning_sakura_cat', 'skin_awning_starlight_whale', 'skin_awning_bamboo_panda']):
        im = extracted[name].resize((440, 181), Image.Resampling.LANCZOS)
        qa.paste(im, (30 + i * 470, 26), im)

    # Middle row: 6 emblems mounted on themed domino tiles
    emblem_cards = [
        ('domino_sakura_normal', (253, 244, 228), (200, 165, 125)),
        ('domino_sakura_split', (255, 206, 126), (201, 120, 38)),
        ('domino_whale_normal', (252, 248, 238), (191, 178, 157)),
        ('domino_whale_split', (240, 200, 158), (176, 121, 76)),
        ('domino_panda_normal', (250, 238, 210), (191, 160, 116)),
        ('domino_panda_split', (252, 204, 92), (189, 122, 24)),
    ]
    for i, (name, face, edge) in enumerate(emblem_cards):
        tx = 45 + i * 228
        ty = 265
        ts = 156
        draw.rounded_rectangle((tx, ty + 10, tx + ts, ty + ts + 10), radius=30, fill=edge)
        draw.rounded_rectangle((tx, ty, tx + ts, ty + ts), radius=30, fill=face, outline=edge, width=3)
        im = extracted[name].resize((126, 126), Image.Resampling.LANCZOS)
        qa.paste(im, (tx + (ts - im.width) // 2, ty + (ts - im.height) // 2), im)

    # Bottom row: 4 ornaments on dark backdrop
    for i, name in enumerate(['ornament_sakura_flower', 'ornament_sakura_petal', 'ornament_whale_corner', 'ornament_panda_knot']):
        im = extracted[name].resize((128, 128), Image.Resampling.LANCZOS)
        qa.paste(im, (140 + i * 310, 520), im)

    os.makedirs(os.path.join(ART_DIR, 'scratch'), exist_ok=True)
    qa_path = os.path.join(ART_DIR, 'scratch', 'skin_sprites_qa.png')
    qa.save(qa_path)
    print('Saved skin sprites QA sheet:', qa_path)


if __name__ == '__main__':
    main()
