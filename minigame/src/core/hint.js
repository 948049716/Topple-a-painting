// @ts-check
import { DIRS } from './constants.js';
import { DIR_CODE, createFastSimContext } from './fast-sim.js';
import { countStanding, countStandingComponents, simulatePush } from './simulator.js';

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {{ status: 'FOUND'; y: number; x: number; dir: Dir } | { status: 'UNSOLVABLE' } | { status: 'TIMEOUT' }} ResidualSolveResult */

/**
 * Check whether two Uint8Arrays have identical contents.
 * @param {Uint8Array} a
 * @param {Uint8Array} b
 * @returns {boolean}
 */
function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Normalize push direction so turn dominoes always report their fixed arrow direction.
 * @param {CompiledLevel} level
 * @param {number} y
 * @param {number} x
 * @param {Dir} rawDir
 * @returns {Dir}
 */
function resolveCellDir(level, y, x, rawDir) {
  const tp = level.types[y * level.W + x];
  return (tp === '^' || tp === '>' || tp === 'v' || tp === '<') ? tp : rawDir;
}

/**
 * Fast live BFS residual solver: finds an actionable next push from an arbitrary mid-game state
 * that clears all remaining standing dominoes within `remainingPushes` (supports Heavy '2' & Bridge '=').
 * Prioritizes candidate moves per frontier node by `fallenNow` descending and enforces a soft wall-clock budget.
 * @param {CompiledLevel} level
 * @param {Uint8Array} startFallen
 * @param {number} remainingPushes
 * @param {number} [maxStates=14000]
 * @param {number} [maxMs=25]
 * @returns {ResidualSolveResult}
 */
export function solveResidualHint(level, startFallen, remainingPushes, maxStates = 14000, maxMs = 25) {
  const { H, W, present, types } = level;
  const startStanding = countStanding(present, startFallen, types);
  if (startStanding === 0 || remainingPushes <= 0) return { status: 'UNSOLVABLE' };
  if (countStandingComponents(H, W, present, startFallen, remainingPushes, types) > remainingPushes) {
    return { status: 'UNSOLVABLE' };
  }

  const { presentIdx, typeCode, scratchFallen, encodeState, hasStandingTarget, simFast } = createFastSimContext(level);
  const pLen = presentIdx.length;
  const startMs = Date.now();
  const hasTimeBudget = Number.isFinite(maxMs);
  if (hasTimeBudget && maxMs <= 0) return { status: 'TIMEOUT' };

  /** @type {Set<string>} */
  const visited = new Set([encodeState(startFallen)]);
  /** @type {{ state: Uint8Array; standing: number; firstMove: { y: number; x: number; dir: Dir } | null }[]} */
  let frontier = [{ state: startFallen, standing: startStanding, firstMove: null }];
  let totalExpanded = 0;
  let simChecks = 0;

  for (let depth = 1; depth <= remainingPushes; depth++) {
    const pushesLeft = remainingPushes - depth;
    /** @type {{ state: Uint8Array; standing: number; fallenNow: number; firstMove: { y: number; x: number; dir: Dir } }[]} */
    const nextFrontier = [];

    for (let fi = 0; fi < frontier.length; fi++) {
      if (hasTimeBudget && fi > 0 && Date.now() - startMs >= maxMs) {
        return { status: 'TIMEOUT' };
      }
      const { state: st, standing, firstMove } = frontier[fi];
      /** @type {{ state: Uint8Array; standing: number; fallenNow: number; firstMove: { y: number; x: number; dir: Dir } }[]} */
      const nodeChildren = [];

      for (let pi = 0; pi < pLen; pi++) {
        const cellIdx = presentIdx[pi];
        if (st[cellIdx] === 1) continue;
        const tc = typeCode[cellIdx];
        const y = (cellIdx / W) | 0;
        const x = cellIdx - y * W;
        const dirsToTry = tc >= 1 && tc <= 4 ? [DIRS[tc - 1]] : DIRS;
        let testedDeadEnd = false;

        for (let di = 0; di < dirsToTry.length; di++) {
          if (hasTimeBudget && (++simChecks & 63) === 0 && Date.now() - startMs >= maxMs) {
            return { status: 'TIMEOUT' };
          }
          const dir = dirsToTry[di];
          const hitsNeighbor = hasStandingTarget(st, y, x, dir);
          if (!hitsNeighbor) {
            if (pushesLeft === 0 && (standing > 1 || (tc === 6 && st[cellIdx] === 0))) continue;
            if (testedDeadEnd) continue;
            testedDeadEnd = true;
          }

          const fallenNow = simFast(st, cellIdx, DIR_CODE[dir]);
          const rem = standing - fallenNow;
          const move = firstMove || { y, x, dir: resolveCellDir(level, y, x, dir) };
          if (rem === 0) return { status: 'FOUND', y: move.y, x: move.x, dir: move.dir };
          if (pushesLeft === 0) continue;

          const key = encodeState(scratchFallen);
          if (visited.has(key)) continue;
          visited.add(key);

          if (countStandingComponents(H, W, present, scratchFallen, pushesLeft, types) > pushesLeft) {
            continue;
          }
          nodeChildren.push({ state: new Uint8Array(scratchFallen), standing: rem, fallenNow, firstMove: move });
          totalExpanded++;
          if (totalExpanded >= maxStates) return { status: 'TIMEOUT' };
        }
      }

      if (nodeChildren.length > 1) {
        nodeChildren.sort((a, b) => b.fallenNow - a.fallenNow);
      }
      for (let ci = 0; ci < nodeChildren.length; ci++) {
        nextFrontier.push(nodeChildren[ci]);
      }
    }

    if (nextFrontier.length === 0) return { status: 'UNSOLVABLE' };
    if (frontier.length > 1 && nextFrontier.length > 1) {
      nextFrontier.sort((a, b) => a.standing - b.standing || b.fallenNow - a.fallenNow);
    }
    frontier = nextFrontier;
  }
  return { status: 'UNSOLVABLE' };
}

/**
 * Evaluate a hint request:
 * 1) Prefer the verified standard solution `sol` when the current board aligns with `sol[0..used-1]`.
 * 2) When the player diverged onto another valid branch, run the fast live residual solver within remaining pushes.
 * 3) Strict E07 compliance: if genuinely unsolvable (`OFF_PATH`) or search budget exceeded (`TIMEOUT`), return without deducting a hint.
 * @param {CompiledLevel} level
 * @param {Uint8Array} currentFallen
 * @param {number} usedPushes
 * @param {number} hintsLeft
 * @param {number} [pushLimit]
 * @returns {{ ok: true; y: number; x: number; dir: Dir } | { ok: false; reason: 'NO_HINTS' | 'OFF_PATH' | 'TIMEOUT' }}
 */
export function evaluateHint(level, currentFallen, usedPushes, hintsLeft, pushLimit = level.def.limit) {
  if (hintsLeft <= 0) {
    return { ok: false, reason: 'NO_HINTS' };
  }
  const standing = countStanding(level.present, currentFallen, level.types);
  if (standing === 0) {
    return { ok: false, reason: 'OFF_PATH' };
  }

  const sol = level.def.sol;
  if (usedPushes < sol.length) {
    /** @type {Uint8Array} */
    let expected = new Uint8Array(level.W * level.H);
    for (let k = 0; k < usedPushes; k++) {
      const [y, x, dir] = sol[k];
      expected = simulatePush(level.H, level.W, level.present, level.types, expected, y, x, dir).nextFallen;
    }
    if (sameBytes(expected, currentFallen)) {
      const [y, x, rawDir] = sol[usedPushes];
      return { ok: true, y, x, dir: resolveCellDir(level, y, x, rawDir) };
    }
  }

  // Diverged from `sol`: check if still solvable within remaining pushes via live residual BFS
  const remainingPushes = Math.max(0, pushLimit - usedPushes);
  if (remainingPushes > 0) {
    const live = solveResidualHint(level, currentFallen, remainingPushes);
    if (live.status === 'FOUND') {
      return { ok: true, y: live.y, x: live.x, dir: live.dir };
    }
    if (live.status === 'TIMEOUT') {
      return { ok: false, reason: 'TIMEOUT' };
    }
  }
  return { ok: false, reason: 'OFF_PATH' };
}
