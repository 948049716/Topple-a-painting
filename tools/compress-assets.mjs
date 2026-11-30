#!/usr/bin/env node
/**
 * Mandatory distortion-free raster image compression pipeline for WeChat Mini-Game assets.
 *
 * Policy (AGENTS.md):
 * - Every raster image (.png / .jpg / .jpeg / .webp) placed under `minigame/` MUST be compressed
 *   through this tool and registered in `design/asset_compression_manifest.json` before
 *   entering the repo (enforced automatically by `tools/verify-minigame.mjs` in `npm run verify:all`).
 * - Distortion guard:
 *   * PNG: Runs 100% lossless `optipng -o2 -strip all` first. Optionally evaluates high-fidelity
 *     `pngquant --quality=88-99 --speed 1 --strip` in a temp file and ONLY accepts it when
 *     RGBA PSNR >= 42.0 dB, maxChannelErr <= 10, AND byte savings >= 20%; otherwise preserves the
 *     bit-exact lossless PNG (`PSNR = Infinity, maxErr = 0`).
 *   * JPEG: Runs lossless progressive strip (`jpegoptim --strip-all --all-progressive`). If a raw
 *     uncompressed JPEG exceeds 0.35 B/px, applies `--max=88` guarded by PSNR >= 38.0 dB.
 * - Idempotency: Already-registered assets whose SHA-256 matches the manifest are skipped unless
 *   `--force` is passed, preventing repeated lossy generational degradation.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MG_DIR = path.join(ROOT, 'minigame');
const MANIFEST_PATH = path.join(ROOT, 'design', 'asset_compression_manifest.json');
const RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const FORCE = process.argv.includes('--force');

/** @param {string} cmd */
function hasCmd(cmd) {
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const r = spawnSync(probe, [cmd], { stdio: 'ignore' });
  return r.status === 0;
}

/** @returns {string | null} */
function detectPythonWithPil() {
  for (const bin of ['python3', 'python']) {
    const r = spawnSync(bin, ['-c', 'import PIL'], { stdio: 'ignore' });
    if (r.status === 0) return bin;
  }
  return null;
}

const HAS_OPTIPNG = hasCmd('optipng');
const HAS_PNGQUANT = hasCmd('pngquant');
const HAS_JPEGOPTIM = hasCmd('jpegoptim');
const PYTHON_BIN = detectPythonWithPil();
const HAS_PYTHON3 = Boolean(PYTHON_BIN);

/** @param {string} filePath */
function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/**
 * Compute image dimensions and optional RGBA PSNR + max per-channel error via Pillow.
 * @param {string} pathA
 * @param {string} [pathB]
 * @returns {{ width: number; height: number; psnrDb: number | null; maxErr: number }}
 */
function inspectQuality(pathA, pathB) {
  if (!HAS_PYTHON3) return { width: 0, height: 0, psnrDb: pathB ? null : Infinity, maxErr: 0 };
  const py = `
import json, math, sys
from PIL import Image
a = Image.open(sys.argv[1]).convert('RGBA')
w, h = a.size
if len(sys.argv) < 3 or not sys.argv[2]:
    print(json.dumps({'width': w, 'height': h, 'psnrDb': None, 'maxErr': 0}))
    sys.exit(0)
b = Image.open(sys.argv[2]).convert('RGBA')
ba = a.tobytes()
bb = b.tobytes()
if len(ba) != len(bb):
    print(json.dumps({'width': w, 'height': h, 'psnrDb': 0.0, 'maxErr': 255}))
    sys.exit(0)
mse = sum((x - y) ** 2 for x, y in zip(ba, bb)) / len(ba)
if mse == 0:
    print(json.dumps({'width': w, 'height': h, 'psnrDb': 999.0, 'maxErr': 0}))
else:
    max_err = max(abs(x - y) for x, y in zip(ba, bb))
    psnr = 10.0 * math.log10((255.0 ** 2) / mse)
    print(json.dumps({'width': w, 'height': h, 'psnrDb': round(psnr, 2), 'maxErr': max_err}))
`;
  const out = execFileSync(/** @type {string} */ (PYTHON_BIN), ['-c', py, pathA, pathB || ''], { encoding: 'utf8' }).trim();
  const parsed = JSON.parse(out);
  if (parsed.psnrDb === 999) parsed.psnrDb = Infinity;
  return parsed;
}

/**
 * Fallback pure-Pillow lossless PNG save if optipng is unavailable.
 * @param {string} filePath
 */
function pillowLosslessPng(filePath) {
  if (!HAS_PYTHON3) return;
  const py = `
import sys
from PIL import Image
im = Image.open(sys.argv[1])
im.save(sys.argv[1], 'PNG', optimize=True, compress_level=9)
`;
  execFileSync(/** @type {string} */ (PYTHON_BIN), ['-c', py, filePath], { stdio: 'ignore' });
}

/**
 * Collect all raster assets under minigame/.
 * @param {string} dir
 * @param {string[]} acc
 */
function collectRasters(dir, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRasters(full, acc);
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (RASTER_EXTS.has(ext)) acc.push(full);
  }
}

/** @returns {Record<string, any>} */
function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    return raw && typeof raw.assets === 'object' ? raw.assets : {};
  } catch {
    return {};
  }
}

const existing = loadManifest();
/** @type {string[]} */
const files = [];
collectRasters(MG_DIR, files);
files.sort();

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcyfh-img-opt-'));
/** @type {Record<string, any>} */
const nextAssets = {};
let totalBefore = 0;
let totalAfter = 0;
let compressedCount = 0;

try {
  for (const full of files) {
    const rel = path.relative(MG_DIR, full).split(path.sep).join('/');
    const ext = path.extname(full).toLowerCase();
    const beforeBytes = fs.statSync(full).size;
    totalBefore += beforeBytes;

    const currentSha = sha256File(full);
    if (!FORCE && existing[rel] && existing[rel].sha256 === currentSha) {
      nextAssets[rel] = existing[rel];
      totalAfter += beforeBytes;
      console.log(`  [SKIP] ${rel} (${(beforeBytes / 1024).toFixed(1)} KB, already verified ${existing[rel].mode})`);
      continue;
    }

    const origCopy = path.join(tmpDir, `orig_${path.basename(full)}`);
    fs.copyFileSync(full, origCopy);

    let mode = 'lossless';
    /** @type {number | 'lossless'} */
    let psnrRecord = 'lossless';

    if (ext === '.png') {
      // 1) Bit-exact lossless baseline
      const losslessCopy = path.join(tmpDir, `lossless_${path.basename(full)}`);
      fs.copyFileSync(origCopy, losslessCopy);
      if (HAS_OPTIPNG) {
        execFileSync('optipng', ['-o2', '-strip', 'all', '-quiet', losslessCopy], { stdio: 'ignore' });
      } else {
        pillowLosslessPng(losslessCopy);
      }
      let bestPath = losslessCopy;
      let bestBytes = fs.statSync(losslessCopy).size;

      // 2) Optional visually-lossless palette candidate with strict anti-distortion guard
      if (HAS_PNGQUANT) {
        const pqCopy = path.join(tmpDir, `pq_${path.basename(full)}`);
        const res = spawnSync(
          'pngquant',
          ['--quality=88-99', '--speed', '1', '--strip', '--force', '--output', pqCopy, origCopy],
          { stdio: 'ignore' }
        );
        if (res.status === 0 && fs.existsSync(pqCopy)) {
          const pqBytes = fs.statSync(pqCopy).size;
          const q = inspectQuality(origCopy, pqCopy);
          const savesEnough = pqBytes <= bestBytes * 0.8;
          const noDistortion = q.psnrDb !== null && q.psnrDb >= 42.0 && q.maxErr <= 10;
          if (savesEnough && noDistortion) {
            bestPath = pqCopy;
            bestBytes = pqBytes;
            mode = 'visually-lossless';
            psnrRecord = q.psnrDb === Infinity ? 'lossless' : Number(q.psnrDb);
          }
        }
      }

      if (bestBytes < beforeBytes) {
        fs.copyFileSync(bestPath, full);
      }
    } else if (ext === '.jpg' || ext === '.jpeg') {
      const workCopy = path.join(tmpDir, `jpg_${path.basename(full)}`);
      fs.copyFileSync(origCopy, workCopy);
      const dims = inspectQuality(origCopy);
      const pixels = Math.max(1, dims.width * dims.height);
      const bpp = beforeBytes / pixels;

      if (HAS_JPEGOPTIM) {
        if (bpp > 0.35) {
          // Raw/uncompressed JPEG -> high-fidelity progressive cap guarded by PSNR >= 38 dB
          execFileSync('jpegoptim', ['--max=88', '--strip-all', '--all-progressive', '--quiet', workCopy], {
            stdio: 'ignore'
          });
          const q = inspectQuality(origCopy, workCopy);
          if (q.psnrDb !== null && q.psnrDb >= 38.0 && fs.statSync(workCopy).size < beforeBytes) {
            fs.copyFileSync(workCopy, full);
            mode = q.psnrDb === Infinity ? 'lossless' : 'visually-lossless';
            psnrRecord = q.psnrDb === Infinity ? 'lossless' : Number(q.psnrDb);
          } else {
            // Fall back to strictly lossless Huffman + progressive optimization
            fs.copyFileSync(origCopy, workCopy);
            execFileSync('jpegoptim', ['--strip-all', '--all-progressive', '--quiet', workCopy], { stdio: 'ignore' });
            if (fs.statSync(workCopy).size < beforeBytes) fs.copyFileSync(workCopy, full);
          }
        } else {
          execFileSync('jpegoptim', ['--strip-all', '--all-progressive', '--quiet', workCopy], { stdio: 'ignore' });
          if (fs.statSync(workCopy).size < beforeBytes) fs.copyFileSync(workCopy, full);
        }
      }
    }

    const afterBytes = fs.statSync(full).size;
    const dims = inspectQuality(full);
    const finalSha = sha256File(full);
    nextAssets[rel] = {
      sha256: finalSha,
      bytes: afterBytes,
      width: dims.width,
      height: dims.height,
      mode,
      psnrDb: psnrRecord
    };
    totalAfter += afterBytes;
    compressedCount++;
    const deltaPct = beforeBytes > 0 ? (((afterBytes - beforeBytes) / beforeBytes) * 100).toFixed(1) : '0.0';
    console.log(
      `  [OPT]  ${rel}: ${(beforeBytes / 1024).toFixed(1)} KB -> ${(afterBytes / 1024).toFixed(1)} KB (${deltaPct}%, ${mode}, PSNR=${psnrRecord})`
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const manifestPayload = {
  policy: {
    pngMinPsnrDb: 42.0,
    pngMaxChannelErr: 10,
    jpgMinPsnrDb: 38.0,
    tool: 'tools/compress-assets.mjs'
  },
  assets: nextAssets
};
fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifestPayload, null, 2)}\n`, 'utf8');

console.log(
  `Asset compression complete: ${compressedCount} processed, ${files.length} total raster assets, ` +
    `${(totalBefore / 1024).toFixed(1)} KB -> ${(totalAfter / 1024).toFixed(1)} KB ` +
    `(saved ${((totalBefore - totalAfter) / 1024).toFixed(1)} KB).`
);
