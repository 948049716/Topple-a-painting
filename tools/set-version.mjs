import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

const rawArg = (process.argv[2] || '').trim().replace(/^v\.?/i, '');
if (!SEMVER_RE.test(rawArg)) {
  console.error('Usage: npm run set:version -- <major.minor.patch>  (example: npm run set:version -- 1.0.0)');
  process.exit(1);
}

const nextVersion = rawArg;

// 1) package.json
const pkgPath = path.join(ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const prevVersion = pkg.version;
pkg.version = nextVersion;
if (typeof pkg.description === 'string') {
  pkg.description = pkg.description.replace(/v\d+\.\d+\.\d+/g, `v${nextVersion}`);
}
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

// 2) package-lock.json (keep root lockfile synced so `npm ci` always passes)
const lockPath = path.join(ROOT, 'package-lock.json');
if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  lock.version = nextVersion;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = nextVersion;
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

// 3) cloudfunctions/gameApi/package.json
const cloudPkgPath = path.join(ROOT, 'cloudfunctions/gameApi/package.json');
if (fs.existsSync(cloudPkgPath)) {
  const cloudPkg = JSON.parse(fs.readFileSync(cloudPkgPath, 'utf8'));
  cloudPkg.version = nextVersion;
  fs.writeFileSync(cloudPkgPath, `${JSON.stringify(cloudPkg, null, 2)}\n`, 'utf8');
}

// 4) minigame/src/core/constants.js (runtime GAME_VERSION)
const constPath = path.join(ROOT, 'minigame/src/core/constants.js');
const constSrc = fs.readFileSync(constPath, 'utf8');
const gameVerRe = /(export\s+const\s+GAME_VERSION\s*=\s*['"])([^'"]+)(['"];)/;
if (!gameVerRe.test(constSrc)) {
  throw new Error('Could not find GAME_VERSION in minigame/src/core/constants.js');
}
const updatedConst = constSrc.replace(gameVerRe, `$1${nextVersion}$3`);
fs.writeFileSync(constPath, updatedConst, 'utf8');

console.log(`Synced version: ${prevVersion} -> ${nextVersion}`);
console.log('  - package.json');
console.log('  - package-lock.json');
console.log('  - cloudfunctions/gameApi/package.json');
console.log('  - minigame/src/core/constants.js (GAME_VERSION)');
console.log('Reminder: Update AGENTS.md / docs/releases/ only when entering a new release milestone.');
