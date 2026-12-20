import { compileLevel, listLegalPushes, countStandingComponents } from '../../minigame/src/core/simulator.js';
import { createFastSimContext, DIR_CODE } from '../../minigame/src/core/fast-sim.js';

// Evaluate actual continuations, including ties for the largest cascade.
export function openingStats(def) {
  const level = compileLevel(def);
  const { H, W, present, types, total } = level;
  const empty = new Uint8Array(H * W);
  const {simFast, scratchFallen} = createFastSimContext(level);
  const moves = listLegalPushes(H,W,present,types,empty).map(([y,x,d]) => [y*W+x,DIR_CODE[d]]);
  let wins = 0, peak = 0, best = 0;
  for (const [i,d] of moves) {
    const count = simFast(empty,i,d);
    peak = Math.max(peak,count);
    let ok = count === total;
    if (!ok && def.limit === 2 && countStandingComponents(H,W,present,scratchFallen,1,types) === 1) {
      const state = scratchFallen.slice();
      ok = moves.some(([j,e]) => !state[j] && simFast(state,j,e) === total-count);
    }
    if (ok) { wins++; best = Math.max(best,count); }
  }
  return { wins, rate: wins/moves.length, peak, best };
}

// Keep the authored solution and minimum push count. Only tune introductory boards.
export function tuneOpening(def, passesGate) {
  if (def.levelId === 1 || def.levelId >= 20 || def.limit > 2) return def;
  const score = s => s.rate + (s.best === s.peak ? 0.12 : 0);
  const orig = openingStats(def);
  let top = orig, result = def;
  const {H,W,types} = compileLevel(def);
  for (let i=0; i<H*W; i++) {
    if (!types[i]) continue;
    const y = Math.floor(i/W), x = i%W;
    for (const t of ['+','^','>','v','<','.']) {
      if (t === types[i] || def.sol.some(([r,c,d]) => r===y && c===x && !['+','.',d].includes(t))) continue;
      const rows = def.types.slice();
      rows[y] = rows[y].slice(0,x)+t+rows[y].slice(x+1);
      const next = {...def, types:rows};
      if (!passesGate(next)) continue;
      const stats = openingStats(next);
      if (stats.rate >= orig.rate && score(stats)>score(top)) {
        result = next;
        top = stats;
      }
    }
  }
  console.log('Opening',def.levelId,orig.wins,'->',top.wins,top.rate.toFixed(3),top.best,top.peak);
  return result;
}
