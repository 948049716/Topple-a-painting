#!/usr/bin/env node
/**
 * Pack & verify all Scheme B (4x4 sub-pixel per domino) level sprites into a single compact atlas:
 *   design/level-art/sprites/lvXXX.png  -->  minigame/assets/level_art_4x4.png
 *                                        +   minigame/assets/level_art_4x4.json
 *
 * Hard integrity guards enforced at build time:
 *   1. Every sprite filename `lvXXX.png` MUST correspond to an existing level in `minigame/levels/*.json`.
 *   2. Sprite dimensions MUST exactly equal `(level.W * 4) x (level.H * 4)`.
 *   3. Zero opaque pixels (`alpha > 128`) may exist outside active domino cells in `level.art`.
 *   4. Every active domino cell in `level.art` MUST contain `>= MIN_CELL_COVERAGE` (4 of 16) opaque pixels.
 *   5. Packs with 1px transparent padding between frames (prevents GPU texture bleed), then invokes
 *      `tools/compress-assets.mjs` so the output PNG is losslessly optimized and registered in
 *      `design/asset_compression_manifest.json`.
 *
 * Usage:
 *   npm run build:level-art
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPRITES_DIR = path.join(ROOT, 'design', 'level-art', 'sprites');
const OUT_PNG = path.join(ROOT, 'minigame', 'assets', 'level_art_4x4.png');
const OUT_JSON = path.join(ROOT, 'minigame', 'assets', 'level_art_4x4.json');
const SUB_SCALE = 4;
const PAD = 1;
const MIN_CELL_COVERAGE = 4;

/** @returns {string} */
function requirePythonWithPil() {
  for (const bin of ['python3', 'python']) {
    const r = spawnSync(bin, ['-c', 'import PIL'], { stdio: 'ignore' });
    if (r.status === 0) return bin;
  }
  throw new Error('Python 3 with Pillow (PIL) is required to pack level_art_4x4.png');
}

// 1. Load all game levels indexed by levelId
/** @type {Map<number, any>} */
const levelMap = new Map();
for (const rel of LEVEL_PACK_FILES) {
  const full = path.join(ROOT, 'minigame', rel);
  const pack = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const lv of pack) {
    levelMap.set(lv.levelId, lv);
  }
}

if (!fs.existsSync(SPRITES_DIR)) {
  throw new Error(`Missing sprites directory: ${path.relative(ROOT, SPRITES_DIR)}`);
}

// 2. Discover `lvXXX.png` sprites sorted numerically
const entries = fs
  .readdirSync(SPRITES_DIR)
  .filter(f => /^lv\d+\.png$/i.test(f))
  .map(f => ({
    file: f,
    fullPath: path.join(SPRITES_DIR, f),
    levelId: Number.parseInt(f.slice(2, -4), 10)
  }))
  .sort((a, b) => a.levelId - b.levelId);

if (entries.length === 0) {
  throw new Error(`No lvXXX.png sprites found in ${path.relative(ROOT, SPRITES_DIR)}`);
}

// Build validation payload for Python Pillow audit & shelf packing
const job = {
  subScale: SUB_SCALE,
  pad: PAD,
  minCellCoverage: MIN_CELL_COVERAGE,
  outPng: OUT_PNG,
  entries: entries.map(e => {
    const lv = levelMap.get(e.levelId);
    if (!lv) {
      throw new Error(`Sprite ${e.file} references unknown levelId ${e.levelId}`);
    }
    return {
      levelId: e.levelId,
      name: lv.name,
      file: e.fullPath,
      gridW: lv.art[0].length,
      gridH: lv.art.length,
      art: lv.art
    };
  })
};

const pyScript = `
import json, math, sys
from PIL import Image

job = json.loads(sys.stdin.read())
sub = job["subScale"]
pad = job["pad"]
min_cov = job["minCellCoverage"]
entries = job["entries"]

loaded = []
for e in entries:
    lid = e["levelId"]
    gw, gh = e["gridW"], e["gridH"]
    exp_w, exp_h = gw * sub, gh * sub
    im = Image.open(e["file"]).convert("RGBA")
    if im.size != (exp_w, exp_h):
        raise SystemExit(f"Lv.{lid} sprite size {im.size} != expected ({exp_w}, {exp_h}) for {gw}x{gh} grid")
    px = im.load()
    art = e["art"]
    min_found = sub * sub
    for gy in range(gh):
        for gx in range(gw):
            has = art[gy][gx] != "."
            cnt = 0
            for dy in range(sub):
                for dx in range(sub):
                    if px[gx * sub + dx, gy * sub + dy][3] > 128:
                        cnt += 1
            if not has and cnt > 0:
                raise SystemExit(f"Lv.{lid} sprite has {cnt} opaque px inside empty domino cell ({gx},{gy})")
            if has and cnt < min_cov:
                raise SystemExit(f"Lv.{lid} sprite active domino cell ({gx},{gy}) has only {cnt}/{sub*sub} opaque px (min {min_cov})")
            if has and cnt < min_found:
                min_found = cnt
    loaded.append((e, im, min_found))

# Tight 2D shelf packing sorted by height desc for compact atlas
sorted_items = sorted(loaded, key=lambda x: (-x[1].height, x[0]["levelId"]))
total_area = sum((im.width + pad * 2) * (im.height + pad * 2) for _, im, _ in sorted_items)
target_w = max(
    max(im.width + pad * 2 for _, im, _ in sorted_items),
    min(512, int(math.ceil(math.sqrt(total_area) * 1.12)))
)

x, y, row_h = pad, pad, 0
placements = []
used_w = 0
for e, im, min_found in sorted_items:
    w, h = im.size
    if x + w + pad > target_w and x > pad:
        x = pad
        y += row_h + pad
        row_h = 0
    placements.append((e, im, x, y, min_found))
    x += w + pad
    if x > used_w:
        used_w = x
    if h > row_h:
        row_h = h

atlas_w = used_w
atlas_h = y + row_h + pad
atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
frames = {}
for e, im, fx, fy, min_found in sorted(placements, key=lambda t: t[0]["levelId"]):
    atlas.paste(im, (fx, fy))
    frames[str(e["levelId"])] = {
        "x": fx,
        "y": fy,
        "w": im.width,
        "h": im.height,
        "gridW": e["gridW"],
        "gridH": e["gridH"],
        "scale": sub
    }

# Save bit-exact lossless PNG: use indexed palette automatically when <= 256 unique RGBA colors
uniq = atlas.getcolors(maxcolors=256)
if uniq is not None:
    atlas.quantize(colors=len(uniq), method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(
        job["outPng"], optimize=True
    )
else:
    atlas.save(job["outPng"], optimize=True)
print(json.dumps({
    "width": atlas_w,
    "height": atlas_h,
    "count": len(frames),
    "levels": frames
}))
`;

const pythonBin = requirePythonWithPil();
const rawOut = execFileSync(pythonBin, ['-c', pyScript], {
  input: JSON.stringify(job),
  encoding: 'utf8'
}).trim();
const packed = JSON.parse(rawOut);

const manifest = {
  schemaVersion: 1,
  subScale: SUB_SCALE,
  meta: {
    width: packed.width,
    height: packed.height,
    count: packed.count
  },
  levels: packed.levels
};
fs.writeFileSync(OUT_JSON, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

// Run mandatory lossless/distortion-guarded compression & manifest SHA-256 registration
execFileSync(process.execPath, [path.join(ROOT, 'tools', 'compress-assets.mjs')], {
  cwd: ROOT,
  stdio: 'inherit'
});

const pngBytes = fs.statSync(OUT_PNG).size;
const jsonBytes = fs.statSync(OUT_JSON).size;
const avgPerLevel = (pngBytes / packed.count).toFixed(0);
console.log(
  `\nPASS build-level-art-atlas: ${packed.count} Scheme B levels (${packed.width}x${packed.height}) -> ` +
  `${(pngBytes / 1024).toFixed(2)} KB PNG (~${avgPerLevel} B/level) + ${(jsonBytes / 1024).toFixed(2)} KB JSON`
);
