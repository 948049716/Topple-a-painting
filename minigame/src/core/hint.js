// @ts-check
import { DIRS, DV } from './constants.js';
import { countStanding, countStandingComponents, simulatePush } from './simulator.js';

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */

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
 * Check if pushing `(y, x)` in `dir` topples/reaches at least one standing neighbor (crossing bridges if any).
 * @param {CompiledLevel} level
 * @param {Uint8Array} fallen
 * @param {number} y
 * @param {number} x
 * @param {Dir} dir
 * @returns {boolean}
 */
function hasStandingNeighbor(level, fallen, y, x, dir) {
  const { H, W, present, types } = level;
  const tp = types[y * W + x];
  if (tp === '2' && fallen[y * W + x] === 0) return false;
  const checkRay = (/** @type {Dir} */ rd) => {
    const [dy, dx] = DV[rd];
    let ny = y + dy;
    let nx = x + dx;
    while (ny >= 0 && nx >= 0 && ny < H && nx < W) {
      const ni = ny * W + nx;
      if (!present[ni]) return false;
      if (types[ni] === '=') {
        ny += dy;
        nx += dx;
        continue;
      }
      return fallen[ni] !== 1;
    }
    return false;
  };
  if (tp === '+') {
    const idx = DIRS.indexOf(dir);
    return checkRay(dir) || checkRay(DIRS[(idx + 3) & 3]) || checkRay(DIRS[(idx + 1) & 3]);
  }
  const emit = (tp === '.' || tp === '2' || tp === null) ? dir : /** @type {Dir} */ (tp);
  return checkRay(emit);
}

/**
 * Fast live BFS residual solver: finds an actionable next push from an arbitrary mid-game state
 * that clears all remaining standing dominoes within `remainingPushes` (supports Heavy '2' & Bridge '=').
 * @param {CompiledLevel} level
 * @param {Uint8Array} startFallen
 * @param {number} remainingPushes
 * @param {number} [maxStates=14000]
 * @returns {{ y: number; x: number; dir: Dir } | null}
 */
export function solveResidualHint(level, startFallen, remainingPushes, maxStates = 14000) {
  const { H, W, present, types, hasHeavy } = level;
  const n = H * W;
  const startStanding = countStanding(present, startFallen, types);
  if (startStanding === 0 || remainingPushes <= 0) return null;
  if (countStandingComponents(H, W, present, startFallen, remainingPushes, types) > remainingPushes) {
    return null;
  }

  /** @type {number[]} */
  const presentIdx = [];
  /** @type {number[]} */
  const heavyIdx = [];
  for (let i = 0; i < n; i++) {
    if (!present[i] || types[i] === '=') continue;
    presentIdx.push(i);
    if (types[i] === '2') heavyIdx.push(i);
  }
  const pLen = presentIdx.length;
  const hLen = heavyIdx.length;

  /** @param {Uint8Array} f */
  const encodeState = f => {
    let s = '';
    for (let i = 0; i < pLen; i += 15) {
      let bits = 0;
      const end = i + 15 < pLen ? i + 15 : pLen;
      for (let j = i; j < end; j++) {
        if (f[presentIdx[j]] === 1) bits |= 1 << (j - i);
      }
      s += String.fromCharCode(33 + bits);
    }
    if (hasHeavy) {
      for (let i = 0; i < hLen; i += 15) {
        let bits = 0;
        const end = i + 15 < hLen ? i + 15 : hLen;
        for (let j = i; j < end; j++) {
          if (f[heavyIdx[j]] === 2) bits |= 1 << (j - i);
        }
        s += String.fromCharCode(33 + bits);
      }
    }
    return s;
  };

  const qCap = Math.max(n * 8, 1024);
  const qCell = new Int32Array(qCap);
  const qDir = new Uint8Array(qCap);
  const scratchFallen = new Uint8Array(n);
  const dirCode = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  const dyByCode = [-1, 0, 1, 0];
  const dxByCode = [0, 1, 0, -1];
  const typeCode = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const t = types[i];
    if (t === '^') typeCode[i] = 1;
    else if (t === '>') typeCode[i] = 2;
    else if (t === 'v') typeCode[i] = 3;
    else if (t === '<') typeCode[i] = 4;
    else if (t === '+') typeCode[i] = 5;
    else if (t === '2') typeCode[i] = 6;
    else if (t === '=') typeCode[i] = 7;
  }

  /**
   * @param {Uint8Array} base
   * @param {number} idx0
   * @param {number} d0
   */
  const simFast = (base, idx0, d0) => {
    scratchFallen.set(base);
    let head = 0;
    let tail = 0;
    qCell[tail] = idx0;
    qDir[tail] = d0;
    tail++;
    let newlyFallen = 0;

    while (head < tail) {
      const idx = qCell[head];
      const d = qDir[head];
      head++;
      const tc = typeCode[idx];
      const y = (idx / W) | 0;
      const x = idx - y * W;

      if (tc === 7) {
        const ny = y + dyByCode[d];
        const nx = x + dxByCode[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) {
            qCell[tail] = ni; qDir[tail] = d; tail++;
          }
        }
        continue;
      }

      if (scratchFallen[idx] === 1) continue;

      if (tc === 6) {
        if (scratchFallen[idx] === 0) {
          scratchFallen[idx] = 2;
          continue;
        }
        scratchFallen[idx] = 1;
        newlyFallen++;
        const ny = y + dyByCode[d];
        const nx = x + dxByCode[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) {
            qCell[tail] = ni; qDir[tail] = d; tail++;
          }
        }
        continue;
      }

      scratchFallen[idx] = 1;
      newlyFallen++;

      if (tc === 5) {
        const dL = (d + 3) & 3;
        const dR = (d + 1) & 3;
        let ny = y + dyByCode[d];
        let nx = x + dxByCode[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = d; tail++; }
        }
        ny = y + dyByCode[dL];
        nx = x + dxByCode[dL];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = dL; tail++; }
        }
        ny = y + dyByCode[dR];
        nx = x + dxByCode[dR];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = dR; tail++; }
        }
      } else {
        const emit = tc === 0 ? d : tc - 1;
        const ny = y + dyByCode[emit];
        const nx = x + dxByCode[emit];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = emit; tail++; }
        }
      }
    }
    return newlyFallen;
  };

  /** @type {Set<string>} */
  const visited = new Set([encodeState(startFallen)]);
  /** @type {{ state: Uint8Array; standing: number; firstMove: { y: number; x: number; dir: Dir } | null }[]} */
  let frontier = [{ state: startFallen, standing: startStanding, firstMove: null }];
  let totalExpanded = 0;

  for (let depth = 1; depth <= remainingPushes; depth++) {
    const pushesLeft = remainingPushes - depth;
    /** @type {{ state: Uint8Array; standing: number; firstMove: { y: number; x: number; dir: Dir } }[]} */
    const nextFrontier = [];

    for (let fi = 0; fi < frontier.length; fi++) {
      const node = frontier[fi];
      const { state: st, standing, firstMove } = node;

      for (let pi = 0; pi < pLen; pi++) {
        const cellIdx = presentIdx[pi];
        if (st[cellIdx] === 1) continue;
        const tc = typeCode[cellIdx];
        const y = (cellIdx / W) | 0;
        const x = cellIdx - y * W;
        const dirsToTry = tc >= 1 && tc <= 4 ? [DIRS[tc - 1]] : DIRS;
        let testedDeadEnd = false;

        for (let di = 0; di < dirsToTry.length; di++) {
          const dir = dirsToTry[di];
          const hitsNeighbor = hasStandingNeighbor(level, st, y, x, dir);
          if (!hitsNeighbor) {
            if (pushesLeft === 0 && (standing > 1 || (tc === 6 && st[cellIdx] === 0))) continue;
            if (testedDeadEnd) continue;
            testedDeadEnd = true;
          }

          const fallenNow = simFast(st, cellIdx, dirCode[dir]);
          const rem = standing - fallenNow;
          const move = firstMove || { y, x, dir: resolveCellDir(level, y, x, dir) };
          if (rem === 0) return move;
          if (pushesLeft === 0) continue;

          const key = encodeState(scratchFallen);
          if (visited.has(key)) continue;
          visited.add(key);

          if (countStandingComponents(H, W, present, scratchFallen, pushesLeft, types) > pushesLeft) {
            continue;
          }
          nextFrontier.push({ state: new Uint8Array(scratchFallen), standing: rem, firstMove: move });
          totalExpanded++;
          if (totalExpanded >= maxStates) return null;
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) return null;
  }
  return null;
}

/**
 * Evaluate a hint request:
 * 1) Prefer the verified standard solution `sol` when the current board aligns with `sol[0..used-1]`.
 * 2) When the player diverged onto another valid branch, run the fast live residual solver within remaining pushes.
 * 3) Strict E07 compliance: if genuinely unsolvable within remaining pushes, return `OFF_PATH` without deducting a hint.
 * @param {CompiledLevel} level
 * @param {Uint8Array} currentFallen
 * @param {number} usedPushes
 * @param {number} hintsLeft
 * @param {number} [pushLimit]
 * @returns {{ ok: true; y: number; x: number; dir: Dir } | { ok: false; reason: 'NO_HINTS' | 'OFF_PATH' }}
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
    const liveMove = solveResidualHint(level, currentFallen, remainingPushes);
    if (liveMove) {
      return { ok: true, y: liveMove.y, x: liveMove.x, dir: liveMove.dir };
    }
  }
  return { ok: false, reason: 'OFF_PATH' };
}
