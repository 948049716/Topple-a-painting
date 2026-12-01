#!/usr/bin/env python3
"""
Standardized Scheme B (4x4 sub-pixel per domino) batch 4x4 sprite-sheet extractor.

Pipeline (docs/specs/level-art-scheme-b-pipeline.md):
  1. Load a 4x4 (16-in-1) AI-generated cozy pixel-art batch sheet + JSON spec.
  2. Crop each cell safely (trimming cell dividers via `insetRatio`).
  3. Flood-fill uniform exterior background to alpha=0 and keep main connected subject.
  4. Crisp center-median sample into exact `(gridW * 4) x (gridH * 4)` canvas (NO bilinear blur).
  5. Quantize to clean palette (`<= maxColors`, `dither=NONE`).
  6. Enforce strict Scheme B domino-cell alignment (`>= minCellCoverage` opaque px per active domino,
     clipping 1-3px corner spillover cleanly to empty) and check single-connectivity + zero islands.
  7. Write crisp indexed PNGs to `design/level-art/sprites/lvXXX.png`, extracted masks JSON, and
     a visual QA sheet (`before crop | 4x4 pixel art | 4x4 + domino grid`).

Usage:
  python3 tools/extract-level-art-sheet.py design/level-art/sheets/<sheet>.spec.json
"""
import json
import math
import os
import sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SPRITES_DIR = os.path.join(ROOT, "design", "level-art", "sprites")
QA_DIR = os.path.join(ROOT, "design", "level-art", "qa")


def cdist(a, b):
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def rgb_to_palette_code(r, g, b):
    """Map an average cell RGB to the nearest basic ART_PALETTE letter for fallback `art` masks."""
    refs = {
        "R": (239, 90, 95),
        "O": (245, 157, 69),
        "Y": (255, 210, 63),
        "G": (91, 191, 110),
        "S": (78, 163, 245),
        "P": (255, 143, 176),
        "C": (246, 223, 179),
        "B": (154, 100, 64),
        "K": (61, 53, 48),
        "W": (255, 255, 255),
        "V": (155, 107, 232),
        "N": (140, 150, 168),
    }
    return min(refs.keys(), key=lambda k: cdist((r, g, b), refs[k]))


def extract_cell_rgba(cell_rgb, bg_tol=26, keep_components=1, interior_bg_tol=16):
    w, h = cell_rgb.size
    if max(w, h) > 256:
        scale = 256 / max(w, h)
        cell_rgb = cell_rgb.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.BOX)
        w, h = cell_rgb.size
    px = cell_rgb.load()

    # Estimate background RGB from all four corners and border midpoints
    border_pts = [
        px[1, 1], px[w - 2, 1], px[1, h - 2], px[w - 2, h - 2],
        px[w // 2, 1], px[w // 2, h - 2], px[1, h // 2], px[w - 2, h // 2],
    ]
    bg = tuple(sorted(p[c] for p in border_pts)[len(border_pts) // 2] for c in range(3))

    # Flood-fill background starting from all perimeter pixels matching background
    bg_mask = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cdist(px[x, y], bg) < bg_tol * 1.25 and not bg_mask[y][x]:
                bg_mask[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if cdist(px[x, y], bg) < bg_tol * 1.25 and not bg_mask[y][x]:
                bg_mask[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not bg_mask[ny][nx] and cdist(px[nx, ny], bg) < bg_tol:
                bg_mask[ny][nx] = True
                q.append((nx, ny))

    # Optionally punch out enclosed interior background holes (e.g. donut hole, balloon rope gaps)
    if interior_bg_tol > 0:
        for y in range(h):
            for x in range(w):
                if not bg_mask[y][x] and cdist(px[x, y], bg) < interior_bg_tol:
                    bg_mask[y][x] = True

    # Connected components of foreground pixels
    vis = [[False] * w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if not bg_mask[y][x] and not vis[y][x]:
                comp = []
                qq = deque([(x, y)])
                vis[y][x] = True
                while qq:
                    cx, cy = qq.popleft()
                    comp.append((cx, cy))
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not bg_mask[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            qq.append((nx, ny))
                comps.append(comp)

    if not comps:
        raise ValueError("Empty foreground after background removal; reduce bgTolerance.")
    comps.sort(key=len, reverse=True)
    kept = comps[: max(1, keep_components)]

    fg_mask = [[False] * w for _ in range(h)]
    x0, y0, x1, y1 = w, h, 0, 0
    for comp in kept:
        for x, y in comp:
            fg_mask[y][x] = True
            if x < x0: x0 = x
            if x > x1: x1 = x
            if y < y0: y0 = y
            if y > y1: y1 = y

    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    rgba = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    op = rgba.load()
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if fg_mask[y][x]:
                r, g, b = px[x, y]
                op[x - x0, y - y0] = (r, g, b, 255)
    return rgba


def pixelate_to_grid(subject_rgba, grid_w, grid_h, sub_scale=4, max_colors=40, min_cell_cov=4, pad_px=1):
    tw, th = grid_w * sub_scale, grid_h * sub_scale
    sw, sh = subject_rgba.size

    # Aspect-preserving fit inside `(tw - 2*pad_px) x (th - 2*pad_px)`
    avail_w = max(4, tw - pad_px * 2)
    avail_h = max(4, th - pad_px * 2)
    sc = min(avail_w / sw, avail_h / sh)
    fw = max(4, int(round(sw * sc)))
    fh = max(4, int(round(sh * sc)))
    ox = (tw - fw) // 2
    oy = (th - fh) // 2

    sp = subject_rgba.load()
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    op = out.load()

    for ty in range(fh):
        ry0 = int((ty + 0.22) * sh / fh)
        ry1 = max(ry0 + 1, int((ty + 0.78) * sh / fh))
        for tx in range(fw):
            rx0 = int((tx + 0.22) * sw / fw)
            rx1 = max(rx0 + 1, int((tx + 0.78) * sw / fw))
            tot = 0
            opaque = []
            for y in range(ry0, min(sh, ry1)):
                for x in range(rx0, min(sw, rx1)):
                    tot += 1
                    r, g, b, a = sp[x, y]
                    if a > 128:
                        opaque.append((r, g, b))
            if not tot or len(opaque) / tot < 0.45:
                continue
            mr = sorted(c[0] for c in opaque)[len(opaque) // 2]
            mg = sorted(c[1] for c in opaque)[len(opaque) // 2]
            mb = sorted(c[2] for c in opaque)[len(opaque) // 2]
            best_c = min(opaque, key=lambda c: (c[0] - mr) ** 2 + (c[1] - mg) ** 2 + (c[2] - mb) ** 2)
            op[ox + tx, oy + ty] = (best_c[0], best_c[1], best_c[2], 255)

    # Strict Scheme B domino-cell coverage alignment
    art_rows = []
    cov_min = 16
    active_count = 0
    for gy in range(grid_h):
        row_chars = []
        for gx in range(grid_w):
            pixels = []
            for dy in range(sub_scale):
                for dx in range(sub_scale):
                    r, g, b, a = op[gx * sub_scale + dx, gy * sub_scale + dy]
                    if a > 128:
                        pixels.append((r, g, b))
            if len(pixels) >= min_cell_cov:
                ar = sum(p[0] for p in pixels) // len(pixels)
                ag = sum(p[1] for p in pixels) // len(pixels)
                ab = sum(p[2] for p in pixels) // len(pixels)
                row_chars.append(rgb_to_palette_code(ar, ag, ab))
                active_count += 1
                if len(pixels) < cov_min:
                    cov_min = len(pixels)
            else:
                row_chars.append(".")
                for dy in range(sub_scale):
                    for dx in range(sub_scale):
                        op[gx * sub_scale + dx, gy * sub_scale + dy] = (0, 0, 0, 0)
        art_rows.append("".join(row_chars))

    # Quantize to crisp palette with zero dithering
    qim = out.quantize(colors=max_colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)

    # Connectivity & island check
    active_cells = [(x, y) for y in range(grid_h) for x in range(grid_w) if art_rows[y][x] != "."]
    connected = False
    islands = 0
    if active_cells:
        seen = set()
        comps = []
        for cell in active_cells:
            if cell in seen:
                continue
            comp = []
            dq = deque([cell])
            seen.add(cell)
            while dq:
                cx, cy = dq.popleft()
                comp.append((cx, cy))
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < grid_w and 0 <= ny < grid_h and art_rows[ny][nx] != "." and (nx, ny) not in seen:
                        seen.add((nx, ny))
                        dq.append((nx, ny))
            comps.append(comp)
        connected = len(comps) == 1
        islands = sum(1 for c in comps if len(c) == 1)

    return qim, art_rows, {
        "activeDominoes": active_count,
        "fillRatio": round(active_count / (grid_w * grid_h), 3),
        "minCellCoverage": cov_min if active_count else 0,
        "connected": connected,
        "oneCellIslands": islands,
    }


def main():
    if len(sys.argv) < 2:
        print("Usage: python3 tools/extract-level-art-sheet.py <sheet_spec.json>")
        sys.exit(1)

    spec_path = os.path.abspath(sys.argv[1])
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    sheet_rel = spec["sheetImage"]
    sheet_path = sheet_rel if os.path.isabs(sheet_rel) else os.path.join(ROOT, sheet_rel)
    sheet_im = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet_im.size
    cols = int(spec.get("gridCols", 4))
    rows = int(spec.get("gridRows", 4))
    sub_scale = int(spec.get("subScale", 4))
    def_colors = int(spec.get("defaultMaxColors", 40))
    def_tol = float(spec.get("defaultBgTolerance", 26))
    def_cov = int(spec.get("defaultMinCellCoverage", 4))
    cw, ch = sw / cols, sh / rows

    os.makedirs(SPRITES_DIR, exist_ok=True)
    os.makedirs(QA_DIR, exist_ok=True)

    items = spec.get("items", [])
    masks_out = {}
    qa_tiles = []

    for item in items:
        lid = int(item["levelId"])
        r = int(item["row"])
        c = int(item["col"])
        gw = int(item["gridW"])
        gh = int(item["gridH"])
        inset = float(item.get("insetRatio", 0.04))
        bg_tol = float(item.get("bgTolerance", def_tol))
        int_tol = float(item.get("interiorBgTolerance", spec.get("defaultInteriorBgTolerance", 16)))
        keep_c = int(item.get("keepComponents", 1))
        max_col = int(item.get("maxColors", def_colors))
        min_cov = int(item.get("minCellCoverage", def_cov))
        pad_px = int(item.get("padPx", 1))

        x0 = int(round((c + inset) * cw))
        y0 = int(round((r + inset) * ch))
        x1 = int(round((c + 1 - inset) * cw))
        y1 = int(round((r + 1 - inset) * ch))
        cell_crop = sheet_im.crop((x0, y0, x1, y1))

        subj = extract_cell_rgba(cell_crop, bg_tol=bg_tol, keep_components=keep_c, interior_bg_tol=int_tol)
        qim, art_rows, stats = pixelate_to_grid(
            subj, gw, gh, sub_scale=sub_scale, max_colors=max_col, min_cell_cov=min_cov, pad_px=pad_px
        )

        out_png = os.path.join(SPRITES_DIR, f"lv{lid:03d}.png")
        qim.save(out_png, optimize=True)
        byte_sz = os.path.getsize(out_png)
        masks_out[str(lid)] = {
            "levelId": lid,
            "name": item.get("name", f"Lv.{lid}"),
            "gridW": gw,
            "gridH": gh,
            "bytes": byte_sz,
            "art": art_rows,
            **stats,
        }
        qa_tiles.append((lid, item.get("name", ""), cell_crop, qim.convert("RGBA"), gw, gh))
        warn = ""
        if not stats["connected"]:
            warn += " [WARN: DISCONNECTED]"
        if stats["oneCellIslands"] > 0:
            warn += f" [WARN: {stats['oneCellIslands']} ISLANDS]"
        print(
            f"  Lv.{lid:03d} ({gw}x{gh} -> {gw*sub_scale}x{gh*sub_scale}): "
            f"n={stats['activeDominoes']} ({stats['fillRatio']*100:.0f}%), "
            f"minCov={stats['minCellCoverage']}/16, {byte_sz} B{warn}"
        )

    # Save extracted masks summary + QA contact sheet
    base_name = os.path.splitext(os.path.basename(spec_path))[0].replace(".spec", "")
    masks_path = os.path.join(QA_DIR, f"{base_name}_masks.json")
    with open(masks_path, "w", encoding="utf-8") as f:
        json.dump(masks_out, f, ensure_ascii=False, indent=2)

    if qa_tiles:
        tile_h = 180
        qa_im = Image.new("RGB", (600, tile_h * len(qa_tiles)), (220, 230, 204))
        draw = ImageDraw.Draw(qa_im)
        for idx, (lid, name, crop_im, pix_im, gw, gh) in enumerate(qa_tiles):
            y_base = idx * tile_h
            # Left: original crop
            c_thumb = crop_im.copy()
            c_thumb.thumbnail((156, 156))
            qa_im.paste(c_thumb, (16, y_base + (tile_h - c_thumb.height) // 2))
            # Center: crisp 4x4 pixel art
            sc = max(1, min(156 // pix_im.width, 156 // pix_im.height))
            p_vis = pix_im.resize((pix_im.width * sc, pix_im.height * sc), Image.NEAREST)
            px_x = 200 + (160 - p_vis.width) // 2
            px_y = y_base + (tile_h - p_vis.height) // 2
            qa_im.paste(p_vis, (px_x, px_y), p_vis)
            # Right: crisp 4x4 + domino grid overlay
            gx_x = 396 + (160 - p_vis.width) // 2
            qa_im.paste(p_vis, (gx_x, px_y), p_vis)
            cell_px = sc * sub_scale
            for x_i in range(gw + 1):
                draw.line([(gx_x + x_i * cell_px, px_y), (gx_x + x_i * cell_px, px_y + p_vis.height)], fill=(120, 145, 110), width=1)
            for y_i in range(gh + 1):
                draw.line([(gx_x, px_y + y_i * cell_px), (gx_x + p_vis.width, px_y + y_i * cell_px)], fill=(120, 145, 110), width=1)
            draw.line([(0, y_base + tile_h - 1), (600, y_base + tile_h - 1)], fill=(170, 185, 158), width=1)
        qa_rel = spec.get("qaOut", os.path.join("design", "level-art", "qa", f"{base_name}_qa.png"))
        qa_path = qa_rel if os.path.isabs(qa_rel) else os.path.join(ROOT, qa_rel)
        os.makedirs(os.path.dirname(qa_path), exist_ok=True)
        qa_im.save(qa_path)
        print(f"Saved QA sheet: {os.path.relpath(qa_path, ROOT)}")

    print(f"Extracted {len(items)} sprites -> {os.path.relpath(SPRITES_DIR, ROOT)}")


if __name__ == "__main__":
    main()
