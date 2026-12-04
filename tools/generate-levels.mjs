#!/usr/bin/env node
// @ts-check
/**
 * Deterministic offline level generator for 《推出一幅画》 (Lv.21–50 & future packs).
 *
 * Implements:
 * - docs/02 §2.1 four-tier quantitative difficulty model (L, O, S, P_spec, C_max/C_min, chain depth);
 * - docs/02 §6.1 forward-cascade tile placement weights (`f`/`l`/`r` neighbor states);
 * - docs/04 §5 exact BFS minimum-push tightness proof (`limit - 1` strictly unsolvable);
 * - Cross-level D4 canonical deduplication & theme/color rotation checks (`tools/lib/level-dedup.mjs`);
 * - 2x2 HD sub-pixel art upscaling with convex corner beveling & directional shading.
 *
 * Usage:
 *   node tools/generate-levels.mjs                 # Generate levels_021_050.json & levels_051_100.json
 *   node tools/generate-levels.mjs --pack=051_100  # Generate only levels_051_100.json (using Lv.1-50 corpus)
 *   node tools/generate-levels.mjs --report        # Also print full difficulty metrics (O, S, chain depth)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_PALETTE, DIRS, DV } from '../minigame/src/core/constants.js';
import {
  compileLevel,
  countStanding,
  countStandingComponents,
  isSolvableWithin,
  listLegalPushes,
  simulatePush,
  turnLeft,
  turnRight
} from '../minigame/src/core/simulator.js';
import { LEVEL_SOURCES as LEVEL_SOURCES_021_050 } from '../design/levels/levels_021_050.src.mjs';
import { LEVEL_SOURCES as LEVEL_SOURCES_051_100 } from '../design/levels/levels_051_100.src.mjs';
import { checkCandidateAgainstCorpus, computeLevelFingerprint } from './lib/level-dedup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_PACK_FILE = path.join(ROOT, 'minigame/levels/levels_001_020.json');
const GENERATED_PACKS = [
  {
    key: '021_050',
    label: 'Lv.21-50',
    sources: LEVEL_SOURCES_021_050,
    outFile: path.join(ROOT, 'minigame/levels/levels_021_050.json')
  },
  {
    key: '051_100',
    label: 'Lv.51-100',
    sources: LEVEL_SOURCES_051_100,
    outFile: path.join(ROOT, 'minigame/levels/levels_051_100.json')
  }
];
const REPORT_MODE = process.argv.includes('--report');
const PACK_ARG = (process.argv.find(a => a.startsWith('--pack=')) || '').slice('--pack='.length);

/**
 * Deterministic Mulberry32 PRNG.
 * @param {number} seed
 */
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate all permutations of [0 .. n-1].
 * @param {number} n
 * @returns {number[][]}
 */
function permutations(n) {
  if (n <= 1) return [[0]];
  /** @type {number[][]} */
  const res = [];
  const arr = Array.from({ length: n }, (_, i) => i);
  /** @param {number} k */
  const gen = k => {
    if (k === n) { res.push([...arr]); return; }
    for (let i = k; i < n; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      gen(k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  gen(0);
  return res;
}

/**
 * Compute Order Dependency `O` (fraction of L! permutations of `sol` that fail to clear 100%).
 * @param {import('../types/domain.d.ts').CompiledLevel} lv
 */
export function computeOrderDependency(lv) {
  const sol = lv.def.sol;
  const L = sol.length;
  if (L <= 1) return 0;
  const perms = permutations(L);
  let failed = 0;
  for (const perm of perms) {
    let fallen = new Uint8Array(lv.W * lv.H);
    let ok = true;
    for (const idx of perm) {
      const [y, x, dir] = sol[idx];
      const ci = y * lv.W + x;
      if (!lv.present[ci] || fallen[ci]) { ok = false; break; }
      fallen = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, dir).nextFallen;
    }
    if (!ok || countStanding(lv.present, fallen) !== 0) failed++;
  }
  return failed / perms.length;
}

/**
 * Compute First-Push Tolerance `S`: fraction of legal opening pushes that admit an (L-1)-push completion.
 * @param {import('../types/domain.d.ts').CompiledLevel} lv
 */
export function computeFirstPushTolerance(lv) {
  const L = lv.def.limit;
  const empty = new Uint8Array(lv.W * lv.H);
  const pushes = listLegalPushes(lv.H, lv.W, lv.present, lv.types, empty);
  if (pushes.length === 0) return 0;
  /** @type {Map<string, boolean>} */
  const cache = new Map();
  let winning = 0;
  for (const [y, x, d] of pushes) {
    const { nextFallen } = simulatePush(lv.H, lv.W, lv.present, lv.types, empty, y, x, d);
    if (countStanding(lv.present, nextFallen) === 0) {
      winning++;
      continue;
    }
    if (L <= 1) continue;
    if (countStandingComponents(lv.H, lv.W, lv.present, nextFallen, L - 1) > L - 1) continue;
    const key = nextFallen.join('');
    let ok = cache.get(key);
    if (ok === undefined) {
      ok = isSolvableWithin(lv, nextFallen, L - 1, 200000) === true;
      cache.set(key, ok);
    }
    if (ok) winning++;
  }
  return winning / pushes.length;
}

/**
 * Tier profile thresholds (docs/02 §2.1 & verify-levels.mjs hard gates).
 * @param {'易' | '中' | '难' | '爽'} tier
 * @param {number} limit
 */
function getTierProfile(tier, limit) {
  if (tier === '爽') {
    return {
      minSpec: 0.08, maxSpec: 0.30,
      minCov: 0.12,
      minMaxCov: limit === 1 ? 1.0 : 0.60,
      minChainLayer: 12,
      minOrderDep: 0.0, maxOrderDep: 0.50,
      easyWeights: true
    };
  }
  if (tier === '易') {
    return {
      minSpec: 0.08, maxSpec: 0.30,
      minCov: 0.15,
      minMaxCov: 0.0,
      minChainLayer: 4,
      minOrderDep: 0.0, maxOrderDep: 0.50,
      easyWeights: true
    };
  }
  if (tier === '中') {
    return {
      minSpec: 0.08, maxSpec: 0.30,
      minCov: 0.12,
      minMaxCov: 0.0,
      minChainLayer: 5,
      minOrderDep: 0.16, maxOrderDep: 0.85,
      easyWeights: false
    };
  }
  // '难'
  return {
    minSpec: 0.08, maxSpec: 0.30,
    minCov: 0.10,
    minMaxCov: 0.0,
    minChainLayer: 5,
    minOrderDep: 0.50, maxOrderDep: 1.0,
    easyWeights: false
  };
}

/**
 * Construct one candidate `(types, sol)` using forward-cascade parallel sweeps + pocket hooking
 * + redundant-special pruning so boards feature crisp straight runs (like Lv.1–20) with authentic
 * 10%–28% special-tile density.
 * @param {{ levelId: number; tier: '易' | '中' | '难' | '爽'; limit: number; art: string[] }} src
 * @param {number} seed
 */
function buildCandidate(src, seed) {
  const rng = createRng(seed);
  const H = src.art.length;
  const W = src.art[0].length;
  const n = H * W;
  const present = new Uint8Array(n);
  let total = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (src.art[y][x] !== '.') {
        present[y * W + x] = 1;
        total++;
      }
    }
  }

  /** @type {(string | null)[]} */
  const types = new Array(n).fill(null);
  const fallen = new Uint8Array(n);
  /** @type {[number, number, import('../types/domain.d.ts').Dir][]} */
  const sol = [];

  const profile = getTierProfile(src.tier, src.limit);
  const L = src.limit;

  /** @param {number} y @param {number} x @param {import('../types/domain.d.ts').Dir} d */
  const stepStanding = (y, x, d) => {
    const [dy, dx] = DV[d];
    const ny = y + dy;
    const nx = x + dx;
    if (ny < 0 || nx < 0 || ny >= H || nx >= W) return -1;
    const ni = ny * W + nx;
    return (present[ni] && !fallen[ni]) ? ni : -1;
  };

  /** @param {number} idx */
  const standingDegree = idx => {
    const y = (idx / W) | 0;
    const x = idx - y * W;
    let deg = 0;
    for (const d of DIRS) if (stepStanding(y, x, d) >= 0) deg++;
    return deg;
  };

  // Randomized soft push share caps so L pushes naturally partition the painting
  const caps = [];
  if (L === 1) {
    caps.push(total);
  } else if (src.tier === '爽' && L === 2) {
    caps.push(Math.round(total * (0.64 + rng() * 0.18)), total);
  } else if (L === 2) {
    caps.push(Math.round(total * (0.44 + rng() * 0.32)), total);
  } else if (L === 3) {
    caps.push(
      Math.round(total * (0.26 + rng() * 0.22)),
      Math.round(total * (0.24 + rng() * 0.24)),
      total
    );
  } else {
    // L === 4
    caps.push(
      Math.round(total * (0.20 + rng() * 0.16)),
      Math.round(total * (0.18 + rng() * 0.18)),
      Math.round(total * (0.18 + rng() * 0.18)),
      total
    );
  }

  // Varying style knobs per seed (spine-heavy vs balanced) for rich structural diversity
  const easy = profile.easyWeights;
  const splitBase = (easy ? 0.14 : 0.09) + rng() * 0.10;
  const turnOpenBase = (easy ? 0.06 : 0.10) + rng() * 0.08;
  const wallTurnProb = 0.22 + rng() * 0.36;
  const wallSplitProb = (easy ? 0.48 : 0.36) + rng() * 0.22;

  for (let p = 0; p < L; p++) {
    const isLast = p === L - 1;
    const pushesLeftAfter = L - 1 - p;

    const starts = [];
    for (let i = 0; i < n; i++) {
      if (!present[i] || fallen[i]) continue;
      const y = (i / W) | 0;
      const x = i - y * W;
      const deg = standingDegree(i);
      for (const d of DIRS) {
        if (stepStanding(y, x, d) >= 0) {
          const w = deg <= 2 ? 3 : 1;
          starts.push({ i, y, x, d, w });
        }
      }
    }
    if (starts.length === 0) return null;

    let totalW = 0;
    for (const st of starts) totalW += st.w;
    let pick = rng() * totalW;
    let chosen = starts[0];
    for (const st of starts) {
      pick -= st.w;
      if (pick <= 0) { chosen = st; break; }
    }

    const softCap = caps[p];
    /** @type {[number, number, import('../types/domain.d.ts').Dir, boolean][]} */
    const queue = [[chosen.y, chosen.x, chosen.d, rng() < 0.55]];
    /** @type {Map<number, import('../types/domain.d.ts').Dir>} */
    const arrivalDir = new Map();
    const visitedInPush = [];
    let pushFallen = 0;
    /** @type {import('../types/domain.d.ts').Dir} */
    let startDir = chosen.d;

    /**
     * Expand from current `queue` index `startQi`, assigning tile types to newly visited cells.
     * @param {number} startQi
     * @param {boolean} aggressive
     */
    const drainQueue = (startQi, aggressive) => {
      for (let qi = startQi; qi < queue.length; qi++) {
        const [y, x, d, onSpine] = queue[qi];
        const idx = y * W + x;
        if (!present[idx] || fallen[idx]) continue;

        fallen[idx] = 1;
        arrivalDir.set(idx, d);
        visitedInPush.push(idx);
        pushFallen++;

        const dL = turnLeft(d);
        const dR = turnRight(d);
        const hasF = stepStanding(y, x, d) >= 0;
        const hasL = stepStanding(y, x, dL) >= 0;
        const hasR = stepStanding(y, x, dR) >= 0;
        const overCap = !isLast && pushFallen >= softCap;

        /** @type {string} */
        let tile = '.';

        if (overCap) {
          tile = '.';
        } else if (hasF && hasL && hasR) {
          const pS = onSpine ? 0.65 : (aggressive ? splitBase + 0.12 : splitBase);
          const pT = onSpine ? 0.04 : turnOpenBase * 0.7;
          const r = rng();
          if (r < pS) tile = '+';
          else if (r < pS + pT) tile = rng() < 0.5 ? dL : dR;
        } else if (hasF && (hasL || hasR)) {
          const sideDir = hasL ? dL : dR;
          const pS = onSpine ? 0.55 : (aggressive ? splitBase + 0.10 : splitBase * 0.65);
          const pT = onSpine ? 0.05 : turnOpenBase;
          const r = rng();
          if (r < pS) tile = '+';
          else if (r < pS + pT) tile = sideDir;
        } else if (!hasF && hasL && hasR) {
          const r = rng();
          if (r < (aggressive ? wallSplitProb + 0.15 : wallSplitProb)) tile = '+';
          else if (r < (aggressive ? 0.90 : wallSplitProb + 0.28)) tile = rng() < 0.5 ? dL : dR;
        } else if (!hasF && (hasL || hasR)) {
          if (rng() < (aggressive ? 0.55 : wallTurnProb)) {
            tile = hasL ? dL : dR;
          }
        }

        if (qi === 0 && startQi === 0 && tile !== '.' && tile !== '+') {
          startDir = /** @type {import('../types/domain.d.ts').Dir} */ (tile);
        }

        types[idx] = tile;

        /** @type {[import('../types/domain.d.ts').Dir, boolean][]} */
        const emits = tile === '+'
          ? [[d, onSpine], [dL, false], [dR, false]]
          : [[tile === '.' ? d : /** @type {import('../types/domain.d.ts').Dir} */ (tile), onSpine && tile === '.']];

        for (const [e, nextSpine] of emits) {
          const [dy, dx] = DV[e];
          const ny = y + dy;
          const nx = x + dx;
          if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
            const ni = ny * W + nx;
            if (present[ni] && !fallen[ni]) {
              queue.push([ny, nx, e, nextSpine]);
            }
          }
        }
      }
    };

    drainQueue(0, isLast);

    // For the final push (or L=1), hook any remaining standing pockets by upgrading an adjacent
    // visited cell in this push to '+' (or a turn tile), preferring hooks with long straight reach.
    if (isLast) {
      /** @param {number} sy @param {number} sx @param {import('../types/domain.d.ts').Dir} dir */
      const rayReach = (sy, sx, dir) => {
        const [dy, dx] = DV[dir];
        let cy = sy + dy;
        let cx = sx + dx;
        let len = 0;
        while (cy >= 0 && cx >= 0 && cy < H && cx < W) {
          const ci = cy * W + cx;
          if (!present[ci] || fallen[ci]) break;
          len++;
          cy += dy;
          cx += dx;
        }
        return len;
      };

      let guard = 0;
      while (countStanding(present, fallen) > 0 && guard < 36) {
        guard++;
        const hooks = [];
        for (const vi of visitedInPush) {
          const vy = (vi / W) | 0;
          const vx = vi - vy * W;
          const arrD = arrivalDir.get(vi);
          if (!arrD) continue;
          const dL = turnLeft(arrD);
          const dR = turnRight(arrD);
          const curTp = types[vi];
          for (const d of DIRS) {
            const ni = stepStanding(vy, vx, d);
            if (ni < 0) continue;
            const reach = rayReach(vy, vx, d);
            const rWeight = reach * reach;
            if ((d === dL || d === dR || d === arrD) && curTp !== '+') {
              hooks.push({ vi, ni, newTp: '+', emitDir: d, weight: (curTp === '.' ? 3 : 2) * rWeight });
            }
            if (curTp === '.' && d !== arrD) {
              hooks.push({ vi, ni, newTp: d, emitDir: d, weight: 2 * rWeight });
            }
          }
        }
        if (hooks.length === 0) break;

        let hw = 0;
        for (const h of hooks) hw += h.weight;
        let hp = rng() * hw;
        let hk = hooks[0];
        for (const h of hooks) {
          hp -= h.weight;
          if (hp <= 0) { hk = h; break; }
        }

        types[hk.vi] = hk.newTp;
        if (hk.vi === chosen.i && hk.newTp !== '+') {
          startDir = /** @type {import('../types/domain.d.ts').Dir} */ (hk.newTp);
        }
        const ny = (hk.ni / W) | 0;
        const nx = hk.ni - ny * W;
        const qStart = queue.length;
        queue.push([ny, nx, hk.emitDir, true]);
        drainQueue(qStart, true);
      }
    }

    sol.push([chosen.y, chosen.x, startDir]);

    if (!isLast) {
      const rem = countStanding(present, fallen);
      if (rem === 0) return null;
      if (countStandingComponents(H, W, present, fallen, pushesLeftAfter) > pushesLeftAfter) {
        return null;
      }
    }
  }

  if (countStanding(present, fallen) !== 0) return null;

  /** @type {(import('../types/domain.d.ts').DominoCellType)[]} */
  const typeArr = types.map((t, i) => (present[i] ? /** @type {any} */ (t || '.') : null));

  const replay = arr => {
    let f = new Uint8Array(n);
    const sizes = [];
    let maxLayer = 0;
    for (let k = 0; k < sol.length; k++) {
      const [y, x, rawDir] = sol[k];
      const ci = y * W + x;
      if (!present[ci] || f[ci]) return null;
      const tp = arr[ci];
      const dir = (tp && tp !== '.' && tp !== '+') ? tp : rawDir;
      const r = simulatePush(H, W, present, arr, f, y, x, dir);
      f = r.nextFallen;
      sizes.push(r.events.length);
      if (r.maxLayer > maxLayer) maxLayer = r.maxLayer;
    }
    if (countStanding(present, f) !== 0) return null;
    return { sizes, maxLayer };
  };

  let base = replay(typeArr);
  if (!base) return null;

  // Randomized greedy pruning of redundant special tiles:
  // 1) Try replacing any special tile with '.';
  // 2) If a '+' isn't removable to '.', try simplifying it to a single turn tile only if needed.
  const specIndices = [];
  for (let i = 0; i < n; i++) {
    if (present[i] && typeArr[i] && typeArr[i] !== '.') specIndices.push(i);
  }
  // Fisher-Yates shuffle for diverse minimal puzzles
  for (let i = specIndices.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [specIndices[i], specIndices[j]] = [specIndices[j], specIndices[i]];
  }

  const minReq = Math.max(3, Math.floor(total * profile.minCov));
  for (const i of specIndices) {
    const orig = typeArr[i];
    if (!orig || orig === '.') continue;
    typeArr[i] = '.';
    const check = replay(typeArr);
    if (
      check &&
      Math.min(...check.sizes) >= minReq &&
      (profile.minMaxCov <= 0 || Math.max(...check.sizes) / total >= profile.minMaxCov) &&
      (src.tier !== '爽' || check.maxLayer >= profile.minChainLayer)
    ) {
      base = check;
    } else {
      typeArr[i] = orig;
    }
  }

  let turns = 0;
  let splits = 0;
  for (let i = 0; i < n; i++) {
    if (!present[i]) continue;
    if (typeArr[i] === '+') splits++;
    else if (typeArr[i] && typeArr[i] !== '.') turns++;
  }

  /** @type {[number, number, import('../types/domain.d.ts').Dir][]} */
  const cleanSol = sol.map(([y, x, d]) => {
    const tp = typeArr[y * W + x];
    return [y, x, /** @type {import('../types/domain.d.ts').Dir} */ ((tp && tp !== '.' && tp !== '+') ? tp : d)];
  });

  const pSpec = (turns + splits) / total;
  if (pSpec < profile.minSpec || pSpec > profile.maxSpec || turns < 1 || splits < 1) return null;

  const minSz = Math.min(...base.sizes);
  const maxSz = Math.max(...base.sizes);
  if (minSz < minReq) return null;
  if (profile.minMaxCov > 0 && maxSz / total < profile.minMaxCov) return null;
  if (src.tier === '爽' && base.maxLayer < profile.minChainLayer) return null;

  const typeRows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      row += present[i] ? (typeArr[i] || '.') : ' ';
    }
    typeRows.push(row);
  }

  return {
    types: typeRows,
    sol: cleanSol,
    sizes: base.sizes,
    maxLayer: base.maxLayer,
    turns,
    splits,
    pSpec,
    total
  };
}

/**
 * Palette highlight / shade ramps for 2x2 HD sub-pixel art synthesis (24-color ART_PALETTE).
 * @type {Record<string, { hi: string; mid: string; lo: string; deep: string }>}
 */
const SHADE_RAMP = {
  R: { hi: 'h', mid: 'R', lo: 'c', deep: 'r' },
  P: { hi: 'h', mid: 'P', lo: 'P', deep: 'p' },
  O: { hi: 'Y', mid: 'O', lo: 'O', deep: 'o' },
  Y: { hi: 'W', mid: 'Y', lo: 'Y', deep: 'y' },
  G: { hi: 'l', mid: 'G', lo: 'G', deep: 'g' },
  S: { hi: 'S', mid: 'S', lo: 'S', deep: 's' },
  C: { hi: 'W', mid: 'C', lo: 'C', deep: 'T' },
  T: { hi: 'C', mid: 'T', lo: 'T', deep: 'y' },
  B: { hi: 'T', mid: 'B', lo: 'B', deep: 'b' },
  K: { hi: 'N', mid: 'K', lo: 'K', deep: 'K' },
  W: { hi: 'W', mid: 'W', lo: 'W', deep: 'C' },
  V: { hi: 'P', mid: 'V', lo: 'V', deep: 's' },
  N: { hi: 'W', mid: 'N', lo: 'N', deep: 'K' }
};

/**
 * Generate clean, storybook-grade 2x2 HD sub-pixel art strictly aligned to `art` domino mask.
 * - Bevels outer convex staircase corners (producing rounded silhouettes matching Lv.1–20);
 * - Applies warm top-left rim highlights & bottom-right shading using the 24-color palette;
 * - Preserves crisp 1-cell eyes/accents without bleeding or erasing.
 *
 * @param {string[]} art
 * @returns {string[]}
 */
export function synthesizeHdArt(art) {
  const H = art.length;
  const W = art[0].length;
  const hdH = H * 2;
  const hdW = W * 2;
  /** @type {string[][]} */
  const grid = Array.from({ length: hdH }, () => new Array(hdW).fill('.'));

  /** @param {number} y @param {number} x */
  const at = (y, x) => (y >= 0 && x >= 0 && y < H && x < W) ? art[y][x] : '.';
  /** @param {number} y @param {number} x */
  const has = (y, x) => at(y, x) !== '.';

  // Count occurrences of each color so tiny detail accents (eyes, seeds, sparkles) stay crisp
  /** @type {Record<string, number>} */
  const colorCount = {};
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = art[y][x];
      if (ch !== '.') colorCount[ch] = (colorCount[ch] || 0) + 1;
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = art[y][x];
      if (ch === '.') continue;

      const u = has(y - 1, x);
      const d = has(y + 1, x);
      const l = has(y, x - 1);
      const r = has(y, x + 1);
      const ul = has(y - 1, x - 1);
      const ur = has(y - 1, x + 1);
      const dl = has(y + 1, x - 1);
      const dr = has(y + 1, x + 1);

      const sameU = at(y - 1, x) === ch;
      const sameD = at(y + 1, x) === ch;
      const sameL = at(y, x - 1) === ch;
      const sameR = at(y, x + 1) === ch;

      const ramp = SHADE_RAMP[ch] || { hi: ch, mid: ch, lo: ch, deep: ch };
      const isTinyDetail = (colorCount[ch] || 0) <= 4 && (ch === 'K' || ch === 'W' || ch === 'Y' || ch === 'P');
      const isEye = ch === 'K' && (!sameU && !sameD && !sameL && !sameR);

      // Start with 2x2 filled block
      /** @type {string[][]} */
      const sub = [
        [ch, ch],
        [ch, ch]
      ];

      // 1) Subtle directional top-left highlight & bottom-right depth on multi-cell regions
      if (!isTinyDetail && !isEye) {
        // Top-left rim highlight when exposed to light on top or left
        if ((!u && !l) || (!sameU && !sameL && (d || r))) {
          sub[0][0] = ramp.hi;
        } else if (!u && d && (l || r)) {
          sub[0][0] = ch === 'R' ? 'R' : (ch === 'G' || ch === 'P' || ch === 'C' || ch === 'T' ? ramp.hi : ch);
        }

        // Bottom-right depth shading when exposed on bottom or right
        if (!d && !r) {
          sub[1][1] = ramp.deep;
          if (!sameD) sub[1][0] = ramp.lo;
          if (!sameR) sub[0][1] = ramp.lo;
        } else if (!d) {
          sub[1][0] = ramp.lo;
          sub[1][1] = ramp.deep;
        } else if (!r) {
          sub[0][1] = ramp.lo;
          sub[1][1] = ramp.deep;
        } else if (!sameD && !sameR && ch !== 'W' && ch !== 'K') {
          sub[1][1] = ramp.lo;
        }

        // Keep dark K outlines rich without turning bright grey on tiny areas
        if (ch === 'K' && (!u || !l) && (sameD && sameR)) {
          sub[0][0] = 'N';
        } else if (ch === 'K') {
          sub[0][0] = 'K';
          sub[0][1] = 'K';
          sub[1][0] = 'K';
          sub[1][1] = 'K';
        }
      } else if (isEye) {
        // Tiny eye: crisp glint at top-left sub-pixel on bright faces, solid K elsewhere
        sub[0][0] = 'K';
        sub[0][1] = 'K';
        sub[1][0] = 'K';
        sub[1][1] = 'K';
      }

      // 2) Anti-staircase outer corner beveling (only bevel convex outer corner when
      //    adjacent sides are empty and opposite sides have solid body, preserving >= 2 pixels)
      let filled = 4;
      const canBevel = (a, b, diag, oppA, oppB) => !a && !b && !diag && (oppA || oppB) && filled > 2;

      if (canBevel(u, l, ul, d, r)) { sub[0][0] = '.'; filled--; }
      if (canBevel(u, r, ur, d, l)) { sub[0][1] = '.'; filled--; }
      if (canBevel(d, l, dl, u, r)) { sub[1][0] = '.'; filled--; }
      if (canBevel(d, r, dr, u, l)) { sub[1][1] = '.'; filled--; }

      // Validate all chosen codes exist in ART_PALETTE
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const px = sub[dy][dx];
          grid[y * 2 + dy][x * 2 + dx] = (px !== '.' && !ART_PALETTE[px]) ? ch : px;
        }
      }
    }
  }

  return grid.map(r => r.join(''));
}

/**
 * Validate and return handcrafted `hdArt` when provided on a source level,
 * or fall back to procedural `synthesizeHdArt(art)`.
 * @param {number} levelId
 * @param {string[]} art
 * @param {string[] | undefined} handcraftedHdArt
 * @returns {string[]}
 */
function resolveHdArt(levelId, art, handcraftedHdArt) {
  if (!handcraftedHdArt) return synthesizeHdArt(art);
  const H = art.length;
  const W = art[0].length;
  if (!Array.isArray(handcraftedHdArt) || handcraftedHdArt.length !== H * 2) {
    throw new Error(`Lv.${levelId} handcrafted hdArt height mismatch: expected ${H * 2}`);
  }
  for (let hy = 0; hy < H * 2; hy++) {
    if (typeof handcraftedHdArt[hy] !== 'string' || handcraftedHdArt[hy].length !== W * 2) {
      throw new Error(`Lv.${levelId} handcrafted hdArt row ${hy} width mismatch: expected ${W * 2}`);
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const has = art[y][x] !== '.';
      let filled = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const ch = handcraftedHdArt[y * 2 + dy][x * 2 + dx];
          if (ch !== '.') {
            if (!ART_PALETTE[ch]) {
              throw new Error(`Lv.${levelId} handcrafted hdArt invalid palette color "${ch}"`);
            }
            if (!has) {
              throw new Error(`Lv.${levelId} handcrafted hdArt pixel (${y * 2 + dy},${x * 2 + dx}) outside domino mask`);
            }
            filled++;
          }
        }
      }
      if (has && filled === 0) {
        throw new Error(`Lv.${levelId} handcrafted hdArt cell (${y},${x}) has 0 filled sub-pixels`);
      }
    }
  }
  return handcraftedHdArt;
}

/**
 * Search for the highest-quality verified puzzle for one source artwork.
 * @param {{ levelId: number; tier: '易' | '中' | '难' | '爽'; name: string; theme: string; emoji: string; limit: number; seed?: number; art: string[]; hdArt?: string[] }} src
 * @param {ReturnType<typeof computeLevelFingerprint>[]} corpusFps
 */
export function generateOneLevel(src, corpusFps, options = {}) {
  const { checkRotation = true } = options;
  const profile = getTierProfile(src.tier, src.limit);
  const maxAttempts = src.limit >= 4 ? 140000 : 80000;
  const seedBase = src.seed ?? (src.levelId * 100003 + 7919);

  /** @type {{ def: any; score: number; seed: number; O: number; S: number; sizes: number[]; maxLayer: number; turns: number; splits: number } | null} */
  let best = null;
  let verifiedFound = 0;
  const targetPool = src.limit >= 4 ? 2 : (src.limit === 3 ? 5 : 10);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seed = src.seed && attempt === 0 ? src.seed : (seedBase + attempt * 2654435761) >>> 0;
    const cand = buildCandidate(src, seed);
    if (!cand) continue;

    const def = {
      schemaVersion: 1,
      levelId: src.levelId,
      tier: src.tier,
      name: src.name,
      theme: src.theme,
      emoji: src.emoji,
      limit: src.limit,
      art: src.art,
      types: cand.types,
      sol: cand.sol
    };

    const compiled = compileLevel(def);

    // Cheap Order Dependency check before expensive BFS proof
    const O = computeOrderDependency(compiled);
    if (O < profile.minOrderDep || O > profile.maxOrderDep) continue;

    // Fast pre-check for L >= 3: discard if solvable in L - 2 before running depth L - 1
    if (src.limit >= 3) {
      const tooEasy = isSolvableWithin(compiled, new Uint8Array(compiled.W * compiled.H), src.limit - 2, 120000);
      if (tooEasy !== false) continue;
    }

    // Exact tightness proof: L - 1 MUST be strictly unsolvable (=== false)
    if (src.limit > 1) {
      const tight = isSolvableWithin(compiled, new Uint8Array(compiled.W * compiled.H), src.limit - 1, 400000);
      if (tight !== false) continue;
    }

    // Cross-level dedup check (layout + solution canonical fingerprint)
    const dedup = checkCandidateAgainstCorpus(def, corpusFps, { checkRotation });
    if (!dedup.ok) continue;

    // Score candidate quality (balanced pushes, chain depth, order dep, first-push feel)
    const S = src.limit <= 3 ? computeFirstPushTolerance(compiled) : -1;
    let score = 0;
    if (src.tier === '爽') {
      const maxRatio = Math.max(...cand.sizes) / cand.total;
      score = maxRatio * 55 + Math.min(28, cand.maxLayer) * 2.2 - O * 40 + (S >= 0 ? Math.min(S, 0.35) * 60 : 0) - cand.pSpec * 30;
    } else if (src.tier === '难') {
      const idealS = S >= 0 ? (S >= 0.01 && S <= 0.12 ? 25 : -Math.abs(S - 0.05) * 40) : 10;
      score = O * 45 + cand.maxLayer * 0.8 + idealS - Math.abs(cand.pSpec - 0.22) * 35;
    } else if (src.tier === '中') {
      const idealO = 30 - Math.abs(O - 0.40) * 50;
      const idealS = S >= 0 ? (S >= 0.04 && S <= 0.20 ? 25 : -Math.abs(S - 0.10) * 30) : 10;
      score = idealO + idealS + cand.maxLayer * 0.7 - Math.abs(cand.pSpec - 0.21) * 30;
    } else {
      // '易'
      const idealS = S >= 0 ? Math.min(S, 0.35) * 90 : 10;
      score = idealS - O * 50 + cand.maxLayer * 0.5 - cand.pSpec * 40;
    }

    verifiedFound++;
    if (!best || score > best.score) {
      best = {
        def: { ...def, hdArt: resolveHdArt(src.levelId, src.art, src.hdArt) },
        score,
        seed,
        O,
        S,
        sizes: cand.sizes,
        maxLayer: cand.maxLayer,
        turns: cand.turns,
        splits: cand.splits
      };
    }

    if (src.seed && attempt === 0) break;
    if (verifiedFound >= targetPool) break;
  }

  if (!best) {
    throw new Error(`Failed to generate valid level for Lv.${src.levelId} (${src.name}, tier=${src.tier}, L=${src.limit})`);
  }
  return best;
}

function main() {
  if (!process.argv.includes('--force-overwrite-all')) {
    console.error(
      'ERROR: tools/generate-levels.mjs overwrites entire level packs (wiping hand-tuned heavy/bridge tiles, ' +
      '3-push solutions & redrawn seeds).\n' +
      'To regenerate specific levels safely, use:\n' +
      '  npm run regen:levels -- --ids=<id1,id2>\n' +
      'Only pass --force-overwrite-all if you explicitly intend to rebuild all packs from scratch.'
    );
    process.exit(1);
  }
  const baseLevels = JSON.parse(fs.readFileSync(BASE_PACK_FILE, 'utf8'));
  const corpusFps = baseLevels.map(computeLevelFingerprint);

  for (const pack of GENERATED_PACKS) {
    if (PACK_ARG && pack.key !== PACK_ARG) {
      if (fs.existsSync(pack.outFile)) {
        const existing = JSON.parse(fs.readFileSync(pack.outFile, 'utf8'));
        for (const d of existing) corpusFps.push(computeLevelFingerprint(d));
      }
      continue;
    }

    const generated = [];
    const t0 = Date.now();
    for (const src of pack.sources) {
      const tLv = Date.now();
      const res = generateOneLevel(src, corpusFps);
      corpusFps.push(computeLevelFingerprint(res.def));
      generated.push(res.def);

      const ms = Date.now() - tLv;
      const sStr = res.S >= 0 ? `${(res.S * 100).toFixed(1)}%` : 'n/a';
      const line = `  GEN Lv.${String(src.levelId).padStart(3, '0')} [${src.tier}] ${src.name.padEnd(4, '　')} ` +
        `(${src.art[0].length}x${src.art.length}, n=${res.sizes.reduce((a, b) => a + b, 0)}, L=${src.limit}, ` +
        `T${res.turns}/S${res.splits}, ${res.sizes.join('+')}, depth=${res.maxLayer}, ` +
        `O=${(res.O * 100).toFixed(0)}%, S=${sStr}, seed=${res.seed}, ${ms}ms)`;
      console.log(line);
    }

    // Write compact one-level-per-line JSON matching levels_001_020.json style
    const jsonText = '[\n' + generated.map(d => '  ' + JSON.stringify(d)).join(',\n') + '\n]\n';
    fs.writeFileSync(pack.outFile, jsonText, 'utf8');
    console.log(`\nWrote ${generated.length} levels to ${path.relative(ROOT, pack.outFile)} (${(jsonText.length / 1024).toFixed(1)} KB) in ${((Date.now() - t0) / 1000).toFixed(2)}s`);

    if (REPORT_MODE) {
      const totalDominoes = generated.reduce((acc, d) => acc + d.art.join('').replace(/\./g, '').length, 0);
      const maxSingle = Math.max(...generated.map(d => {
        const lv = compileLevel(d);
        let f = new Uint8Array(lv.W * lv.H);
        let m = 0;
        for (const [y, x, dir] of d.sol) {
          const r = simulatePush(lv.H, lv.W, lv.present, lv.types, f, y, x, dir);
          f = r.nextFallen;
          if (r.events.length > m) m = r.events.length;
        }
        return m;
      }));
      console.log(`Report: ${pack.label} total dominoes=${totalDominoes}, max single-push chain=${maxSingle}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
