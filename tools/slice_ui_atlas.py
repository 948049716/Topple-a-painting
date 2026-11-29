#!/usr/bin/env python3
"""
UI Master Sprite Sheet Auto-Slicer for 《推倒一幅画》.

Supports two modes:
1. `--mode manifest` (default):
   Reads `design/ui-assets/ui_master_spritesheet.png` + `ui_master_atlas.json`,
   crops each sprite with tight alpha trimming, exports individual RGBA PNGs into
   `design/ui-assets/slices/<name>.png`, and writes `slices_manifest.json` +
   a visual contact sheet `slices_preview.png`.
2. `--mode auto-cut <input_image> <out_dir>`:
   For AI-generated flat-white-background sprite sheets (`gemini-3.1-flash-image`):
   performs edge flood-fill background removal (preserving interior white highlights/tiles!),
   connected-component bounding-box extraction, individual transparent PNG export, and
   renders `debug_boxes.png` for instant QA.
"""

import argparse
import collections
import json
import os
from pathlib import Path
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SHEET = ROOT / "design" / "ui-assets" / "ui_master_spritesheet.png"
DEFAULT_ATLAS = ROOT / "design" / "ui-assets" / "ui_master_atlas.json"
DEFAULT_OUT = ROOT / "design" / "ui-assets" / "slices"


def slice_by_manifest(sheet_path: Path, atlas_path: Path, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(sheet_path).convert("RGBA")
    atlas = json.loads(atlas_path.read_text(encoding="utf-8"))
    frames = atlas["frames"]

    manifest = {
        "sourceSheet": str(sheet_path.relative_to(ROOT)),
        "count": 0,
        "sprites": {},
    }

    exported = []
    for name, rect in frames.items():
        x, y, w, h = rect["x"], rect["y"], rect["w"], rect["h"]
        crop = sheet.crop((x, y, x + w, y + h))
        bbox = crop.getbbox()
        if bbox:
            # Keep 2px safety padding around tight alpha bounds for crisp bilinear filtering
            pad = 2
            l = max(0, bbox[0] - pad)
            t = max(0, bbox[1] - pad)
            r = min(crop.width, bbox[2] + pad)
            b = min(crop.height, bbox[3] + pad)
            crop = crop.crop((l, t, r, b))

        target = out_dir / f"{name}.png"
        crop.save(target, format="PNG", optimize=True)
        entry = {
            "file": f"{name}.png",
            "width": crop.width,
            "height": crop.height,
            "category": rect.get("category", "misc"),
            "sourceRect": [x, y, w, h],
        }
        if "nineSlice" in rect:
            entry["nineSlice"] = rect["nineSlice"]
        manifest["sprites"][name] = entry
        exported.append((name, crop))

    manifest["count"] = len(exported)
    (out_dir / "slices_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # Render a clean checkerboard contact-sheet preview so all sliced sprites can be visually QA'd at a glance
    cols = 8
    cell_w, cell_h = 170, 140
    rows = (len(exported) + cols - 1) // cols
    preview = Image.new("RGBA", (cols * cell_w + 24, rows * cell_h + 24), (36, 41, 74, 255))
    draw = ImageDraw.Draw(preview)

    for idx, (name, sp) in enumerate(exported):
        col = idx % cols
        row = idx // cols
        cx = 12 + col * cell_w
        cy = 12 + row * cell_h
        # Subtle tile card background
        draw.rounded_rectangle([cx + 4, cy + 4, cx + cell_w - 4, cy + cell_h - 4], radius=10, fill=(48, 54, 92, 255), outline=(74, 82, 130, 255))
        # Fit sprite into top area
        max_w, max_h = cell_w - 22, cell_h - 36
        scale = min(1.0, max_w / max(1, sp.width), max_h / max(1, sp.height))
        nw, nh = max(1, int(sp.width * scale)), max(1, int(sp.height * scale))
        resized = sp.resize((nw, nh), Image.Resampling.LANCZOS)
        ox = cx + (cell_w - nw) // 2
        oy = cy + 10 + (max_h - nh) // 2
        preview.alpha_composite(resized, (ox, oy))
        label = name if len(name) <= 19 else name[:18] + "…"
        draw.text((cx + 10, cy + cell_h - 22), label, fill=(235, 238, 255, 255))

    preview.save(out_dir / "_slices_contact_sheet.png", format="PNG", optimize=True)
    print(f"SLICED {len(exported)} transparent RGBA PNG sprites into {out_dir.relative_to(ROOT)}/")


def flood_fill_white_bg_to_alpha(im: Image.Image, threshold: int = 240) -> Image.Image:
    """Remove only exterior near-white background via BFS from image borders, keeping interior whites safe."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = collections.deque()

    def is_bg(r: int, g: int, b: int, a: int) -> bool:
        return a < 16 or (r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) <= 18)

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b, a):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b, a):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = px[nx, ny]
                    if is_bg(r, g, b, a):
                        visited[idx] = 1
                        q.append((nx, ny))
    return rgba


def auto_cut_spritesheet(input_path: Path, out_dir: Path, min_size: int = 22) -> None:
    """Automatic white-bg matting + connected-component slicing for AI-generated packed sprite sheets."""
    out_dir.mkdir(parents=True, exist_ok=True)
    raw = Image.open(input_path)
    rgba = flood_fill_white_bg_to_alpha(raw)
    w, h = rgba.size
    alpha = rgba.getchannel("A").load()

    visited = bytearray(w * h)
    boxes = []
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if visited[idx] or alpha[x, y] < 20:
                continue
            q = collections.deque([(x, y)])
            visited[idx] = 1
            minx = maxx = x
            miny = maxy = y
            count = 0
            while q:
                cx, cy = q.popleft()
                count += 1
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not visited[nidx] and alpha[nx, ny] >= 20:
                            visited[nidx] = 1
                            q.append((nx, ny))
            bw, bh = maxx - minx + 1, maxy - miny + 1
            if bw >= min_size and bh >= min_size and count >= min_size * 4:
                boxes.append((minx, miny, maxx + 1, maxy + 1))

    # Sort row-major (bucketed by vertical center)
    boxes.sort(key=lambda b: ((b[1] + b[3]) // 120, b[0]))

    debug = rgba.copy()
    draw = ImageDraw.Draw(debug)
    manifest = {"source": str(input_path), "count": len(boxes), "sprites": []}

    for idx, (l, t, r, b) in enumerate(boxes, start=1):
        pad = 2
        cl, ct, cr, cb = max(0, l - pad), max(0, t - pad), min(w, r + pad), min(h, b + pad)
        crop = rgba.crop((cl, ct, cr, cb))
        fname = f"sprite_{idx:02d}.png"
        crop.save(out_dir / fname, format="PNG", optimize=True)
        manifest["sprites"].append({"file": fname, "rect": [cl, ct, cr - cl, cb - ct]})
        draw.rectangle([cl, ct, cr, cb], outline=(255, 60, 60, 255), width=2)
        draw.text((cl + 4, ct + 2), f"{idx:02d}", fill=(255, 40, 40, 255))

    debug.save(out_dir / "_debug_boxes.png", format="PNG")
    (out_dir / "auto_cut_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"AUTO-CUT {len(boxes)} transparent sprites from {input_path.name} -> {out_dir}/")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["manifest", "auto-cut"], default="manifest")
    ap.add_argument("--sheet", type=Path, default=DEFAULT_SHEET)
    ap.add_argument("--atlas", type=Path, default=DEFAULT_ATLAS)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()

    if args.mode == "manifest":
        slice_by_manifest(args.sheet, args.atlas, args.out)
    else:
        auto_cut_spritesheet(args.sheet, args.out)


if __name__ == "__main__":
    main()
