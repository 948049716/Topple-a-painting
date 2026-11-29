#!/usr/bin/env python3
"""
Extract 24 transparent dynamic mascot keyframes (3 skins x 4 poses x 2 cel frames) from
the two ultra-token-efficient 3x4 sprite sheets:
  - design/ui-assets/ai-raw/ai_skin_mascots_sheet.jpg   (Frame A -> *_0.png)
  - design/ui-assets/ai-raw/ai_skin_mascots_sheet_b.jpg (Frame B -> *_1.png)
Also generates:
  - 3 clean animal-free themed awning roofs (skin_roof_{sakura_cat,starlight_whale,bamboo_panda}.png)
  - 1 humble classic default skin awning roof (skin_roof_warm_wood.png) extracted from skin_00_warm_wood.jpg
  - design/ui-screens/skins_design_sheet_4in1.jpg (4-skin showcase sheet)
  - design/ui-assets/mascots_24frames_sheet.png   (3x8 24-frame mascot animation reference sheet)
"""
from collections import deque
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_SHEET_A = os.path.join(ROOT, 'design', 'ui-assets', 'ai-raw', 'ai_skin_mascots_sheet.jpg')
RAW_SHEET_B = os.path.join(ROOT, 'design', 'ui-assets', 'ai-raw', 'ai_skin_mascots_sheet_b.jpg')
SCREENS_DIR = os.path.join(ROOT, 'design', 'ui-screens')
SPRITES_DIR = os.path.join(ROOT, 'design', 'ui-assets', 'ai-sprites')
UI_ASSETS_DIR = os.path.join(ROOT, 'design', 'ui-assets')

ROWS = [
    ('sakura_cat', ['idle', 'watch', 'combo', 'pet']),
    ('starlight_whale', ['idle', 'watch', 'combo', 'pet']),
    ('bamboo_panda', ['idle', 'watch', 'combo', 'pet']),
]


def is_white_bg(r, g, b):
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= 230 and (hi - lo) <= 18


def remove_white_bg_floodfill(im: Image.Image) -> Image.Image:
    """
    Flood-fill pure/near-white exterior background from all 4 borders, preserving white
    fur/belly/highlights inside closed storybook outlines, with 2-pass anti-aliased fringe removal.
    """
    rgba = im.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_white_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_white_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_white_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            if visited[y][x]:
                px[x, y] = (0, 0, 0, 0)

    for _pass in range(2):
        updates = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_bg = True
                        break
                if not touches_bg:
                    continue
                lum = 0.299 * r + 0.587 * g + 0.114 * b
                sat = max(r, g, b) - min(r, g, b)
                if lum >= 232 and sat <= 20:
                    updates.append((x, y, (0, 0, 0, 0)))
                elif lum >= 150 and sat <= 36:
                    na = max(0, min(255, int(round((255.0 - lum) / 195.0 * 255.0))))
                    if na < 20:
                        updates.append((x, y, (0, 0, 0, 0)))
                    else:
                        af = na / 255.0
                        nr = max(0, min(255, int(round((r - 255.0 * (1.0 - af)) / af))))
                        ng = max(0, min(255, int(round((g - 255.0 * (1.0 - af)) / af))))
                        nb = max(0, min(255, int(round((b - 255.0 * (1.0 - af)) / af))))
                        updates.append((x, y, (nr, ng, nb, na)))
        for x, y, col in updates:
            px[x, y] = col

    return rgba


def find_split_xs(row_rgba: Image.Image, num_cols: int = 4):
    w, h = row_rgba.size
    px = row_rgba.load()
    col_counts = [sum(1 for y in range(h) if px[x, y][3] > 20) for x in range(w)]
    splits = [0]
    for i in range(1, num_cols):
        nominal = int(round(i * w / num_cols))
        lo = max(0, nominal - 55)
        hi = min(w - 1, nominal + 55)
        best_x = min(range(lo, hi + 1), key=lambda x: (col_counts[x], abs(x - nominal)))
        splits.append(best_x)
    splits.append(w)
    return splits


def find_split_ys(sheet_rgba: Image.Image, num_rows: int = 3):
    w, h = sheet_rgba.size
    px = sheet_rgba.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 20) for y in range(h)]
    splits = [0]
    for i in range(1, num_rows):
        nominal = int(round(i * h / num_rows))
        lo = max(0, nominal - 45)
        hi = min(h - 1, nominal + 45)
        best_y = min(range(lo, hi + 1), key=lambda y: (row_counts[y], abs(y - nominal)))
        splits.append(best_y)
    splits.append(h)
    return splits


def slice_sheet_rows(raw_path: str):
    sheet = Image.open(raw_path).convert('RGB')
    full_rgba = remove_white_bg_floodfill(sheet)
    row_splits = find_split_ys(full_rgba, 3)
    per_skin = {}
    for r_idx, (skin_id, poses) in enumerate(ROWS):
        y0, y1 = row_splits[r_idx], row_splits[r_idx + 1]
        row_strip = full_rgba.crop((0, y0, full_rgba.size[0], y1))
        col_splits = find_split_xs(row_strip, 4)
        items = {}
        for c_idx, pose in enumerate(poses):
            x0, x1 = col_splits[c_idx], col_splits[c_idx + 1]
            cell = row_strip.crop((x0, 0, x1, y1 - y0))
            bbox = cell.getbbox()
            if not bbox:
                raise RuntimeError(f'Empty bbox for {skin_id}_{pose} in {raw_path}')
            items[pose] = cell.crop(bbox)
        per_skin[skin_id] = items
    return per_skin


def extract_all_mascots_24():
    """
    Extract all 24 dynamic mascot frames (8 per animal: 4 poses x 2 frames) using ONE shared
    uniform scale per animal across BOTH Sheet A and Sheet B so alternating f0 <-> f1 stays
    rock-solid with identical head/body size and bottom baseline!
    """
    sheet_a = slice_sheet_rows(RAW_SHEET_A)
    sheet_b = slice_sheet_rows(RAW_SHEET_B)

    OUT_SIZE = 160
    INNER_MAX = 148
    BASELINE_Y = 154

    # Also build the 3x8 reference contact sheet on midnight blue (#2c325e)
    ref_sheet = Image.new('RGBA', (160 * 8 + 90, 160 * 3 + 40), (44, 50, 94, 255))

    for r_idx, (skin_id, poses) in enumerate(ROWS):
        max_w = 1
        max_h = 1
        for pose in poses:
            for src_map in (sheet_a, sheet_b):
                tw, th = src_map[skin_id][pose].size
                max_w = max(max_w, tw)
                max_h = max(max_h, th)

        # ONE uniform scale across all 8 frames of this animal!
        scale = min(INNER_MAX / max_w, INNER_MAX / max_h)

        col_cursor = 0
        for pose in poses:
            for f_idx, src_map in enumerate((sheet_a, sheet_b)):
                trimmed = src_map[skin_id][pose]
                tw, th = trimmed.size
                nw = max(1, int(round(tw * scale)))
                nh = max(1, int(round(th * scale)))
                resized = trimmed.resize((nw, nh), Image.Resampling.LANCZOS)

                # Center horizontally on lower-body mass centroid (bottom 55%) so floating hearts/stars/bubbles never shift body
                rpx = resized.load()
                sum_x = 0.0
                sum_a = 0.0
                y_start = int(nh * 0.45)
                for y in range(y_start, nh):
                    for x in range(nw):
                        a = rpx[x, y][3]
                        if a > 40:
                            sum_x += x * a
                            sum_a += a
                body_cx = (sum_x / sum_a) if sum_a > 0 else (nw / 2.0)

                canvas = Image.new('RGBA', (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
                dx = int(round(OUT_SIZE / 2.0 - body_cx))
                dx = max(2, min(OUT_SIZE - nw - 2, dx))
                dy = max(2, BASELINE_Y - nh)
                canvas.alpha_composite(resized, (dx, dy))

                # Save numbered frame (_0 / _1) and also keep alias without suffix for f0 backward compat
                out_name = f'mascot_{skin_id}_{pose}_{f_idx}.png'
                canvas.save(os.path.join(SPRITES_DIR, out_name), 'PNG', optimize=True)
                if f_idx == 0:
                    canvas.save(os.path.join(SPRITES_DIR, f'mascot_{skin_id}_{pose}.png'), 'PNG', optimize=True)

                ref_sheet.alpha_composite(canvas, (10 + col_cursor * 170, 10 + r_idx * 170))
                col_cursor += 1
                print(f'  Extracted {out_name}: {tw}x{th} -> {nw}x{nh} @ ({dx},{dy})')

    ref_sheet.save(os.path.join(UI_ASSETS_DIR, 'mascots_24frames_sheet.png'), 'PNG', optimize=True)
    print('  Saved design/ui-assets/mascots_24frames_sheet.png (3x8 = 24 frames)')


def build_clean_roof_warm_wood():
    """
    Extract the humble classic terracotta-red & cream scalloped atelier awning + slim warm-wood
    headboard cleanly from design/ui-screens/skin_00_warm_wood.jpg into skin_roof_warm_wood.png (680x162).
    """
    src = Image.open(os.path.join(SCREENS_DIR, 'skin_00_warm_wood.jpg')).convert('RGBA')
    # Crop generous awning band y=48..236 across full width 896
    crop = src.crop((0, 48, src.size[0], 236))
    w, h = crop.size
    px = crop.load()

    # 1) Flood-fill midnight-blue village sky from top/left/right borders (blue-dominant dark tones)
    def is_night_sky(r, g, b):
        # Midnight village sky & window glow near outer margins (B >= R + 12 or dark blue-purple)
        return (b >= r + 14 and r < 110) or (b >= 78 and r < 72 and g < 72)

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        r, g, b, _ = px[x, 0]
        if is_night_sky(r, g, b):
            visited[0][x] = True
            q.append((x, 0))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_night_sky(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_night_sky(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            if visited[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # 2) Cleanly trim board frame below the scalloped bottom dark-brown outline!
    # In crop coordinates (offset y0=48):
    #   - Scallop skirt runs roughly y = 120..178
    #   - Dark-brown scallop outline sits around y = 160..179 (R < 105, G < 52, B < 38)
    #   - Directly underneath the outline is lighter medium-brown board wood (R > 108, G > 55) or sky at outer sides.
    # For each column x, scan UPWARD from bottom y=187 to find the dark-brown scallop outline ridge (y in [150..182])!
    # First detect raw dark outline y per column inside awning x-span:
    outline_y = [None] * w
    for x in range(w):
        # Find bottom-most non-sky pixel in upper awning body (y <= 155) to verify column is inside awning
        has_awning = any(px[x, yy][3] > 0 for yy in range(60, 150))
        if not has_awning:
            for yy in range(h):
                px[x, yy] = (0, 0, 0, 0)
            continue
        # Scan down from y=148..184 to find the dark brown scallop rim (luminance minimum!)
        best_y = None
        best_lum = 999.0
        for yy in range(148, min(h, 184)):
            r, g, b, a = px[x, yy]
            if a == 0:
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < best_lum:
                best_lum = lum
                best_y = yy
        if best_y is not None and best_lum < 78:
            outline_y[x] = best_y + 1  # clean bottom contour of dark outline (no board shadow nib)

    # Interpolate any small gaps in outline_y cleanly
    valid_xs = [x for x in range(w) if outline_y[x] is not None]
    if valid_xs:
        x_min, x_max = valid_xs[0], valid_xs[-1]
        for x in range(w):
            if x < x_min or x > x_max:
                for yy in range(h):
                    px[x, yy] = (0, 0, 0, 0)
                continue
            if outline_y[x] is None:
                left = max((vx for vx in valid_xs if vx < x), default=x_min)
                right = min((vx for vx in valid_xs if vx > x), default=x_max)
                outline_y[x] = int(round((outline_y[left] + outline_y[right]) / 2))
            cut_y = outline_y[x]
            for yy in range(cut_y + 1, h):
                px[x, yy] = (0, 0, 0, 0)

    # Keep ONLY the largest connected opaque component (removes distant village window & stray stars)
    comp_seen = [[False] * w for _ in range(h)]
    best_comp = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0 and not comp_seen[y][x]:
                comp = []
                cq = deque([(x, y)])
                comp_seen[y][x] = True
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not comp_seen[ny][nx] and px[nx, ny][3] > 0:
                            comp_seen[ny][nx] = True
                            cq.append((nx, ny))
                if len(comp) > len(best_comp):
                    best_comp = comp
    keep_mask = set(best_comp)
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0 and (x, y) not in keep_mask:
                px[x, y] = (0, 0, 0, 0)

    # Anti-alias outer sky fringe along top & slanted left/right edges
    for _pass in range(2):
        updates = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = any(
                    0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                )
                if touches_bg and b > r + 4 and r < 105:
                    updates.append((x, y, (0, 0, 0, 0)))
        for x, y, col in updates:
            px[x, y] = col

    bbox = crop.getbbox()
    trimmed = crop.crop(bbox)
    tw, th = trimmed.size
    out_w = 680
    out_h = max(1, int(round(th * (out_w / tw))))
    resized = trimmed.resize((out_w, out_h), Image.Resampling.LANCZOS)
    out_path = os.path.join(SPRITES_DIR, 'skin_roof_warm_wood.png')
    resized.save(out_path, 'PNG', optimize=True)
    print(f'  Built skin_roof_warm_wood.png: src_trim={tw}x{th} -> {out_w}x{out_h}')


def build_clean_roof_sakura_cat():
    src = Image.open(os.path.join(SPRITES_DIR, 'skin_awning_sakura_cat.png')).convert('RGBA')
    w, h = src.size
    out = src.copy()
    spx = src.load()
    opx = out.load()

    cream_col = []
    pink_col = []
    for y in range(114, 206):
        sy = max(129, min(204, y))
        t = (sy - 118.0) / (204.0 - 118.0)
        cx_cream = int(round((148 * (1 - t) + 117 * t)))
        cream_col.append(spx[cx_cream - 8, sy][:3])
        cx_pink = int(round((456 * (1 - t) + 474 * t)))
        pink_col.append(spx[cx_pink, sy][:3])

    def arch_top_y(xx):
        u = (xx - 340.0) / 262.0
        return 113.5 + 14.0 * (u * u)

    for x in range(218, 462):
        ty = arch_top_y(x)
        for y in range(0, 206):
            if y < ty - 2.2:
                opx[x, y] = (0, 0, 0, 0)
                continue
            dist_top = y - ty
            if dist_top < 3.4:
                if dist_top < -1.0:
                    opx[x, y] = (0, 0, 0, 0)
                elif dist_top < 0.0:
                    a = int(round(255 * (dist_top + 1.0)))
                    opx[x, y] = (91, 50, 32, a)
                else:
                    t_rim = max(0.0, min(1.0, (dist_top - 2.0) / 1.4))
                    t_v = max(0.0, min(1.0, (y - 118.0) / (204.0 - 118.0)))
                    b_left = (116.0 * (1 - t_v) + 81.0 * t_v)
                    pitch = (64.0 * (1 - t_v) + 73.714 * t_v)
                    s_pos = (x - b_left) / pitch
                    k = int(math.floor(s_pos))
                    col = pink_col[0] if (k % 2 == 1) else cream_col[0]
                    r = int(round(91 * (1 - t_rim) + col[0] * t_rim))
                    g = int(round(50 * (1 - t_rim) + col[1] * t_rim))
                    b = int(round(32 * (1 - t_rim) + col[2] * t_rim))
                    opx[x, y] = (r, g, b, 255)
                continue

            yi = max(0, min(len(cream_col) - 1, int(round(y - 114))))
            t_v = max(0.0, min(1.0, (y - 118.0) / (204.0 - 118.0)))
            b_left = (116.0 * (1 - t_v) + 81.0 * t_v)
            pitch = (64.0 * (1 - t_v) + 73.714 * t_v)
            s_pos = (x - b_left) / pitch
            k = int(math.floor(s_pos))
            frac = s_pos - k
            c_cur = pink_col[yi] if (k % 2 == 1) else cream_col[yi]
            edge_px = frac * pitch
            if edge_px < 1.8:
                c_prev = pink_col[yi] if ((k - 1) % 2 == 1) else cream_col[yi]
                u_aa = edge_px / 1.8
                sr = int(round(c_prev[0] * (1 - u_aa) + c_cur[0] * u_aa))
                sg = int(round(c_prev[1] * (1 - u_aa) + c_cur[1] * u_aa))
                sb = int(round(c_prev[2] * (1 - u_aa) + c_cur[2] * u_aa))
            else:
                sr, sg, sb = c_cur

            blend = 1.0
            if x < 228:
                blend = min(blend, (x - 218) / 10.0)
            elif x > 452:
                blend = min(blend, (462 - x) / 10.0)
            if y >= 192:
                blend = min(blend, (205 - y) / 13.0)
            blend = max(0.0, min(1.0, blend))

            or_, og, ob, oa = opx[x, y]
            if oa < 250 and y < 185:
                blend = 1.0
            opx[x, y] = (
                int(round(or_ * (1 - blend) + sr * blend)),
                int(round(og * (1 - blend) + sg * blend)),
                int(round(ob * (1 - blend) + sb * blend)),
                255,
            )

    roof = out.crop((0, 72, w, 280))
    roof.save(os.path.join(SPRITES_DIR, 'skin_roof_sakura_cat.png'), 'PNG', optimize=True)
    print(f'  Built skin_roof_sakura_cat.png: {roof.size}')


def build_clean_roof_starlight_whale():
    src = Image.open(os.path.join(SPRITES_DIR, 'skin_awning_starlight_whale.png')).convert('RGBA')
    w, h = src.size
    out = src.copy()
    spx = src.load()
    opx = out.load()

    gold_col = []
    navy_col = []
    for y in range(177, 212):
        t = (y - 177.0) / (208.0 - 177.0)
        gx = int(round(153 * (1 - t) + 117 * t))
        nx = int(round(215 * (1 - t) + 191 * t))
        gold_col.append(spx[gx, y][:3])
        navy_col.append(spx[nx, y][:3])

    for x in range(236, 456):
        for y in range(0, 177):
            if y < 160:
                opx[x, y] = (0, 0, 0, 0)
            else:
                opx[x, y] = spx[180, y]

    for x in range(232, 464):
        for y in range(177, 210):
            yi = max(0, min(len(gold_col) - 1, y - 177))
            t_v = (y - 177.0) / (208.0 - 177.0)
            b_left = 118.0 * (1 - t_v) + 81.0 * t_v
            pitch = 63.7 * (1 - t_v) + 73.8 * t_v
            s_pos = (x - b_left) / pitch
            k = int(math.floor(s_pos))
            frac = s_pos - k
            c_cur = gold_col[yi] if (k % 2 == 0) else navy_col[yi]
            edge_px = frac * pitch
            if edge_px < 1.8:
                c_prev = gold_col[yi] if ((k - 1) % 2 == 0) else navy_col[yi]
                u_aa = edge_px / 1.8
                sr = int(round(c_prev[0] * (1 - u_aa) + c_cur[0] * u_aa))
                sg = int(round(c_prev[1] * (1 - u_aa) + c_cur[1] * u_aa))
                sb = int(round(c_prev[2] * (1 - u_aa) + c_cur[2] * u_aa))
            else:
                sr, sg, sb = c_cur

            blend = 1.0
            if x < 244:
                blend = min(blend, (x - 232) / 12.0)
            elif x > 452:
                blend = min(blend, (464 - x) / 12.0)
            if y >= 198:
                blend = min(blend, (209 - y) / 11.0)
            blend = max(0.0, min(1.0, blend))
            or_, og, ob, oa = opx[x, y]
            opx[x, y] = (
                int(round(or_ * (1 - blend) + sr * blend)),
                int(round(og * (1 - blend) + sg * blend)),
                int(round(ob * (1 - blend) + sb * blend)),
                255,
            )

    mcx, mcy, mr_out = 497.5, 128.5, 51.0
    icx, icy, ir_in = 514.0, 117.0, 36.5
    for x in range(440, 474):
        for y in range(74, 178):
            d_out = math.hypot(x - mcx, y - mcy)
            d_in = math.hypot(x - icx, y - icy)
            r, g, b, a = spx[x, y]
            is_blue_tail = a > 10 and (b > r - 6 or (b > 135 and r < 185))
            in_notch_zone = (106 <= y <= 160 and x <= 470)
            if is_blue_tail or in_notch_zone:
                if d_out <= mr_out and d_in >= ir_in:
                    if d_out >= mr_out - 3.0:
                        aa = max(0.0, min(1.0, (mr_out - d_out) / 1.2))
                        opx[x, y] = (102, 64, 33, int(round(255 * aa)))
                    else:
                        grad = max(0.0, min(1.0, (y - 82.0) / 92.0))
                        edge_hi = max(0.0, 1.0 - abs(d_out - (mr_out - 8.5)) / 7.5) * 0.45
                        gr = int(round((252 * (1 - grad) + 235 * grad) * (1 - edge_hi) + 255 * edge_hi))
                        gg = int(round((222 * (1 - grad) + 184 * grad) * (1 - edge_hi) + 248 * edge_hi))
                        gb = int(round((122 * (1 - grad) + 84 * grad) * (1 - edge_hi) + 206 * edge_hi))
                        opx[x, y] = (min(255, gr), min(255, gg), min(255, gb), 255)
                elif y < 160:
                    opx[x, y] = (0, 0, 0, 0)
                else:
                    opx[x, y] = spx[180, y]

    roof = out.crop((0, 72, w, 280))
    roof.save(os.path.join(SPRITES_DIR, 'skin_roof_starlight_whale.png'), 'PNG', optimize=True)
    print(f'  Built skin_roof_starlight_whale.png: {roof.size}')


def build_clean_roof_bamboo_panda():
    src = Image.open(os.path.join(SPRITES_DIR, 'skin_awning_bamboo_panda.png')).convert('RGBA')
    w, h = src.size
    out = src.copy()
    spx = src.load()
    opx = out.load()

    for x in range(262, 434):
        rel = (x - 270) % 68
        dx = 205 + int(round(rel * (64.0 / 68.0)))
        for y in range(0, 260):
            if x >= 417 and y <= 221:
                r, g, b, a = spx[x, y]
                is_panda_dark = a > 20 and max(r, g, b) < 92
                if not is_panda_dark and a > 20:
                    continue
            if 394 <= x < 417 and y < 142:
                r, g, b, a = spx[x, y]
                if a > 20 and g > r + 8:
                    continue
            sr, sg, sb, sa = spx[dx, y]
            if y >= 244:
                t = (y - 244) / 16.0
                or_, og, ob, oa = opx[x, y]
                opx[x, y] = (
                    int(round(sr * (1 - t) + or_ * t)),
                    int(round(sg * (1 - t) + og * t)),
                    int(round(sb * (1 - t) + ob * t)),
                    int(round(sa * (1 - t) + oa * t)),
                )
            else:
                opx[x, y] = (sr, sg, sb, sa)

    for x in range(410, 434):
        for y in range(220, 256):
            r, g, b, a = opx[x, y]
            if a > 20 and max(r, g, b) < 165:
                opx[x, y] = opx[x - 68, y]

    for x in range(262, 394):
        for y in range(120, 141):
            opx[x, y] = (0, 0, 0, 0)

    roof = out.crop((0, 56, w, 280))
    roof.save(os.path.join(SPRITES_DIR, 'skin_roof_bamboo_panda.png'), 'PNG', optimize=True)
    print(f'  Built skin_roof_bamboo_panda.png: {roof.size}')


def build_4in1_design_sheet():
    """Compose crisp 4-in-1 full skin showcase sheet (0: Warm Wood + 1..3 themed animal skins)."""
    panels = [
        ('0', 'skin_00_warm_wood.jpg'),
        ('1', 'skin_01_sakura_cat.jpg'),
        ('2', 'skin_02_starlight_whale.jpg'),
        ('3', 'skin_03_bamboo_panda.jpg'),
    ]
    pw, ph = 540, 724
    gap = 12
    top_pad = 62
    W = pw * 4 + gap * 3
    H = ph + top_pad
    sheet = Image.new('RGB', (W, H), (34, 38, 76))
    draw = ImageDraw.Draw(sheet)

    font_path = os.path.join(ROOT, 'minigame', 'assets', 'game_font.ttf')
    try:
        badge_font = ImageFont.truetype(font_path, 26)
    except Exception:
        badge_font = ImageFont.load_default()

    for idx, (label, fname) in enumerate(panels):
        im = Image.open(os.path.join(SCREENS_DIR, fname)).convert('RGB').resize((pw, ph), Image.Resampling.LANCZOS)
        x0 = idx * (pw + gap)
        sheet.paste(im, (x0, top_pad))
        if idx > 0:
            draw.rectangle((x0 - gap, 0, x0 - 1, H), fill=(26, 30, 62))
        # Wooden coin badge centered above each panel
        cx = x0 + pw // 2
        cy = top_pad // 2
        r = 22
        draw.ellipse((cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2), fill=(62, 29, 19))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(228, 166, 94), outline=(112, 58, 32), width=3)
        bbox = draw.textbbox((0, 0), label, font=badge_font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((cx - tw / 2, cy - th / 2 - bbox[1]), label, fill=(68, 32, 16), font=badge_font)

    out_path = os.path.join(SCREENS_DIR, 'skins_design_sheet_4in1.jpg')
    sheet.save(out_path, 'JPEG', quality=90, optimize=True, progressive=True)
    print(f'  Saved design/ui-screens/skins_design_sheet_4in1.jpg ({W}x{H})')


if __name__ == '__main__':
    print('Extracting all 24 dynamic mascot keyframes (3 skins x 4 poses x 2 frames)...')
    extract_all_mascots_24()
    print('Generating 4 clean awning roofs (default warm_wood + 3 themed roofs)...')
    build_clean_roof_warm_wood()
    build_clean_roof_sakura_cat()
    build_clean_roof_starlight_whale()
    build_clean_roof_bamboo_panda()
    print('Composing updated 4-in-1 skin design showcase sheet...')
    build_4in1_design_sheet()
    print('Done!')
