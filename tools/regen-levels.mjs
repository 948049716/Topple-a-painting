#!/usr/bin/env node
// @ts-check
/**
 * Targeted level regeneration for redrawn artworks (never regenerates whole packs).
 *
 * Why: Lv.1–100 contain hand-tuned levels (P2 limit=3 strategy stages, Heavy `2` / Bridge `=`
 * mechanics, 爽-tier 1-push solution-count caps 1~5). Running `npm run gen:levels` would wipe
 * those. This tool rebuilds `types` + `sol` ONLY for the requested level ids after their `art`
 * changed, reusing `generateOneLevel()` from `tools/generate-levels.mjs`, and replaces just those
 * entries inside `minigame/levels/*.json`.
 *
 * Art source of truth:
 *   - Lv.21–100: `design/levels/levels_*.src.mjs` (`art` field; edit the source first);
 *   - Lv.1–20  : the current `art` already stored in `minigame/levels/levels_001_020.json`.
 *
 * Preserved per level: levelId, tier, name, theme, emoji, limit and the special-mechanic
 * composition (exact Heavy `2` / Bridge `=` counts are re-injected by a post-pass that replays the
 * standard solution and re-proves tightness). Extra gates: 爽-tier L=1 levels (Lv.20+) keep 1~5
 * one-push solutions, tiles <= MAX_SINGLE_PUSH_CHAIN, 0 islands, D4 dedup vs. every other level and
 * theme / dominant-color rotation vs. real neighbors.
 *
 * With --friendly, refine existing introductory layouts one tile at a time (Lv.2–19).
 * Add --repeat to try up to five passes, stopping at a local optimum.
 * Usage:
 *   node tools/regen-levels.mjs --ids=14,33,36          # regenerate & write
 *   node tools/regen-levels.mjs --ids=14 --dry          # report only, no writes
 *   node tools/regen-levels.mjs --ids=14 --art=new.json # Lv.1–20: take new art from [{ id, art }]
 */
import { tuneOpening } from './lib/tune-opening.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';
import {
  compileLevel,
  countStanding,
  isSolvableWithin,
  listLegalPushes,
  simulatePush
} from '../minigame/src/core/simulator.js';
import { LEVEL_SOURCES as SOURCES_021_050 } from '../design/levels/levels_021_050.src.mjs';
import { LEVEL_SOURCES as SOURCES_051_100 } from '../design/levels/levels_051_100.src.mjs';
import { auditLevelPackDedup, checkCandidateAgainstCorpus, computeLevelFingerprint } from './lib/level-dedup.mjs';
import { STYLE_LIMITS, analyzeLevelArtStyle } from './lib/level-style.mjs';
import { generateOneLevel } from './generate-levels.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_SINGLE_PUSH_CHAIN = 244;
const MAX_SEED_TRIES = 24;

const idsArg = (process.argv.find(a => a.startsWith('--ids=')) || '').slice('--ids='.length);
const DRY = process.argv.includes('--dry');
const ART_FILE = (process.argv.find(a => a.startsWith('--art=')) || '').slice('--art='.length);
/** @type {Map<number, string[]>} */
const ART_OVERRIDES = new Map(
  ART_FILE ? JSON.parse(fs.readFileSync(path.resolve(ART_FILE), 'utf8')).map(e => [Number(e.id), e.art]) : []
);
const IDS = idsArg.split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 1);
if (IDS.length === 0) {
  console.error('Usage: node tools/regen-levels.mjs --ids=14,33[,..] [--dry]');
  process.exit(1);
}

/** @type {{ rel: string; file: string; levels: any[] }[]} */
const packs = LEVEL_PACK_FILES.map(rel => {
  const file = path.join(ROOT, 'minigame', rel);
  return { rel, file, levels: JSON.parse(fs.readFileSync(file, 'utf8')) };
});
const allLevels = packs.flatMap(p => p.levels);
/** @type {Map<number, any>} */
const SRC = new Map([...SOURCES_021_050, ...SOURCES_051_100].map(s => [s.levelId, s]));

/**
 * Replay the standard solution, returning per-push fall counts & max chain depth (null if not 100%).
 * @param {any} def
 */
function replay(def) {
  const lv = compileLevel(def);
  let fallen = new Uint8Array(lv.W * lv.H);
  const sizes = [];
  let depth = 0;
  for (const [y, x, d] of def.sol) {
    const ci = y * lv.W + x;
    if (!lv.present[ci] || fallen[ci] === 1 || lv.types[ci] === '=') return null;
    const r = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, d);
    fallen = r.nextFallen;
    sizes.push(r.events.filter(ev => !ev.kind || ev.kind === 'fall').length);
    if (r.maxLayer > depth) depth = r.maxLayer;
  }
  if (countStanding(lv.present, fallen, lv.types) !== 0) return null;
  return { lv, sizes, depth };
}

/** @param {any} def */
function mechanicCounts(def) {
  let heavies = 0;
  let bridges = 0;
  let turns = 0;
  let splits = 0;
  def.types.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (def.art[y][x] === '.') continue;
      const t = row[x];
      if (t === '2') heavies++;
      else if (t === '=') bridges++;
      else if (t === '+') splits++;
      else if ('^>v<'.includes(t)) turns++;
    }
  });
  return { heavies, bridges, turns, splits };
}

/** Same hard rules as tools/verify-levels.mjs (special ratio, coverage, tightness). @param {any} def */
function passesGate(def) {
  const rep = replay(def);
  if (!rep) return null;
  const { lv, sizes } = rep;
  const m = mechanicCounts(def);
  const spec = m.heavies + m.bridges + m.turns + m.splits;
  const pSpec = spec / (lv.total + m.bridges);
  if (pSpec < 0.08 || pSpec > 0.30 || m.turns < 1 || m.splits < 1) return null;
  if (Math.min(...sizes) < Math.max(3, Math.floor(lv.total * 0.10))) return null;
  if (def.tier === '爽' && Math.max(...sizes) / lv.total < 0.60) return null;
  if (def.limit > 1 && isSolvableWithin(lv, new Uint8Array(lv.W * lv.H), def.limit - 1) !== false) return null;
  return rep;
}

/** Number of distinct single pushes that clear the whole board. @param {any} def */
function countOnePushSolutions(def) {
  const lv = compileLevel(def);
  const empty = new Uint8Array(lv.W * lv.H);
  let n = 0;
  for (const [y, x, d] of listLegalPushes(lv.H, lv.W, lv.present, lv.types, empty)) {
    const r = simulatePush(lv.H, lv.W, lv.present, lv.types, empty, y, x, d);
    if (countStanding(lv.present, r.nextFallen, lv.types) === 0) n++;
  }
  return n;
}

/**
 * For each present cell, which standard-solution pushes reach it (to favor Heavy/Bridge tiles that
 * are genuinely crossed by two different pushes, i.e. order matters).
 * @param {any} def
 */
function pushReachMap(def) {
  const lv = compileLevel(def);
  /** @type {Set<number>[]} */
  const reach = Array.from({ length: lv.W * lv.H }, () => new Set());
  let fallen = new Uint8Array(lv.W * lv.H);
  def.sol.forEach(([y, x, d], k) => {
    // Probe: which cells would this push hit if nothing had fallen before (wave footprint)
    const probe = simulatePush(lv.H, lv.W, lv.present, lv.types, new Uint8Array(lv.W * lv.H), y, x, d);
    for (const ev of probe.events) reach[ev.cellIndex].add(k);
    fallen = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, d).nextFallen;
  });
  return reach;
}

/** @param {any} def @param {number} y @param {number} x @param {string} t */
function withType(def, y, x, t) {
  const types = def.types.slice();
  types[y] = types[y].slice(0, x) + t + types[y].slice(x + 1);
  return { ...def, types };
}

/**
 * Re-inject the same number of Heavy (`2`) / Bridge (`=`) tiles as the original level had.
 * Only plain `.` cells (not a solution start) are converted so turn/split counts stay intact.
 * @param {any} def
 * @param {number} wantH
 * @param {number} wantB
 * @param {any[]} corpusFps
 */
function injectMechanics(def, wantH, wantB, corpusFps) {
  if (wantH === 0 && wantB === 0) return def;
  const H = def.art.length;
  const W = def.art[0].length;
  const starts = new Set(def.sol.map(([y, x]) => y * W + x));
  const reach = pushReachMap(def);
  /** @type {{ y: number; x: number; score: number }[]} */
  const plain = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (def.art[y][x] === '.' || def.types[y][x] !== '.' || starts.has(y * W + x)) continue;
      // Prefer cells crossed by >= 2 different pushes and away from the board edge
      let edge = 0;
      for (const [dy, dx] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const ny = y + dy;
        const nx = x + dx;
        if (ny < 0 || nx < 0 || ny >= H || nx >= W || def.art[ny][nx] === '.') edge++;
      }
      plain.push({ y, x, score: reach[y * W + x].size * 10 - edge * 3 + ((y * 7 + x * 13) % 5) * 0.1 });
    }
  }
  plain.sort((a, b) => b.score - a.score);

  /** @param {any} cur @param {number} leftH @param {number} leftB @param {number} from @returns {any} */
  const search = (cur, leftH, leftB, from) => {
    if (leftH === 0 && leftB === 0) {
      if (!passesGate(cur)) return null;
      if (!checkCandidateAgainstCorpus(cur, corpusFps, { checkRotation: false }).ok) return null;
      return cur;
    }
    const tile = leftH > 0 ? '2' : '=';
    let tried = 0;
    for (let i = leftH > 0 ? from : 0; i < plain.length && tried < 40; i++) {
      const { y, x } = plain[i];
      if (cur.types[y][x] !== '.') continue;
      const next = withType(cur, y, x, tile);
      if (!replay(next)) continue;
      tried++;
      const res = leftH > 0 ? search(next, leftH - 1, leftB, i + 1) : search(next, 0, leftB - 1, 0);
      if (res) return res;
    }
    return null;
  };
  return search(def, wantH, wantB, 0);
}

/** @param {string[]} art */
function hasSingleCellIsland(art) {
  const H = art.length;
  const W = art[0].length;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (art[y][x] === '.') continue;
      const nb = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dy, dx]) => {
        const ny = y + dy;
        const nx = x + dx;
        return ny >= 0 && nx >= 0 && ny < H && nx < W && art[ny][nx] !== '.';
      });
      if (!nb) return true;
    }
  }
  return false;
}

/** @param {any} def */
function describe(def) {
  const rep = replay(def);
  const m = mechanicCounts(def);
  const colors = new Set(def.art.join('').replace(/\./g, '')).size;
  return {
    size: `${def.art[0].length}x${def.art.length}`,
    colors,
    dominoes: rep ? rep.lv.total : -1,
    limit: def.limit,
    mech: `T${m.turns}/S${m.splits}/H${m.heavies}/B${m.bridges}`,
    sizes: rep ? rep.sizes.join('+') : 'FAIL',
    maxChain: rep ? Math.max(...rep.sizes) : -1,
    depth: rep ? rep.depth : -1
  };
}


const results = [];
for (const id of IDS) {
  const old = allLevels.find(l => l.levelId === id);
  if (!old) throw new Error(`Lv.${id} not found in level packs`);
  const src = SRC.get(id);
  if (src) {
    for (const k of ['tier', 'name', 'theme', 'emoji', 'limit']) {
      if (src[k] !== old[k]) throw new Error(`Lv.${id} src.${k} (${src[k]}) != pack.${k} (${old[k]})`);
    }
  }
  const art = ART_OVERRIDES.get(id) || (src ? src.art : old.art);
  if (art.some(r => r.length !== art[0].length)) throw new Error(`Lv.${id} art rows have different widths`);
  if (art.length > 16 || art[0].length > 16) throw new Error(`Lv.${id} art exceeds 16x16`);
  if (hasSingleCellIsland(art)) throw new Error(`Lv.${id} art contains a 1-cell island`);
  const styleMetrics = analyzeLevelArtStyle(art);
  if (styleMetrics.colors > STYLE_LIMITS.maxColors) {
    throw new Error(`Lv.${id} art has ${styleMetrics.colors} colors (max ${STYLE_LIMITS.maxColors}; see docs/specs/art-and-level-style-guide.md)`);
  }
  if (styleMetrics.muddySeamRatio > STYLE_LIMITS.maxMuddySeamRatio) {
    throw new Error(
      `Lv.${id} art has ${(styleMetrics.muddySeamRatio * 100).toFixed(1)}% muddy seams ` +
      `(max ${STYLE_LIMITS.maxMuddySeamRatio * 100}%; see docs/specs/art-and-level-style-guide.md)`
    );
  }
  const tiles = art.join('').replace(/\./g, '').length;
  if (tiles > MAX_SINGLE_PUSH_CHAIN) throw new Error(`Lv.${id} has ${tiles} tiles > MAX_SINGLE_PUSH_CHAIN ${MAX_SINGLE_PUSH_CHAIN}`);

  const before = describe(old);
  const want = mechanicCounts(old);
  const others = allLevels.filter(l => l.levelId !== id && !IDS.includes(l.levelId));
  // Levels already regenerated in this run join the corpus with their new definition
  for (const r of results) others.push(r.def);
  const corpusFps = others.map(computeLevelFingerprint);

  const baseSrc = {
    levelId: id, tier: old.tier, name: old.name, theme: old.theme, emoji: old.emoji, limit: old.limit, art
  };
  /** @type {any} */
  let found = null;
  let usedSeed = 0;
  const friendly = process.argv.includes('--friendly') && id <= 20;
  if (friendly && art.join() === old.art.join()) found = old;
  for (let t = 0; t < MAX_SEED_TRIES && !found; t++) {
    const seed = (id * 7368787 + t * 104729 + 17) >>> 0;
    let res;
    try {
      res = generateOneLevel({ ...baseSrc, seed }, corpusFps, { checkRotation: false });
    } catch (e) {
      continue;
    }
    /** @type {any} */
    let def = {
      schemaVersion: 1, levelId: id, tier: old.tier, name: old.name, theme: old.theme, emoji: old.emoji,
      limit: old.limit, art, types: res.def.types, sol: res.def.sol
    };
    def = injectMechanics(def, want.heavies, want.bridges, corpusFps);
    if (!def || !passesGate(def)) continue;
    if (def.tier === '爽' && def.limit === 1 && id >= 20) {
      const n = countOnePushSolutions(def);
      if (n < 1 || n > 5) continue;
    }
    found = def;
    usedSeed = res.seed;
  }
  if (!found) throw new Error(`Lv.${id}: no valid regeneration found within ${MAX_SEED_TRIES} seeds`);
  if (friendly) {
    for (let step = 0; step < (process.argv.includes('--repeat') ? 5 : 1); step++) {
      const candidate = tuneOpening(found, passesGate);
      if (candidate === found) break;
      found = candidate;
    }
  }
  const after = describe(found);
  results.push({ id, def: found, seed: usedSeed, before, after });
  console.log(`REGEN Lv.${String(id).padStart(3, '0')} ${old.name} [${old.tier}] seed=${usedSeed}`);
  console.log(`   before: ${JSON.stringify(before)}`);
  console.log(`   after : ${JSON.stringify(after)}${found.limit === 1 ? ` 1-push solutions=${countOnePushSolutions(found)}` : ''}`);
}

// Final full-corpus audit (D4 dedup + rotation exactly as the L3 gate) before writing anything
const merged = allLevels.map(l => results.find(r => r.id === l.levelId)?.def || l);
const audit = auditLevelPackDedup(merged, { rotationEnforceFromId: 21 });
if (!audit.ok) {
  throw new Error(`Dedup/rotation audit failed after regeneration:\n  - ${audit.errors.join('\n  - ')}`);
}
console.log(`Dedup/rotation audit OK across ${merged.length} levels.`);

if (DRY) {
  console.log('Dry run: no files written.');
} else {
  for (const p of packs) {
    let touched = false;
    p.levels = p.levels.map(l => {
      const r = results.find(x => x.id === l.levelId);
      if (!r) return l;
      touched = true;
      return r.def;
    });
    if (touched) {
      fs.writeFileSync(p.file, JSON.stringify(p.levels, null, 2) + '\n', 'utf8');
      console.log(`Wrote ${p.rel}`);
    }
  }
}
// Exported for scripted reporting (seed values can be copied into *.src.mjs for documentation)
console.log(`SEEDS ${JSON.stringify(Object.fromEntries(results.map(r => [r.id, r.seed])))}`);
