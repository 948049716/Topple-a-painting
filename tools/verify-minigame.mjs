import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectRuntimeUsedChars } from './lib/font-chars.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MG_DIR = path.join(ROOT, 'minigame');
const MAX_MAIN_BYTES = 4 * 1024 * 1024; // 4 MB WeChat main package hard limit
const RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const FORBIDDEN = [
  { name: 'document.', re: /\bdocument\s*\./ },
  { name: 'window.', re: /\bwindow\s*\./ },
  { name: 'eval(', re: /\beval\s*\(/ },
  { name: 'new Function', re: /\bnew\s+Function\b/ },
  { name: 'wx.createOffscreenCanvas', re: /\bwx\s*\.\s*createOffscreenCanvas\b/ },
  { name: 'chained AudioNode.connect().connect()', re: /\.connect\s*\([^)]*\)\s*\.\s*connect\s*\(/ },
  { name: 'createRadialGradient(', re: /\bcreateRadialGradient\s*\(/ },
  { name: 'shadowBlur', re: /\bshadowBlur\b/ }
];

const OPEN_DATA_FORBIDDEN = [
  { name: 'openDataContext canvas.width mutation', re: /\b(?:canvas|sharedCanvas)\s*\.\s*width\s*=/ },
  { name: 'openDataContext canvas.height mutation', re: /\b(?:canvas|sharedCanvas)\s*\.\s*height\s*=/ }
];

/**
 * Strip block comments and line comments (both full-line and trailing) outside string literals
 * so static rules never false-positive on comments or URLs inside strings.
 * @param {string} raw
 * @returns {string}
 */
function stripComments(raw) {
  let out = '';
  let i = 0;
  const n = raw.length;
  while (i < n) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      out += ch;
      i++;
      while (i < n) {
        if (raw[i] === '\\' && i + 1 < n) {
          out += raw[i] + raw[i + 1];
          i += 2;
          continue;
        }
        out += raw[i];
        if (raw[i] === q) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && raw[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

let totalBytes = 0;
let jsFiles = 0;
/** @type {string[]} */
const rasterFiles = [];

/** @param {string} dir */
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    const relFromMg = path.relative(MG_DIR, full).split(path.sep).join('/');
    // Guard: build-time compression manifest must live under design/, never inside minigame/
    if (relFromMg === 'assets/asset_compression_manifest.json') {
      throw new Error('Build-time asset_compression_manifest.json must live at design/asset_compression_manifest.json, not inside minigame/assets/.');
    }
    // WeChat DevTools & miniprogram-ci exclude project.config.json from the uploaded code package
    if (relFromMg !== 'project.config.json') {
      totalBytes += fs.statSync(full).size;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if (RASTER_EXTS.has(ext)) {
      rasterFiles.push(full);
    }
    if (!entry.name.endsWith('.js')) continue;
    jsFiles++;

    const raw = fs.readFileSync(full, 'utf8');
    const src = stripComments(raw);
    const rel = path.relative(ROOT, full);

    for (const rule of FORBIDDEN) {
      if (rule.re.test(src)) {
        throw new Error(`Forbidden pattern "${rule.name}" found in ${rel}`);
      }
    }
    if (relFromMg.startsWith('openDataContext/')) {
      for (const rule of OPEN_DATA_FORBIDDEN) {
        if (rule.re.test(src)) {
          throw new Error(`Forbidden pattern "${rule.name}" found in ${rel}`);
        }
      }
    }

    // Verify every relative runtime ES import ends with explicit .js
    for (const m of src.matchAll(/\b(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
      const spec = m[1];
      if (!spec.endsWith('.js')) {
        throw new Error(`Relative import missing .js extension in ${rel}: "${spec}"`);
      }
      const target = path.resolve(path.dirname(full), spec);
      if (!fs.existsSync(target)) {
        throw new Error(`Broken import target in ${rel}: "${spec}"`);
      }
    }
  }
}

walk(MG_DIR);

// 1) Enforce strict single-source version consistency across package.json, package-lock.json, gameApi/package.json & GAME_VERSION
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const pkgVersion = String(pkgJson.version || '').trim();
if (!SEMVER_RE.test(pkgVersion)) {
  throw new Error(`Invalid SemVer in package.json: "${pkgVersion}" (expected X.Y.Z)`);
}
const constSrc = fs.readFileSync(path.join(MG_DIR, 'src/core/constants.js'), 'utf8');
const gvMatch = constSrc.match(/export\s+const\s+GAME_VERSION\s*=\s*['"]([^'"]+)['"]/);
if (!gvMatch) {
  throw new Error('GAME_VERSION constant missing from minigame/src/core/constants.js');
}
const gameVersion = gvMatch[1];
if (!SEMVER_RE.test(gameVersion) || gameVersion !== pkgVersion) {
  throw new Error(
    `Version mismatch: package.json (${pkgVersion}) !== GAME_VERSION (${gameVersion}). Use \`npm run set:version -- <X.Y.Z>\` to keep them in sync.`
  );
}
const lockPath = path.join(ROOT, 'package-lock.json');
if (fs.existsSync(lockPath)) {
  const lockJson = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const lockRootVer = String(lockJson.version || '');
  const lockPkgVer = String(lockJson.packages?.['']?.version || '');
  if (lockRootVer !== pkgVersion || lockPkgVer !== pkgVersion) {
    throw new Error(
      `package-lock.json version (${lockRootVer}/${lockPkgVer}) !== package.json (${pkgVersion}). Run \`npm run set:version -- ${pkgVersion}\`.`
    );
  }
}
const cloudPkgPath = path.join(ROOT, 'cloudfunctions/gameApi/package.json');
if (fs.existsSync(cloudPkgPath)) {
  const cloudPkg = JSON.parse(fs.readFileSync(cloudPkgPath, 'utf8'));
  const cloudVer = String(cloudPkg.version || '').trim();
  if (cloudVer !== pkgVersion) {
    throw new Error(
      `cloudfunctions/gameApi/package.json version (${cloudVer}) !== package.json (${pkgVersion}). Run \`npm run set:version -- ${pkgVersion}\`.`
    );
  }
}

// 2) Verify root project.config.json and minigame/project.config.json stay consistent (appid, projectname, compileType)
const rootProjPath = path.join(ROOT, 'project.config.json');
const mgProjPath = path.join(MG_DIR, 'project.config.json');
if (fs.existsSync(rootProjPath) && fs.existsSync(mgProjPath)) {
  const rootProj = JSON.parse(fs.readFileSync(rootProjPath, 'utf8'));
  const mgProj = JSON.parse(fs.readFileSync(mgProjPath, 'utf8'));
  for (const field of ['appid', 'projectname', 'compileType']) {
    if (rootProj[field] !== mgProj[field]) {
      throw new Error(
        `project.config.json mismatch on "${field}": root (${rootProj[field]}) !== minigame (${mgProj[field]})`
      );
    }
  }
}

// 3) Enforce mandatory distortion-free image compression on every raster asset in minigame/
const manifestPath = path.join(ROOT, 'design', 'asset_compression_manifest.json');
if (!fs.existsSync(manifestPath)) {
  throw new Error('Missing design/asset_compression_manifest.json. Run `npm run compress:assets`.');
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const manifestAssets = manifest && typeof manifest.assets === 'object' ? manifest.assets : {};
for (const full of rasterFiles) {
  const rel = path.relative(MG_DIR, full).split(path.sep).join('/');
  const rec = manifestAssets[rel];
  if (!rec || typeof rec.sha256 !== 'string') {
    throw new Error(`Uncompressed raster asset "${rel}" missing from design/asset_compression_manifest.json. Run \`npm run compress:assets\`.`);
  }
  const actualSha = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  if (actualSha !== rec.sha256) {
    throw new Error(`Modified uncompressed raster asset "${rel}" (SHA-256 mismatch). Run \`npm run compress:assets\`.`);
  }
}

// 4) Enforce CJK subset font coverage against design/fonts/used_chars.txt (MISSING_CJK === 0)
const usedCharsPath = path.join(ROOT, 'design', 'fonts', 'used_chars.txt');
if (!fs.existsSync(usedCharsPath)) {
  throw new Error('Missing design/fonts/used_chars.txt. Run `npm run build:font`.');
}
const subsetChars = new Set([...fs.readFileSync(usedCharsPath, 'utf8')]);
const runtimeChars = collectRuntimeUsedChars(ROOT);
const missingCjk = runtimeChars.filter(ch => {
  const cp = ch.codePointAt(0) || 0;
  return cp >= 0x4e00 && cp <= 0x9fff && !subsetChars.has(ch);
});
if (missingCjk.length > 0) {
  throw new Error(
    `Missing ${missingCjk.length} CJK characters in font subset (${missingCjk.join('')}). Run \`npm run build:font\`.`
  );
}

// 5) Enforce Scheme B 4x4 vector-RLE level art manifest consistency (and forbid legacy blurry PNG upscaling)
const levelArtJsonPath = path.join(MG_DIR, 'assets', 'level_art_4x4.json');
const levelArtPngPath = path.join(MG_DIR, 'assets', 'level_art_4x4.png');
let schemeBCount = 0;
if (fs.existsSync(levelArtPngPath)) {
  throw new Error('Legacy minigame/assets/level_art_4x4.png must not be shipped (WeChat Canvas 2D bilinear-blurs upscaled pixel PNGs). Run `npm run build:level-art` to emit vector-RLE JSON.');
}
if (fs.existsSync(levelArtJsonPath)) {
  const levelArtManifest = JSON.parse(fs.readFileSync(levelArtJsonPath, 'utf8'));
  if (levelArtManifest?.schemaVersion !== 2 || levelArtManifest?.renderMode !== 'vector-rle') {
    throw new Error('minigame/assets/level_art_4x4.json must use schemaVersion=2 & renderMode="vector-rle". Run `npm run build:level-art`.');
  }
  const frames = levelArtManifest?.levels && typeof levelArtManifest.levels === 'object' ? levelArtManifest.levels : {};
  const { LEVEL_PACK_FILES } = await import('../minigame/src/core/constants.js');
  const { decodeLevelArtFrame } = await import('../minigame/src/renderer/level-art-atlas.js');
  /** @type {Map<number, { W: number; H: number }>} */
  const levelDims = new Map();
  for (const rel of LEVEL_PACK_FILES) {
    const pack = JSON.parse(fs.readFileSync(path.join(MG_DIR, rel), 'utf8'));
    for (const lv of pack) {
      levelDims.set(lv.levelId, { W: lv.art[0].length, H: lv.art.length });
    }
  }
  for (const [idStr, f] of Object.entries(frames)) {
    const lid = Number(idStr);
    const dims = levelDims.get(lid);
    if (!dims) {
      throw new Error(`level_art_4x4.json references unknown levelId ${idStr}`);
    }
    const scale = Number(f.scale || 0);
    if (scale !== 4) {
      throw new Error(`level_art_4x4.json Lv.${idStr} scale=${scale} (Scheme B requires scale=4)`);
    }
    if (f.gridW !== dims.W || f.gridH !== dims.H || f.w !== dims.W * scale || f.h !== dims.H * scale) {
      throw new Error(
        `level_art_4x4.json Lv.${idStr} dimensions (${f.gridW}x${f.gridH} -> ${f.w}x${f.h}) mismatch level (${dims.W}x${dims.H}). Run \`npm run build:level-art\`.`
      );
    }
    const decoded = decodeLevelArtFrame(f);
    if (!decoded || decoded.pixels.length !== f.w * f.h) {
      throw new Error(`level_art_4x4.json Lv.${idStr} failed vector-RLE decode verification. Run \`npm run build:level-art\`.`);
    }
    schemeBCount++;
  }
}

if (totalBytes > MAX_MAIN_BYTES) {
  throw new Error(`minigame/ size (${totalBytes} B) exceeds 4 MB WeChat limit`);
}

console.log(
  `L4 WX GATE PASSED: v${gameVersion}, ${jsFiles} JS files, ${rasterFiles.length} compressed raster assets, SchemeB=${schemeBCount}, MISSING_CJK=0, total main package = ${(totalBytes / 1024).toFixed(1)} KB (limit: 4096 KB)`
);
