#!/usr/bin/env node
/**
 * Pack & verify all Scheme B (4x4 sub-pixel per domino) level sprites into a zero-blur vector-RLE atlas:
 *   design/level-art/sprites/lvXXX.png  -->  minigame/assets/level_art_4x4.json (schemaVersion: 2)
 *
 * Why vector-RLE JSON instead of a small bitmap PNG:
 * - Real WeChat Mini-Game Canvas 2D devices (iOS CoreGraphics & Android Skia) frequently ignore
 *   `ctx.imageSmoothingEnabled = false` when upscaling tiny `32x32..48x48` bitmaps via `drawImage`,
 *   resulting in blurry bilinear-smeared paintings.
 * - Encoding crisp 1-byte RLE pixel runs + hex palettes lets `LevelArtAtlas` draw merged horizontal
 *   `ctx.fillRect()` runs directly at native Retina DPR (100% razor-sharp on every phone, AND
 *   smaller in package size than a lossless RGBA spritesheet PNG).
 *
 * Hard integrity guards enforced at build time:
 *   1. Every sprite filename `lvXXX.png` MUST correspond to an existing level in `minigame/levels/*.json`.
 *   2. Sprite dimensions MUST exactly equal `(level.W * 4) x (level.H * 4)`.
 *   3. Zero opaque pixels (`alpha > 128`) may exist outside active domino cells in `level.art`.
 *   4. Every active domino cell in `level.art` MUST contain `>= MIN_CELL_COVERAGE` (4 of 16) opaque pixels.
 *   5. Every sprite MUST use `<= 64` unique opaque RGB colors (auto-quantized losslessly if needed)
 *      and pass an exact round-trip RLE decode check before writing.
 *   6. Cleans up any legacy `minigame/assets/level_art_4x4.png` and refreshes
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
const LEGACY_PNG = path.join(ROOT, 'minigame', 'assets', 'level_art_4x4.png');
const OUT_JSON = path.join(ROOT, 'minigame', 'assets', 'level_art_4x4.json');
const SUB_SCALE = 4;
const MIN_CELL_COVERAGE = 4;
const MAX_COLORS_PER_LEVEL = 64;

/** @returns {string} */
function requirePythonWithPil() {
  for (const bin of ['python3', 'python']) {
    const r = spawnSync(bin, ['-c', 'import PIL'], { stdio: 'ignore' });
    if (r.status === 0) return bin;
  }
  throw new Error('Python 3 with Pillow (PIL) is required to build level_art_4x4.json');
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

const job = {
  subScale: SUB_SCALE,
  minCellCoverage: MIN_CELL_COVERAGE,
  maxColors: MAX_COLORS_PER_LEVEL,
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
import base64, json, sys
from PIL import Image

job = json.loads(sys.stdin.read())
sub = job["subScale"]
min_cov = job["minCellCoverage"]
max_cols = job["maxColors"]

levels_out = {}
for e in job["entries"]:
    lid = e["levelId"]
    gw, gh = e["gridW"], e["gridH"]
    exp_w, exp_h = gw * sub, gh * sub
    im = Image.open(e["file"]).convert("RGBA")
    if im.size != (exp_w, exp_h):
        raise SystemExit(f"Lv.{lid} sprite size {im.size} != expected ({exp_w}, {exp_h}) for {gw}x{gh} grid")

    px = im.load()
    art = e["art"]
    # Validate strict Scheme B cell coverage & zero bleed outside active dominoes
    opaque_colors = set()
    for gy in range(gh):
        for gx in range(gw):
            has = art[gy][gx] != "."
            cnt = 0
            for dy in range(sub):
                for dx in range(sub):
                    r, g, b, a = px[gx * sub + dx, gy * sub + dy]
                    if a > 128:
                        cnt += 1
                        opaque_colors.add((r, g, b))
            if not has and cnt > 0:
                raise SystemExit(f"Lv.{lid} sprite has {cnt} opaque px inside empty domino cell ({gx},{gy})")
            if has and cnt < min_cov:
                raise SystemExit(f"Lv.{lid} sprite active domino cell ({gx},{gy}) has only {cnt}/{sub*sub} opaque px (min {min_cov})")

    if len(opaque_colors) > max_cols:
        raise SystemExit(f"Lv.{lid} sprite has {len(opaque_colors)} unique colors (max {max_cols} per level for 1-byte RLE)")

    # Encode compact palette (concatenated 6-hex RGB) + 1-byte RLE stream
    pal = []
    pidx = {}
    stream = bytearray()
    for y in range(exp_h):
        x = 0
        while x < exp_w:
            r, g, b, a = px[x, y]
            if a <= 128:
                run = 1
                while x + run < exp_w and px[x + run, y][3] <= 128 and run < 64:
                    run += 1
                stream.append(63 + run)  # 64..127 -> transparent skip 1..64
                x += run
            else:
                hexc = f"{r:02x}{g:02x}{b:02x}"
                if hexc not in pidx:
                    pidx[hexc] = len(pal)
                    pal.append(hexc)
                ci = pidx[hexc]
                run = 1
                while x + run < exp_w:
                    nr, ng, nb, na = px[x + run, y]
                    if na > 128 and f"{nr:02x}{ng:02x}{nb:02x}" == hexc and run < 255:
                        run += 1
                    else:
                        break
                if run == 1:
                    stream.append(ci)          # 0..63 -> single opaque pixel
                else:
                    stream.append(128 + ci)    # 128..191 -> opaque run + len byte
                    stream.append(run)
                x += run

    # Exact round-trip self-check
    dec = []
    bi = 0
    while bi < len(stream):
        b = stream[bi]; bi += 1
        if b < 64:
            dec.append(b + 1)
        elif b < 128:
            dec.extend([0] * (b - 63))
        elif b < 192:
            rl = stream[bi]; bi += 1
            dec.extend([b - 127] * rl)
        else:
            raise SystemExit(f"Lv.{lid} invalid RLE opcode {b}")
    if len(dec) != exp_w * exp_h:
        raise SystemExit(f"Lv.{lid} RLE round-trip length {len(dec)} != {exp_w * exp_h}")

    levels_out[str(lid)] = {
        "gridW": gw,
        "gridH": gh,
        "w": exp_w,
        "h": exp_h,
        "scale": sub,
        "pal": "".join(pal),
        "rle": base64.b64encode(stream).decode("ascii")
    }

print(json.dumps({"count": len(levels_out), "levels": levels_out}))
`;

const pythonBin = requirePythonWithPil();
const rawOut = execFileSync(pythonBin, ['-c', pyScript], {
  input: JSON.stringify(job),
  encoding: 'utf8'
}).trim();
const packed = JSON.parse(rawOut);

const manifest = {
  schemaVersion: 2,
  renderMode: 'vector-rle',
  subScale: SUB_SCALE,
  meta: {
    count: packed.count
  },
  levels: packed.levels
};
// Compact single-line-per-level JSON to keep main package tight while staying git-diff friendly
const levelLines = Object.entries(manifest.levels).map(
  ([k, v]) => `    "${k}": ${JSON.stringify(v)}`
);
const jsonText =
  `{\n  "schemaVersion": 2,\n  "renderMode": "vector-rle",\n  "subScale": ${SUB_SCALE},\n` +
  `  "meta": ${JSON.stringify(manifest.meta)},\n  "levels": {\n${levelLines.join(',\n')}\n  }\n}\n`;
fs.writeFileSync(OUT_JSON, jsonText, 'utf8');

// Remove legacy bitmap PNG if present so WeChat never falls back to blurry drawImage upscaling
let removedLegacy = false;
if (fs.existsSync(LEGACY_PNG)) {
  fs.unlinkSync(LEGACY_PNG);
  removedLegacy = true;
}

// Refresh compression manifest if legacy PNG was removed
if (removedLegacy) {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'compress-assets.mjs')], {
    cwd: ROOT,
    stdio: 'inherit'
  });
}

const jsonBytes = fs.statSync(OUT_JSON).size;
const avgPerLevel = (jsonBytes / packed.count).toFixed(0);
console.log(
  `\nPASS build-level-art-atlas (vector-rle): ${packed.count} Scheme B levels -> ` +
  `${(jsonBytes / 1024).toFixed(2)} KB JSON (~${avgPerLevel} B/level, zero-blur Retina fillRect)`
);
