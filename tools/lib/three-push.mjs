import { compileLevel, listLegalPushes, countStandingComponents } from '../../minigame/src/core/simulator.js';
import { createFastSimContext, DIR_CODE } from '../../minigame/src/core/fast-sim.js';

// Enumerate legal cell/direction pairs, including moves that lead to identical states.
// Cache only their continuations. A crack (2) is still playable.
export function threePushStats(def) {
  if (def.limit !== 3) throw Error('Expected a three-push board');
  const level = compileLevel(def);
  const { H, W, present, types, total } = level;
  const empty = new Uint8Array(H * W);
  const { simFast, scratchFallen, encodeState } = createFastSimContext(level);
  const moves = listLegalPushes(H, W, present, types, empty)
    .map(([y, x, d]) => [y * W + x, DIR_CODE[d]]);
  const finals = new Map();
  const continuations = new Map();

  function canFinish(state, left) {
    if (!left) return true;
    if (countStandingComponents(H, W, present, state, 1, types) > 1) return false;
    const key = encodeState(state);
    if (!finals.has(key)) {
      finals.set(key, moves.some(([i, d]) => state[i] !== 1 && simFast(state, i, d) === left));
    }
    return finals.get(key);
  }

  function seconds(state, left) {
    let valid = 0, peak = -1, blocked = 0;
    if (countStandingComponents(H, W, present, state, 2, types) > 2) return { valid, blocked };
    for (const [i, d] of moves) {
      if (state[i] === 1) continue;
      const count = simFast(state, i, d);
      if (count > peak) { peak = count; blocked = 0; }
      if (canFinish(scratchFallen.slice(), left - count)) valid++;
      else if (count === peak) blocked++;
    }
    return { valid, blocked };
  }

  let wins = 0, peak = -1, blockedPeaks = 0, blockedSeconds = 0, minSeconds = Infinity;
  for (const [i, d] of moves) {
    const count = simFast(empty, i, d);
    if (count > peak) { peak = count; blockedPeaks = 0; }
    const key = encodeState(scratchFallen);
    if (!continuations.has(key)) continuations.set(key, seconds(scratchFallen.slice(), total - count));
    const { valid, blocked } = continuations.get(key);
    if (valid) {
      wins++;
      minSeconds = Math.min(valid, minSeconds);
      if (blocked) blockedSeconds++;
    } else if (count === peak) blockedPeaks++;
  }
  return { wins, rate: wins / moves.length, peak, blockedPeaks, blockedSeconds, minSeconds: wins ? minSeconds : 0 };
}
