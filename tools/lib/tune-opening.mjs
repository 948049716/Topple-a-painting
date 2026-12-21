import { parentPort, workerData } from 'node:worker_threads';
import { passesGate, replay } from './layout-gate.mjs';
import { compileLevel, listLegalPushes, countStandingComponents } from '../../minigame/src/core/simulator.js';
import { createFastSimContext, DIR_CODE } from '../../minigame/src/core/fast-sim.js';

// Evaluate actual continuations, including ties for the largest cascade.
export function openingStats(def) {
  if (def.limit > 2) throw Error('Opening analysis supports up to two pushes');
  const level = compileLevel(def);
  const { H, W, present, types, total } = level;
  const empty = new Uint8Array(H * W);
  const {simFast, scratchFallen} = createFastSimContext(level);
  const moves = listLegalPushes(H,W,present,types,empty).map(([y,x,d]) => [y*W+x,DIR_CODE[d]]);
  let wins = 0, peak = 0, best = 0, blockedPeaks = 0;
  for (const [i,d] of moves) {
    const count = simFast(empty,i,d);
    if (count > peak) { peak = count; blockedPeaks = 0; }
    let ok = count === total;
    if (!ok && def.limit === 2 && countStandingComponents(H,W,present,scratchFallen,1,types) === 1) {
      const state = scratchFallen.slice();
      ok = moves.some(([j,e]) => state[j] !== 1 && simFast(state,j,e) === total-count);
    }
    if (ok) { wins++; best = Math.max(best,count); }
    else if (count === peak) blockedPeaks++;
  }
  return { wins, rate: wins/moves.length, peak, best, blockedPeaks };
}

// Keep the authored solution and minimum push count.
function improve(def) {
  if (def.levelId === 1 || def.limit > 2) return def;
  const score = s => s.rate + (s.best === s.peak ? 1 : -0.1 * (1 - s.best / s.peak));
  const orig = openingStats(def);
  let top = orig, result = def;
  const {H,W,types} = compileLevel(def);
  for (let i=0; i<H*W; i++) {
    if (!types[i] || types[i] === '2' || types[i] === '=') continue;
    const y = Math.floor(i/W), x = i%W;
    for (const t of ['+','^','>','v','<','.']) {
      if (t === types[i] || def.sol.some(([r,c,d]) => r===y && c===x && !['+','.',d].includes(t))) continue;
      const rows = def.types.slice();
      rows[y] = rows[y].slice(0,x)+t+rows[y].slice(x+1);
      const next = {...def, types:rows};
      if (!passesGate(next)) continue;
      const stats = openingStats(next);
      if (def.limit === 1 && def.levelId >= 20 && stats.wins > 5) continue;
      if (stats.wins >= orig.wins && stats.rate >= orig.rate && score(stats) > score(top)) {
        result = next;
        top = stats;
        if (stats.best === stats.peak && (def.limit === 1 ? stats.wins >= (def.levelId < 20 ? 24 : 5) : stats.rate >= 0.05)) return result;
      }
    }
  }
  console.log('Opening',def.levelId,orig.wins,'->',top.wins,top.rate.toFixed(3),top.best,top.peak);
  return result;
}

// For three-push puzzles, count only openings that reach exactly the
// authored first state (including every heavy crack). This is a lower
// bound, not the full set of solvable moves. Never change that state.
function matchingStarts(level, target) {
  const { H, W, present, types } = level;
  const empty = new Uint8Array(H * W);
  const { simFast, scratchFallen, encodeState } = createFastSimContext(level);
  const key = encodeState(target);
  let matches = 0;
  for (const [y, x, dir] of listLegalPushes(H, W, present, types, empty)) {
    const i = y * W + x;
    if (!target[i]) continue;
    simFast(empty, i, DIR_CODE[dir]);
    if (encodeState(scratchFallen) === key) matches++;
  }
  return matches;
}

function widenThreePush(def) {
  const level = compileLevel(def);
  const { H, W, types } = level;
  const [row, col, dir] = def.sol[0];
  const { simFast, scratchFallen: target } = createFastSimContext(level);
  simFast(new Uint8Array(H * W), row * W + col, DIR_CODE[dir]);
  const initial = matchingStarts(level, target);
  const options = [];
  for (let i = 0; i < target.length; i++) {
    if (!target[i] || types[i] === '2') continue;
    const y = Math.floor(i / W), x = i % W;
    for (const t of ['+', '.', '^', '>', 'v', '<']) {
      if (t === types[i] || def.sol.some(([r,c,d]) => r === y && c === x && !['+', '.', d].includes(t))) continue;
      const rows = def.types.slice();
      rows[y] = rows[y].slice(0, x) + t + rows[y].slice(x + 1);
      const next = { ...def, types: rows };
      const rep = replay(next);
      if (!rep) continue;
      const check = createFastSimContext(rep.lv);
      check.simFast(new Uint8Array(H * W), row * W + col, DIR_CODE[dir]);
      if (!target.every((v, j) => v === check.scratchFallen[j])) continue;
      const matches = matchingStarts(rep.lv, target);
      if (matches > initial) options.push({ next, matches });
    }
  }
  options.sort((a,b) => b.matches - a.matches);
  for (const { next, matches } of options) {
    if (!passesGate(next)) continue;
    console.log('Matching starts', def.levelId, initial, '->', matches);
    return next;
  }
  return def;
}

export function tuneOpening(def, repeat) {
  if (def.limit === 3) return widenThreePush(def);
  let cur = def;
  for (let step = 0; step < (repeat ? 5 : 1); step++) {
    const candidate = improve(cur);
    if (candidate === cur) break;
    cur = candidate;
    const stats = openingStats(cur);
    if (stats.best === stats.peak && (def.limit === 1 ? stats.wins >= (def.levelId < 20 ? 24 : 5) : stats.rate >= 0.04)) break;
  }
  return cur;
}

if (parentPort && workerData?.def) parentPort.postMessage(tuneOpening(workerData.def, workerData.repeat));
