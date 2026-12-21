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
 * one-push solutions, tiles <= STYLE_LIMITS.maxCells, one 4-connected shape, D4 dedup vs. every other level and
 * theme / dominant-color rotation vs. real neighbors.
 *
 * With --edits=edits.json, apply a map of level IDs to [row,column,type] edits
 * on the existing layout. Coordinates are zero-based. Preserve the art, solution,
 * heavy and bridge positions, and require every maximum opening to be solvable.
 * Three-push entries use {tiles, sol} to permit a new validated solution.
 * With --friendly, refine layouts one tile at a time, excluding anchors.
 * Use --keep-layout for recoloring without changing the geometry or the route.
 * Add --repeat to try up to five passes, stopping at a local optimum.
 * Usage:
 *   node tools/regen-levels.mjs --ids=14,33,36          # regenerate & write
 *   node tools/regen-levels.mjs --ids=14 --dry          # report only, no writes
 *   node tools/regen-levels.mjs --ids=14 --art=new.json # Lv.1–20: take new art from [{ id, art, seed? }]
 */
import { replay, mechanicCounts, passesGate } from './lib/layout-gate.mjs';
import { threePushStats } from './lib/three-push.mjs';
import { openingStats, tuneOpening } from './lib/tune-opening.mjs';
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';
import {
  compileLevel,
  countStanding,
  listLegalPushes,
  simulatePush
} from '../minigame/src/core/simulator.js';
import { LEVEL_SOURCES as SOURCES_021_050 } from '../design/levels/levels_021_050.src.mjs';
import { LEVEL_SOURCES as SOURCES_051_100 } from '../design/levels/levels_051_100.src.mjs';
import { auditLevelPackDedup, checkCandidateAgainstCorpus, computeLevelFingerprint } from './lib/level-dedup.mjs';
import { inspectArtDraft } from './lib/level-style.mjs';
import { generateOneLevel } from './generate-levels.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_SEED_TRIES = 24;

const idsArg = (process.argv.find(a => a.startsWith('--ids=')) || '').slice('--ids='.length);
const DRY = process.argv.includes('--dry');
const ART_FILE = (process.argv.find(a => a.startsWith('--art=')) || '').slice('--art='.length);
/** @type {Map<number, {art: string[], seed?: number}>} */
const ART_OVERRIDES = new Map(
  ART_FILE ? JSON.parse(fs.readFileSync(path.resolve(ART_FILE), 'utf8').replace(/^\uFEFF/, '')).map(e => [Number(e.id), e]) : []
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


// Search independently, then validate the complete merged pack before writing.
const friendlyMode = process.argv.includes('--friendly');
const repeat = process.argv.includes('--repeat');
/** @param {number} id */
const eligible = id => id > 1 && ![55, 75, 99, 100].includes(id);
if (friendlyMode && IDS.some(id => !eligible(id))) {
  throw Error('--friendly excludes the tutorial and locked anchor levels 55, 75, 99, 100');
}
if (friendlyMode && process.argv.includes('--keep-layout')) throw Error('Choose either --friendly or --keep-layout');
const editsArg = process.argv.find(a => a === '--edits' || a.startsWith('--edits='));
const editsPath = editsArg?.slice('--edits='.length);
if (editsArg && !editsPath) throw Error('Expected --edits=edits.json');
/** @typedef {[number, number, string][]} TileEdits */
/** @type {Record<string,TileEdits | {tiles: TileEdits, sol: TileEdits}> | null} */
const edits = editsPath ? JSON.parse(fs.readFileSync(editsPath, 'utf8')) : null;
if (editsArg && (!edits || Array.isArray(edits) || typeof edits !== 'object')) throw Error('Expected a map of tile edits');
if (edits && (friendlyMode || ART_FILE || process.argv.includes('--keep-layout') || IDS.some(id => !eligible(id)))) {
  throw Error('--edits requires unlocked, non-tutorial levels and cannot be combined with another layout mode');
}
const queue = allLevels.filter(l => friendlyMode && IDS.includes(l.levelId) && eligible(l.levelId) &&
  l.limit <= 3 && !ART_OVERRIDES.has(l.levelId) && (!SRC.has(l.levelId) || SRC.get(l.levelId).art.join() === l.art.join()));
const tuned = new Map();
async function search() {
  while (queue.length) {
    const def = queue.shift();
    if (!def) return;
    const candidate = await new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./lib/tune-opening.mjs', import.meta.url), { workerData: { def, repeat } });
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('exit', code => { if (code) reject(Error('Opening search exited with ' + code)); });
    });
    tuned.set(def.levelId, candidate);
  }
}
await Promise.all(Array.from({length: Math.min(7, queue.length)}, search));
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
  const override = ART_OVERRIDES.get(id);
  const art = override ? override.art : (src ? src.art : old.art);
  const { warnings } = inspectArtDraft(id, art);
  for (const message of warnings) console.warn(`WARN Lv.${id} ${message}`);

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
  const friendly = friendlyMode;
  const sameShape = art.length === old.art.length &&
    art.every((row, y) => row.replace(/[^.]/g, 'x') === old.art[y].replace(/[^.]/g, 'x'));
  if (edits) {
    const entry = edits[id];
    const changes = Array.isArray(entry) ? entry : entry?.tiles;
    if (![2, 3].includes(old.limit) || art.join() !== old.art.join() || !changes?.length) {
      throw Error('Lv.' + id + ': expected edits on an unchanged two- or three-push artwork');
    }
    const types = old.types.slice();
    const mutable = /^[.+^>v<]$/;
    for (const [y, x, t] of changes) {
      if (!Number.isInteger(y) || !Number.isInteger(x) || !mutable.test(types[y]?.[x]) ||
          typeof t !== 'string' || !mutable.test(t)) throw Error('Invalid tile edit at Lv.' + id);
      types[y] = types[y].slice(0, x) + t + types[y].slice(x + 1);
    }
    found = { ...old, types };
    if (old.limit === 3 && !Array.isArray(entry)) {
      if (entry.sol?.length !== 3 || !entry.sol.every(([y, x, d]) =>
        Number.isInteger(y) && Number.isInteger(x) && types[y]?.[x] && /^[<>^v]$/.test(d))) {
        throw Error('Invalid solution at Lv.' + id);
      }
      found.sol = entry.sol;
    }
    const stats = old.limit === 3 ? threePushStats : openingStats;
    const a = stats(old), b = stats(found);
    if ('blockedSeconds' in b && (b.blockedSeconds || b.minSeconds < 3)) throw Error('Second push regression at Lv.' + id);
    if (b.blockedPeaks || b.wins < a.wins || b.rate < a.rate) throw Error('Opening regression at Lv.' + id);
    usedSeed = src?.seed ?? 0;
  } else if (process.argv.includes('--keep-layout')) {
    // A paint-only pass must never discard a previously verified route.
    if (!sameShape) throw Error('Lv.' + id + ' shape changed. --keep-layout requires an unchanged mask.');
    found = { ...old, art };
    usedSeed = src?.seed ?? 0;
  } else if (friendly && sameShape) {
    found = { ...(tuned.get(id) ?? old), art };
    usedSeed = src?.seed ?? 0;
  }
  for (let t = 0; t < MAX_SEED_TRIES && !found; t++) {
    const seed = t === 0 && override?.seed != null ? override.seed : (id * 7368787 + t * 104729 + 17) >>> 0;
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
  if (friendly && !tuned.has(id)) found = tuneOpening(found, repeat);
  if (!passesGate(found)) throw new Error('Invalid layout for level ' + id);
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
