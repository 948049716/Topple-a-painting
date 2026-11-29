import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MG_DIR = path.join(ROOT, 'minigame');
const MAX_MAIN_BYTES = 4 * 1024 * 1024; // 4 MB WeChat main package hard limit
const RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const FORBIDDEN = [
  { name: 'document.', re: /\bdocument\s*\./ },
  { name: 'window.', re: /\bwindow\s*\./ },
  { name: 'eval(', re: /\beval\s*\(/ },
  { name: 'new Function', re: /\bnew\s+Function\b/ }
];

let totalBytes = 0;
let jsFiles = 0;
/** @type {string[]} */
const rasterFiles = [];

/** @param {string} dir */
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    const stat = fs.statSync(full);
    totalBytes += stat.size;
    const ext = path.extname(entry.name).toLowerCase();
    if (RASTER_EXTS.has(ext)) {
      rasterFiles.push(full);
    }
    if (!entry.name.endsWith('.js')) continue;
    jsFiles++;

    const raw = fs.readFileSync(full, 'utf8');
    // Strip JSDoc / block & line comments before checking runtime imports and globals
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const rel = path.relative(ROOT, full);

    for (const rule of FORBIDDEN) {
      if (rule.re.test(src)) {
        throw new Error(`Forbidden global "${rule.name}" found in ${rel}`);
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

// Enforce strict single-source version consistency across package.json, package-lock.json & GAME_VERSION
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

// Enforce mandatory distortion-free image compression on every raster asset in minigame/
const manifestPath = path.join(MG_DIR, 'assets', 'asset_compression_manifest.json');
if (!fs.existsSync(manifestPath)) {
  throw new Error('Missing minigame/assets/asset_compression_manifest.json. Run `npm run compress:assets`.');
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const manifestAssets = manifest && typeof manifest.assets === 'object' ? manifest.assets : {};
for (const full of rasterFiles) {
  const rel = path.relative(MG_DIR, full).split(path.sep).join('/');
  const rec = manifestAssets[rel];
  if (!rec || typeof rec.sha256 !== 'string') {
    throw new Error(`Uncompressed raster asset "${rel}" missing from compression manifest. Run \`npm run compress:assets\`.`);
  }
  const actualSha = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  if (actualSha !== rec.sha256) {
    throw new Error(`Modified uncompressed raster asset "${rel}" (SHA-256 mismatch). Run \`npm run compress:assets\`.`);
  }
}

if (totalBytes > MAX_MAIN_BYTES) {
  throw new Error(`minigame/ size (${totalBytes} B) exceeds 4 MB WeChat limit`);
}

console.log(
  `L4 WX GATE PASSED: v${gameVersion}, ${jsFiles} JS files, ${rasterFiles.length} compressed raster assets, total main package = ${(totalBytes / 1024).toFixed(1)} KB (limit: 4096 KB)`
);
