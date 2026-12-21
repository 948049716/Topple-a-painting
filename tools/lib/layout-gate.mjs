import { compileLevel, simulatePush, countStanding, isSolvableWithin } from '../../minigame/src/core/simulator.js';

/** Replay a candidate and verify the authored directions and coverage. */
export function replay(def) {
  const lv = compileLevel(def);
  let fallen = new Uint8Array(lv.W * lv.H);
  const sizes = [];
  let depth = 0;
  for (const [y, x, d] of def.sol) {
    const ci = y * lv.W + x;
    if (!lv.present[ci] || fallen[ci] === 1 || lv.types[ci] === '=') return null;
    if ('^>v<'.includes(lv.types[ci]) && lv.types[ci] !== d) return null;
    const r = simulatePush(lv.H, lv.W, lv.present, lv.types, fallen, y, x, d);
    fallen = r.nextFallen;
    sizes.push(r.events.filter(ev => !ev.kind || ev.kind === 'fall').length);
    if (r.maxLayer > depth) depth = r.maxLayer;
  }
  if (countStanding(lv.present, fallen, lv.types) !== 0) return null;
  return { lv, sizes, depth };
}

/** @param {any} def */
export function mechanicCounts(def) {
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
export function passesGate(def) {
  const rep = replay(def);
  if (!rep) return null;
  const { lv, sizes } = rep;
  const m = mechanicCounts(def);
  const spec = m.heavies + m.bridges + m.turns + m.splits;
  const pSpec = spec / (lv.total + m.bridges);
  if (m.splits > lv.total * 0.25 || pSpec < 0.08 || pSpec > 0.30 || m.turns < 1 || m.splits < 1) return null;
  if (Math.min(...sizes) < Math.max(3, Math.floor(lv.total * 0.10))) return null;
  if (def.tier === '爽' && Math.max(...sizes) / lv.total < 0.60) return null;
  if (def.limit > 1 && isSolvableWithin(lv, new Uint8Array(lv.W * lv.H), def.limit - 1) !== false) return null;
  return rep;
}
