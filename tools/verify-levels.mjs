import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_PALETTE, DIRS, DV, LEVEL_PACK_FILES, MAX_GRID_DIM } from '../minigame/src/core/constants.js';
import { compileLevel, countStanding, isSolvableWithin, simulatePush } from '../minigame/src/core/simulator.js';
import { auditLevelPackDedup } from './lib/level-dedup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @type {any[]} */
const levels = [];
for (const rel of LEVEL_PACK_FILES) {
  const full = path.join(ROOT, 'minigame', rel);
  const pack = JSON.parse(fs.readFileSync(full, 'utf8'));
  if (!Array.isArray(pack) || pack.length === 0) {
    throw new Error(`Invalid or empty level pack: ${rel}`);
  }
  levels.push(...pack);
}

if (levels.length !== 100) {
  throw new Error(`Expected 100 levels across ${LEVEL_PACK_FILES.length} packs, found ${levels.length}`);
}

for (let idx = 0; idx < levels.length; idx++) {
  const def = levels[idx];
  const expectedId = idx + 1;
  if (def.levelId !== expectedId) {
    throw new Error(`Level ID sequence broken at index ${idx}: got ${def.levelId}, expected ${expectedId}`);
  }
  const lv = compileLevel(def);
  if (lv.W > MAX_GRID_DIM || lv.H > MAX_GRID_DIM || lv.W < 4 || lv.H < 4) {
    throw new Error(`Lv.${def.levelId} dimensions out of bounds: ${lv.W}x${lv.H} (max ${MAX_GRID_DIM}x${MAX_GRID_DIM})`);
  }

  // Validate palette colors, special tile bounds, zero heavy K outer-border ring & zero 1-cell islands
  const seen = new Uint8Array(lv.W * lv.H);
  let spec = 0;
  let turns = 0;
  let splits = 0;
  let heavies = 0;
  let bridges = 0;
  let borderCells = 0;
  let borderDarkK = 0;
  for (let i = 0; i < lv.W * lv.H; i++) {
    if (!lv.present[i]) continue;
    const ch = lv.colors[i];
    if (!ch || !ART_PALETTE[ch]) {
      throw new Error(`Lv.${def.levelId} invalid palette color "${ch}"`);
    }
    const tp = lv.types[i];
    if (tp && tp !== '.') {
      spec++;
      if (tp === '+') splits++;
      else if (tp === '2') heavies++;
      else if (tp === '=') bridges++;
      else if (tp === '^' || tp === '>' || tp === 'v' || tp === '<') turns++;
      else throw new Error(`Lv.${def.levelId} invalid tile type "${tp}"`);
    }
    const cy = Math.floor(i / lv.W);
    const cx = i % lv.W;
    let isOuter = false;
    for (const d of DIRS) {
      const ny = cy + DV[d][0];
      const nx = cx + DV[d][1];
      if (ny < 0 || nx < 0 || ny >= lv.H || nx >= lv.W || !lv.present[ny * lv.W + nx]) {
        isOuter = true;
        break;
      }
    }
    if (isOuter) {
      borderCells++;
      if (ch === 'K') borderDarkK++;
    }
    if (!seen[i]) {
      const q = [i];
      seen[i] = 1;
      for (let qi = 0; qi < q.length; qi++) {
        const u = q[qi];
        const y = Math.floor(u / lv.W);
        const x = u % lv.W;
        for (const d of DIRS) {
          const ny = y + DV[d][0];
          const nx = x + DV[d][1];
          if (ny < 0 || nx < 0 || ny >= lv.H || nx >= lv.W) continue;
          const ni = ny * lv.W + nx;
          if (lv.present[ni] && !seen[ni]) {
            seen[ni] = 1;
            q.push(ni);
          }
        }
      }
      if (q.length === 1) {
        throw new Error(`Lv.${def.levelId} contains isolated 1-cell island`);
      }
    }
  }
  if (borderCells > 0 && borderDarkK / borderCells > 0.40) {
    throw new Error(
      `Lv.${def.levelId} has heavy K outer border (${borderDarkK}/${borderCells} = ${(100 * borderDarkK / borderCells).toFixed(1)}% > 40%); ` +
      'keep pixel art borderless because renderer already draws thin #3b2216 contour'
    );
  }
  if (def.hdArt !== undefined) {
    throw new Error(`Lv.${def.levelId} contains retired legacy hdArt field (use pure 1x1 art only)`);
  }

  const pSpec = spec / (lv.total + bridges);
  if (pSpec < 0.08 || pSpec > 0.30 || turns < 1 || splits < 1) {
    throw new Error(`Lv.${def.levelId} special ratio violation: ${(pSpec * 100).toFixed(1)}% (T${turns}/S${splits}/H${heavies}/B${bridges})`);
  }

  // Replay sol & assert 100% clear + min coverage
  if (def.sol.length !== def.limit) {
    throw new Error(`Lv.${def.levelId} sol.length (${def.sol.length}) !== limit (${def.limit})`);
  }
  let fallen = new Uint8Array(lv.W * lv.H);
  const sizes = [];
  for (let stepIdx = 0; stepIdx < def.sol.length; stepIdx++) {
    const [y, x, dir] = def.sol[stepIdx];
    if (y < 0 || x < 0 || y >= lv.H || x >= lv.W) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] out of bounds: (${y},${x})`);
    }
    const cellIdx = y * lv.W + x;
    if (!lv.present[cellIdx] || fallen[cellIdx] === 1) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] targets empty or already-fallen cell (${y},${x})`);
    }
    const tp = lv.types[cellIdx];
    if (tp === '=') {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] targets unpushable bridge cell (${y},${x})`);
    }
    if (!DIRS.includes(dir)) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] has invalid dir "${dir}"`);
    }
    if ((tp === '^' || tp === '>' || tp === 'v' || tp === '<') && dir !== tp) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] dir "${dir}" mismatches turn domino "${tp}" at (${y},${x})`);
    }
    const r = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, dir);
    fallen = r.nextFallen;
    const fell = r.events.filter(ev => !ev.kind || ev.kind === 'fall').length;
    sizes.push(fell);
  }
  if (countStanding(lv.present, fallen, lv.types) !== 0) {
    throw new Error(`Lv.${def.levelId} standard sol does not clear all dominoes`);
  }
  const minSz = Math.min(...sizes);
  if (minSz < Math.max(3, Math.floor(lv.total * 0.10))) {
    throw new Error(`Lv.${def.levelId} min push coverage too small: ${minSz}/${lv.total}`);
  }
  if (def.tier === '爽' && Math.max(...sizes) / lv.total < 0.60) {
    throw new Error(`Lv.${def.levelId} reward level max push < 60%`);
  }

  // Exact BFS tightness proof: limit - 1 must be strictly unsolvable
  if (def.limit > 1) {
    const tight = isSolvableWithin(lv, new Uint8Array(lv.W * lv.H), def.limit - 1);
    if (tight !== false) {
      throw new Error(`Lv.${def.levelId} failed tightness proof: solvable in ${def.limit - 1} pushes!`);
    }
  }
  const mechTag = (heavies || bridges) ? `, H${heavies}/B${bridges}` : '';
  console.log(`  OK Lv.${String(def.levelId).padStart(2, '0')} [${def.tier}] ${def.name} (${lv.W}x${lv.H}, n=${lv.total}, L=${def.limit}${mechTag}, ${sizes.join('+')}, L-1 proven unsolvable)`);
}

// Recognizability lint (NON-BLOCKING warnings only — never fails the build).
// At <=16x16 a painting reads through silhouette + clear value steps between parts, so flag:
//   1) palette bloat (> LINT_MAX_COLORS distinct colors),
//   2) low-contrast seams: share of adjacent different-color pairs whose Rec.601 luma differs < 0.06
//      (parts that melt together), above LINT_MAX_LOW_SEAM_RATIO,
//   3) single-cell speckle: share of cells with no same-color 4-neighbor (noisy dithering), above
//      LINT_MAX_SPECKLE_RATIO.
// Thresholds calibrated so the hand-redrawn readability batch (Lv.14/33/36/48/82/90/92/96) passes clean.
const LINT_MAX_COLORS = 7;
const LINT_LOW_SEAM_LUMA = 0.06;
const LINT_MAX_LOW_SEAM_RATIO = 0.10;
const LINT_MAX_SPECKLE_RATIO = 0.12;
/** @type {Record<string, number>} */
const lumaOf = {};
for (const [code, hex] of Object.entries(ART_PALETTE)) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  lumaOf[code] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
const lintCounts = { colors: 0, lowSeam: 0, speckle: 0, flagged: 0 };
for (const def of levels) {
  const art = def.art;
  const H = art.length;
  const W = art[0].length;
  const palette = new Set();
  let cells = 0;
  let pairs = 0;
  let lowPairs = 0;
  let speckles = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = art[y][x];
      if (ch === '.') continue;
      cells++;
      palette.add(ch);
      let hasSame = false;
      for (const d of DIRS) {
        const ny = y + DV[d][0];
        const nx = x + DV[d][1];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W && art[ny][nx] === ch) hasSame = true;
      }
      if (!hasSame) speckles++;
      for (const [ny, nx] of [[y, x + 1], [y + 1, x]]) {
        if (ny >= H || nx >= W) continue;
        const other = art[ny][nx];
        if (other === '.' || other === ch) continue;
        pairs++;
        if (Math.abs((lumaOf[ch] ?? 0) - (lumaOf[other] ?? 0)) < LINT_LOW_SEAM_LUMA) lowPairs++;
      }
    }
  }
  const lowRatio = pairs > 0 ? lowPairs / pairs : 0;
  const speckRatio = cells > 0 ? speckles / cells : 0;
  const issues = [];
  if (palette.size > LINT_MAX_COLORS) { issues.push(`colors=${palette.size}>${LINT_MAX_COLORS}`); lintCounts.colors++; }
  if (lowRatio > LINT_MAX_LOW_SEAM_RATIO) {
    issues.push(`low-contrast seams=${(lowRatio * 100).toFixed(1)}%>${LINT_MAX_LOW_SEAM_RATIO * 100}%`);
    lintCounts.lowSeam++;
  }
  if (speckRatio > LINT_MAX_SPECKLE_RATIO) {
    issues.push(`speckle=${(speckRatio * 100).toFixed(1)}%>${LINT_MAX_SPECKLE_RATIO * 100}%`);
    lintCounts.speckle++;
  }
  if (issues.length > 0) {
    lintCounts.flagged++;
    console.log(`  WARN [readability] Lv.${String(def.levelId).padStart(2, '0')} ${def.name}: ${issues.join(', ')}`);
  }
}
console.log(
  `RECOGNIZABILITY LINT (non-blocking): ${lintCounts.flagged}/${levels.length} levels flagged ` +
  `(colors>${LINT_MAX_COLORS}: ${lintCounts.colors}, low-contrast seams>${LINT_MAX_LOW_SEAM_RATIO * 100}%: ${lintCounts.lowSeam}, ` +
  `speckle>${LINT_MAX_SPECKLE_RATIO * 100}%: ${lintCounts.speckle})`
);

// Cross-level deduplication & rotation gate (D4 canonical art/layout/solution + fuzzy IoU + rotation)
const dedup = auditLevelPackDedup(levels, { rotationEnforceFromId: 21 });
if (!dedup.ok) {
  throw new Error(`Level deduplication/rotation gate failed:\n  - ${dedup.errors.join('\n  - ')}`);
}
console.log(
  `DEDUP GATE PASSED: ${dedup.stats.totalChecked} levels unique ` +
  `(maxSil=${(dedup.stats.maxSilPair.sil * 100).toFixed(1)}% Lv.${dedup.stats.maxSilPair.a}/Lv.${dedup.stats.maxSilPair.b}, ` +
  `maxCol=${(dedup.stats.maxColPair.col * 100).toFixed(1)}% Lv.${dedup.stats.maxColPair.a}/Lv.${dedup.stats.maxColPair.b}, ` +
  `Lv.21-${levels.length} rotation 100% clean)`
);
console.log(`ALL ${levels.length} LEVELS VERIFIED (L3 GATE PASSED)`);
