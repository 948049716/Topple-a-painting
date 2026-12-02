// @ts-check
import { DIRS, DV } from './constants.js';

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').DominoCellType} DominoCellType */
/** @typedef {import('../../../types/domain.d.ts').LevelDef} LevelDef */
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').CascadeEvent} CascadeEvent */
/** @typedef {import('../../../types/domain.d.ts').SimulateResult} SimulateResult */

/**
 * Rotate direction 90 degrees counter-clockwise.
 * @param {Dir} d
 * @returns {Dir}
 */
export function turnLeft(d) {
  return DIRS[(DIRS.indexOf(d) + 3) % 4];
}

/**
 * Rotate direction 90 degrees clockwise.
 * @param {Dir} d
 * @returns {Dir}
 */
export function turnRight(d) {
  return DIRS[(DIRS.indexOf(d) + 1) % 4];
}

/**
 * Compile a declarative LevelDef JSON into flat typed arrays for fast simulation.
 * @param {LevelDef} def
 * @returns {CompiledLevel}
 */
export function compileLevel(def) {
  const H = def.art.length;
  const W = def.art[0].length;
  const present = new Uint8Array(W * H);
  /** @type {DominoCellType[]} */
  const types = new Array(W * H).fill(null);
  /** @type {(string | null)[]} */
  const colors = new Array(W * H).fill(null);
  let total = 0;
  let hasHeavy = false;
  let hasBridge = false;

  for (let y = 0; y < H; y++) {
    const aRow = def.art[y];
    const tRow = def.types[y];
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const ch = aRow[x];
      if (ch !== '.') {
        present[i] = 1;
        colors[i] = ch;
        const tc = tRow[x];
        const tp = /** @type {DominoCellType} */ (tc === ' ' ? '.' : tc);
        types[i] = tp;
        if (tp === '2') hasHeavy = true;
        if (tp === '=') {
          hasBridge = true;
        } else {
          // Per docs/01 §4.2: bridge tiles do not fall and do not count toward required clear total
          total++;
        }
      }
    }
  }
  return { def, H, W, present, types, colors, total, hasHeavy, hasBridge };
}

/**
 * Shared deterministic BFS domino cascade simulator (used by runtime, generator & verifier).
 * Pure function: does not mutate `fallen`.
 *
 * State encoding in `fallen` (`Uint8Array`):
 * - `0`: standing untouched (or bridge idle)
 * - `1`: fallen (toppled, blocks future waves)
 * - `2`: heavy domino (`'2'`) cracked after 1st impact (1 hit left, still standing!)
 *
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @param {number} y0
 * @param {number} x0
 * @param {Dir} d0
 * @returns {SimulateResult}
 */
export function simulatePush(H, W, present, types, fallen, y0, x0, d0) {
  const nextFallen = new Uint8Array(fallen);
  /** @type {CascadeEvent[]} */
  const events = [];
  /** @type {[number, number, Dir, number][]} */
  const queue = [[y0, x0, d0, 0]];
  let maxLayer = 0;

  for (let qi = 0; qi < queue.length; qi++) {
    const [y, x, d, layer] = queue[qi];
    if (y < 0 || x < 0 || y >= H || x >= W) continue;
    const i = y * W + x;
    if (!present[i]) continue;

    const tp = types[i];
    // Bridge domino ('='): passes wave straight across without falling or blocking
    if (tp === '=') {
      events.push({ cellIndex: i, y, x, fallDir: d, layer, kind: 'bridge' });
      if (layer > maxLayer) maxLayer = layer;
      const [dy, dx] = DV[d];
      queue.push([y + dy, x + dx, d, layer + 1]);
      continue;
    }

    if (nextFallen[i] === 1) continue;

    // Heavy domino ('2'): requires 2 hits — 1st hit cracks (0 -> 2) and absorbs branch; 2nd hit topples (2 -> 1)
    if (tp === '2') {
      if (nextFallen[i] === 0) {
        nextFallen[i] = 2;
        events.push({ cellIndex: i, y, x, fallDir: d, layer, kind: 'crack' });
        if (layer > maxLayer) maxLayer = layer;
        continue;
      }
      nextFallen[i] = 1;
      events.push({ cellIndex: i, y, x, fallDir: d, layer, kind: 'fall' });
      if (layer > maxLayer) maxLayer = layer;
      const [dy, dx] = DV[d];
      queue.push([y + dy, x + dx, d, layer + 1]);
      continue;
    }

    nextFallen[i] = 1;
    /** @type {Dir} */
    const fallDir = (tp === '.' || tp === '+' || tp === null) ? d : tp;
    events.push({ cellIndex: i, y, x, fallDir, layer, kind: 'fall' });
    if (layer > maxLayer) maxLayer = layer;

    /** @type {Dir[]} */
    const emits = tp === '+' ? [d, turnLeft(d), turnRight(d)] : [fallDir];
    for (const e of emits) {
      const [dy, dx] = DV[e];
      queue.push([y + dy, x + dx, e, layer + 1]);
    }
  }
  return { nextFallen, events, maxLayer };
}

/**
 * Count standing required dominoes remaining on the board (bridges `'='` excluded; cracked heavy `'2'` included).
 * @param {Uint8Array} present
 * @param {Uint8Array} fallen
 * @param {readonly DominoCellType[]} [types]
 * @returns {number}
 */
export function countStanding(present, fallen, types) {
  let left = 0;
  for (let i = 0; i < present.length; i++) {
    if (!present[i]) continue;
    if (types && types[i] === '=') continue;
    if (fallen[i] !== 1) left++;
  }
  return left;
}

/**
 * Enumerate all legal pushes from a given fallen state (bridges `'='` cannot be directly pushed).
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @returns {[number, number, Dir][]}
 */
export function listLegalPushes(H, W, present, types, fallen) {
  /** @type {[number, number, Dir][]} */
  const out = [];
  for (let i = 0; i < H * W; i++) {
    if (!present[i] || fallen[i] === 1) continue;
    const t = types[i];
    if (t === '=') continue;
    const y = Math.floor(i / W);
    const x = i % W;
    if (t === '.' || t === '+' || t === '2' || t === null) {
      for (const d of DIRS) out.push([y, x, d]);
    } else {
      out.push([y, x, t]);
    }
  }
  return out;
}

/**
 * Count 4-connected components of still-standing required dominoes (allowing traversal across `'='` bridges),
 * stopping early once `cap` is exceeded.
 * Admissible lower bound on pushes still required (a single push can only traverse standing dominoes & bridges).
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {Uint8Array} fallen
 * @param {number} [cap=Infinity]
 * @param {readonly DominoCellType[]} [types]
 * @returns {number}
 */
export function countStandingComponents(H, W, present, fallen, cap = Infinity, types) {
  const n = H * W;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  let comps = 0;
  for (let s = 0; s < n; s++) {
    if (!present[s] || fallen[s] === 1 || seen[s]) continue;
    if (types && types[s] === '=') continue;
    comps++;
    if (comps > cap) return comps;
    let sp = 0;
    stack[sp++] = s;
    seen[s] = 1;
    while (sp > 0) {
      const u = stack[--sp];
      const y = (u / W) | 0;
      const x = u - y * W;
      if (y > 0) {
        const v = u - W;
        if (present[v] && !seen[v] && (fallen[v] !== 1 || (types && types[v] === '='))) { seen[v] = 1; stack[sp++] = v; }
      }
      if (y < H - 1) {
        const v = u + W;
        if (present[v] && !seen[v] && (fallen[v] !== 1 || (types && types[v] === '='))) { seen[v] = 1; stack[sp++] = v; }
      }
      if (x > 0) {
        const v = u - 1;
        if (present[v] && !seen[v] && (fallen[v] !== 1 || (types && types[v] === '='))) { seen[v] = 1; stack[sp++] = v; }
      }
      if (x < W - 1) {
        const v = u + 1;
        if (present[v] && !seen[v] && (fallen[v] !== 1 || (types && types[v] === '='))) { seen[v] = 1; stack[sp++] = v; }
      }
    }
  }
  return comps;
}

/**
 * Check if pushing cell `(y, x)` in direction `dir` reaches at least one standing domino (crossing bridges if any).
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @param {number} y
 * @param {number} x
 * @param {Dir} dir
 * @returns {boolean}
 */
function hasStandingTarget(H, W, present, types, fallen, y, x, dir) {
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
    return checkRay(dir) || checkRay(turnLeft(dir)) || checkRay(turnRight(dir));
  }
  const emit = (tp === '.' || tp === '2' || tp === null) ? dir : /** @type {Dir} */ (tp);
  return checkRay(emit);
}

/**
 * Exact BFS solvability check within at most `k` pushes from `startFallen`.
 * Supports all domino types including Heavy (`'2'`) and Bridge (`'='`) with zero false negatives.
 * @param {CompiledLevel} level
 * @param {Uint8Array} startFallen
 * @param {number} k
 * @param {number} [maxStates=400000]
 * @returns {boolean | null}
 */
export function isSolvableWithin(level, startFallen, k, maxStates = 400000) {
  const { H, W, present, types, hasHeavy } = level;
  const n = H * W;
  const startStanding = countStanding(present, startFallen, types);
  if (startStanding === 0) return true;
  if (k <= 0) return false;
  if (countStandingComponents(H, W, present, startFallen, k, types) > k) return false;

  // Compact state encoding (1 bit per non-bridge cell; plus 1 bit per heavy cell for cracked state `2`)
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

  // Pre-allocated scratch buffers for zero-GC cascade simulation inside BFS
  const qCap = Math.max(n * 8, 1024);
  const qCell = new Int32Array(qCap);
  const qDir = new Uint8Array(qCap);
  const scratchFallen = new Uint8Array(n);
  const dirCode = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  const dyByCode = [-1, 0, 1, 0];
  const dxByCode = [0, 1, 0, -1];
  // 0=., 1=^, 2=>, 3=v, 4=<, 5=+, 6=heavy('2'), 7=bridge('=')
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
   * Simulate push into `scratchFallen`, returning total newly fallen required dominoes.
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
        // Bridge: pass straight through without falling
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
  /** @type {{ state: Uint8Array; standing: number }[]} */
  let frontier = [{ state: startFallen, standing: startStanding }];

  for (let depth = 1; depth <= k; depth++) {
    const pushesLeft = k - depth;
    /** @type {{ state: Uint8Array; standing: number }[]} */
    const nextFrontier = [];

    for (let fi = 0; fi < frontier.length; fi++) {
      const { state: st, standing } = frontier[fi];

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
          const hitsNeighbor = hasStandingTarget(H, W, present, types, st, y, x, dir);
          if (!hitsNeighbor) {
            if (pushesLeft === 0 && (standing > 1 || (tc === 6 && st[cellIdx] === 0))) continue;
            if (testedDeadEnd) continue;
            testedDeadEnd = true;
          }

          const fallenNow = simFast(st, cellIdx, dirCode[dir]);
          const rem = standing - fallenNow;
          if (rem === 0) return true;
          if (pushesLeft === 0) continue;

          const key = encodeState(scratchFallen);
          if (visited.has(key)) continue;
          visited.add(key);

          if (countStandingComponents(H, W, present, scratchFallen, pushesLeft, types) > pushesLeft) {
            continue;
          }
          nextFrontier.push({ state: new Uint8Array(scratchFallen), standing: rem });
          if (nextFrontier.length > maxStates) return null;
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) return false;
  }
  return false;
}
