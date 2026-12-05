import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectRuntimeUsedChars } from './lib/font-chars.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MG_DIR = path.join(ROOT, 'minigame');
const MAX_MAIN_BYTES = 4 * 1024 * 1024; // 4 MB WeChat main package hard limit
const MAX_SUBPKG_BYTES = 4 * 1024 * 1024; // 4 MB WeChat single subpackage limit
const MAX_TOTAL_BYTES = 30 * 1024 * 1024; // 30 MB WeChat total package limit
const RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

// Parse declared WeChat Mini-Game subpackages from minigame/game.json
const gameJsonPath = path.join(MG_DIR, 'game.json');
const gameJson = JSON.parse(fs.readFileSync(gameJsonPath, 'utf8'));
/** @type {{ name: string; root: string; prefix: string; bytes: number }[]} */
const subpackages = Array.isArray(gameJson.subpackages)
  ? gameJson.subpackages.map(sp => {
      const name = String(sp?.name || '').trim();
      const rawRoot = String(sp?.root || '').trim().replace(/^\/+/, '');
      if (!name || !rawRoot) {
        throw new Error(`Invalid subpackage entry in minigame/game.json: ${JSON.stringify(sp)}`);
      }
      const prefix = rawRoot.endsWith('/') ? rawRoot : `${rawRoot}/`;
      const rootDir = path.join(MG_DIR, prefix);
      if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
        throw new Error(`Declared subpackage "${name}" directory missing: minigame/${prefix}`);
      }
      if (!fs.existsSync(path.join(rootDir, 'game.js'))) {
        throw new Error(`Declared subpackage "${name}" must include entry minigame/${prefix}game.js`);
      }
      return { name, root: rawRoot, prefix, bytes: 0 };
    })
  : [];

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

// L4 Governance Gate A: Centralized UI design tokens (docs/specs/ui-design-system.md)
// No literal #hex or CSS rgb()/rgba() inside minigame/src/renderer/** outside ui-tokens.js & art-contour.js.
const RENDERER_TOKEN_EXEMPT = new Set([
  'src/renderer/ui-tokens.js',
  'src/renderer/art-contour.js'
]);
const RENDERER_FORBIDDEN = [
  { name: 'hardcoded #hex color literal (use UI_COLORS / ui-tokens.js)', re: /#[0-9a-fA-F]{3,8}\b/ },
  { name: 'hardcoded CSS rgb()/rgba() literal (use UI_COLORS or rgba(UI_RGB.*))', re: /['"`]\s*rgba?\s*\(|\brgba?\s*\(\s*\d/ },
  { name: 'raw ★ inside fillText() (use drawRichText for AI icon_star_gold sprite)', re: /\bfillText\s*\([^;\n]*★/ }
];

// L4 Governance Gate B: Copywriting & WeChat compliance redlines (docs/specs/copywriting-guide.md)
const COPY_COMPLIANCE_FORBIDDEN = [
  {
    name: 'incentivized share copy (forbidden by WeChat policy)',
    re: /(?:分享|转发|邀请)[^'"`\n]{0,12}(?:解锁|领取|获得|奖励|送皮肤|加推力|补提示|免费领)/
  },
  {
    name: 'reward-for-share copy (forbidden by WeChat policy)',
    re: /(?:解锁|领取|获得|奖励|免费领)[^'"`\n]{0,12}(?:分享|转发|邀请)/
  },
  {
    name: 'prohibited ad-law superlative / cash-out copy',
    re: /(?:全网第一|全网最强|最顶级|100%免费|现金红包|免费提现|立刻提现)/
  }
];

// L4 Governance Gate C: File-size ratchet for minigame/src/**/*.js (docs/specs/code-conventions.md)
// Any new file must stay <= DEFAULT_MAX_MODULE_LINES (500). Existing oversized files are frozen at
// their current line count so they can only shrink or be split — never bloat further.
const DEFAULT_MAX_MODULE_LINES = 500;
/** @type {Record<string, number>} */
const LEGACY_FILE_LINE_LIMITS = {
  'src/core/simulator.js': 501,
  'src/app/action-dispatcher.js': 504,
  'src/core/save.js': 541,
  'src/core/engine.js': 600,
  'src/renderer/mascot-controller.js': 611,
  'src/renderer/ui-widgets.js': 666,
  'src/renderer/ui-tokens.js': 900, // Pure centralized design-token registry (grows only for new skins/tokens)
  'src/renderer/screens/gallery-screen.js': 703,
  'src/audio/sound-engine.js': 710,
  'src/renderer/screens/play-hud.js': 768,
  'src/renderer/board-decor.js': 798,
  'src/renderer/board-renderer.js': 955,
  'src/platform/wx-adapter.js': 958,
  'src/renderer/canvas-renderer.js': 1090
};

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

let mainBytes = 0;
let subpkgTotalBytes = 0;
let jsFiles = 0;
const sizeBuckets = {
  images: 0,
  bgm: 0,
  font: 0,
  levels: 0,
  code: 0,
  other: 0
};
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
    const ext = path.extname(entry.name).toLowerCase();
    // WeChat DevTools & miniprogram-ci exclude project.config.json from the uploaded code package
    if (relFromMg !== 'project.config.json') {
      const sz = fs.statSync(full).size;
      const ownerSubpkg = subpackages.find(sp => relFromMg.startsWith(sp.prefix));
      if (ownerSubpkg) {
        ownerSubpkg.bytes += sz;
        subpkgTotalBytes += sz;
      } else {
        mainBytes += sz;
        if (RASTER_EXTS.has(ext) || relFromMg === 'assets/ui_master_atlas.json') sizeBuckets.images += sz;
        else if (ext === '.mp3' || ext === '.m4a' || ext === '.ogg') sizeBuckets.bgm += sz;
        else if (ext === '.ttf' || ext === '.woff2') sizeBuckets.font += sz;
        else if (relFromMg.startsWith('levels/')) sizeBuckets.levels += sz;
        else if (ext === '.js' || relFromMg === 'game.json') sizeBuckets.code += sz;
        else sizeBuckets.other += sz;
      }
    }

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

    // L4 Governance Gate A: Renderer UI token hard gate
    if (relFromMg.startsWith('src/renderer/') && !RENDERER_TOKEN_EXEMPT.has(relFromMg)) {
      for (const rule of RENDERER_FORBIDDEN) {
        const m = src.match(rule.re);
        if (m) {
          throw new Error(`UI Token Gate failed in ${rel}: ${rule.name} (matched "${m[0]}")`);
        }
      }
    }

    // L4 Governance Gate B: Copywriting & WeChat compliance redlines
    if (relFromMg.startsWith('src/') || relFromMg.startsWith('openDataContext/')) {
      for (const rule of COPY_COMPLIANCE_FORBIDDEN) {
        const m = src.match(rule.re);
        if (m) {
          throw new Error(`Copy Compliance Gate failed in ${rel}: ${rule.name} (matched "${m[0]}")`);
        }
      }
    }

    // L4 Governance Gate C: File-size ratchet for minigame/src/**/*.js
    if (relFromMg.startsWith('src/')) {
      const lineCount = raw.length === 0 ? 0 : raw.replace(/\n$/, '').split('\n').length;
      const limit = LEGACY_FILE_LINE_LIMITS[relFromMg] ?? DEFAULT_MAX_MODULE_LINES;
      if (lineCount > limit) {
        throw new Error(
          `File-Size Ratchet Gate failed in ${rel}: ${lineCount} lines exceeds limit ${limit} (split into smaller modules; see docs/specs/code-conventions.md).`
        );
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

// Also run Copywriting Compliance Gate on cloudfunctions/gameApi/core.js
const cloudCorePath = path.join(ROOT, 'cloudfunctions', 'gameApi', 'core.js');
if (fs.existsSync(cloudCorePath)) {
  const cloudCoreSrc = stripComments(fs.readFileSync(cloudCorePath, 'utf8'));
  for (const rule of COPY_COMPLIANCE_FORBIDDEN) {
    const m = cloudCoreSrc.match(rule.re);
    if (m) {
      throw new Error(`Copy Compliance Gate failed in cloudfunctions/gameApi/core.js: ${rule.name} (matched "${m[0]}")`);
    }
  }
}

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

// 5) Enforce pure 1x1 glossy pixel-art architecture (forbid legacy blurry 4x4 raster/atlas assets)
const levelArtJsonPath = path.join(MG_DIR, 'assets', 'level_art_4x4.json');
const levelArtPngPath = path.join(MG_DIR, 'assets', 'level_art_4x4.png');
if (fs.existsSync(levelArtPngPath)) {
  throw new Error('Legacy minigame/assets/level_art_4x4.png must not be shipped (retired Scheme B 4x4 raster).');
}
if (fs.existsSync(levelArtJsonPath)) {
  throw new Error('Retired minigame/assets/level_art_4x4.json must not be shipped (game uses pure 1x1 glossy pixel art <=16x16).');
}

// 6) Verify BGM lives in audio_bgm subpackage (never duplicated back into main assets/)
const legacyMainBgm = path.join(MG_DIR, 'assets', 'bgm_sunny_atelier.mp3');
if (fs.existsSync(legacyMainBgm)) {
  throw new Error('minigame/assets/bgm_sunny_atelier.mp3 must stay inside subpackages/audio_bgm/, not duplicated in main package.');
}
const subpkgBgm = path.join(MG_DIR, 'subpackages', 'audio_bgm', 'bgm_sunny_atelier.mp3');
if (!fs.existsSync(subpkgBgm)) {
  throw new Error('Missing BGM asset in subpackage: minigame/subpackages/audio_bgm/bgm_sunny_atelier.mp3');
}

if (mainBytes > MAX_MAIN_BYTES) {
  throw new Error(`minigame/ main package (${mainBytes} B) exceeds 4 MB WeChat limit`);
}
for (const sp of subpackages) {
  if (sp.bytes > MAX_SUBPKG_BYTES) {
    throw new Error(`subpackage "${sp.name}" (${sp.bytes} B) exceeds 4 MB WeChat single-subpackage limit`);
  }
}
const totalBytes = mainBytes + subpkgTotalBytes;
if (totalBytes > MAX_TOTAL_BYTES) {
  throw new Error(`minigame/ total package (${totalBytes} B) exceeds 30 MB WeChat total limit`);
}

const headroomKb = ((MAX_MAIN_BYTES - mainBytes) / 1024).toFixed(1);
const subpkgSummary = subpackages.length > 0
  ? subpackages.map(sp => `${sp.name}=${(sp.bytes / 1024).toFixed(1)} KB`).join(', ')
  : 'none';
console.log(
  `L4 WX GATE PASSED: v${gameVersion}, ${jsFiles} JS files, ${rasterFiles.length} compressed raster assets, PixelArt=1x1(<=16x16), MISSING_CJK=0, main package = ${(mainBytes / 1024).toFixed(1)} KB / 4096 KB (headroom ${headroomKb} KB)`
);
console.log(
  `  MAIN BREAKDOWN: images=${(sizeBuckets.images / 1024).toFixed(1)} KB, bgm=${(sizeBuckets.bgm / 1024).toFixed(1)} KB, font=${(sizeBuckets.font / 1024).toFixed(1)} KB, levels=${(sizeBuckets.levels / 1024).toFixed(1)} KB, code=${(sizeBuckets.code / 1024).toFixed(1)} KB`
);
console.log(
  `  SUBPACKAGES: ${subpkgSummary} (total=${(totalBytes / 1024).toFixed(1)} KB / 30720 KB)`
);
console.log(
  `  GOVERNANCE GATES: ui-tokens=PASS, copy-compliance=PASS, file-size-ratchet=PASS (new<=${DEFAULT_MAX_MODULE_LINES}L)`
);
