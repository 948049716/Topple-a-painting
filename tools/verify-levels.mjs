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
      else turns++;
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

  // Validate required 2x2 hdArt sub-pixel grid strictly matches present domino mask
  if (def.hdArt !== undefined) {
    if (!Array.isArray(def.hdArt) || def.hdArt.length !== lv.H * 2) {
      throw new Error(`Lv.${def.levelId} hdArt height mismatch: expected ${lv.H * 2}`);
    }
    for (let hy = 0; hy < lv.H * 2; hy++) {
      if (typeof def.hdArt[hy] !== 'string' || def.hdArt[hy].length !== lv.W * 2) {
        throw new Error(`Lv.${def.levelId} hdArt row ${hy} width mismatch: expected ${lv.W * 2}`);
      }
    }
    for (let by = 0; by < lv.H; by++) {
      for (let bx = 0; bx < lv.W; bx++) {
        const hasDomino = Boolean(lv.present[by * lv.W + bx]);
        let filled = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const ch = def.hdArt[by * 2 + dy][bx * 2 + dx];
            if (ch !== '.') {
              if (!ART_PALETTE[ch]) {
                throw new Error(`Lv.${def.levelId} hdArt invalid palette color "${ch}"`);
              }
              if (!hasDomino) {
                throw new Error(`Lv.${def.levelId} hdArt pixel (${by * 2 + dy},${bx * 2 + dx}) outside domino mask`);
              }
              filled++;
            }
          }
        }
        if (hasDomino && filled === 0) {
          throw new Error(`Lv.${def.levelId} hdArt domino (${by},${bx}) has 0 filled sub-pixels`);
        }
      }
    }
  }

  const pSpec = spec / lv.total;
  if (pSpec < 0.08 || pSpec > 0.30 || turns < 1 || splits < 1) {
    throw new Error(`Lv.${def.levelId} special ratio violation: ${(pSpec * 100).toFixed(1)}% (T${turns}/S${splits})`);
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
    if (!lv.present[cellIdx] || fallen[cellIdx]) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] targets empty or already-fallen cell (${y},${x})`);
    }
    if (!DIRS.includes(dir)) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] has invalid dir "${dir}"`);
    }
    const tp = lv.types[cellIdx];
    if (tp && tp !== '.' && tp !== '+' && dir !== tp) {
      throw new Error(`Lv.${def.levelId} sol[${stepIdx}] dir "${dir}" mismatches turn domino "${tp}" at (${y},${x})`);
    }
    const r = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, dir);
    fallen = r.nextFallen;
    sizes.push(r.events.length);
  }
  if (countStanding(lv.present, fallen) !== 0) {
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
  const hdTag = lv.hdScale === 2 ? `, hd=${lv.hdW}x${lv.hdH}` : '';
  console.log(`  OK Lv.${String(def.levelId).padStart(2, '0')} [${def.tier}] ${def.name} (${lv.W}x${lv.H}${hdTag}, n=${lv.total}, L=${def.limit}, ${sizes.join('+')}, L-1 proven unsolvable)`);
}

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
