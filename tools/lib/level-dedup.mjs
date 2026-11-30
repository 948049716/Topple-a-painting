// @ts-check
import { DIRS } from '../../minigame/src/core/constants.js';

/**
 * Map expanded 34-color palette shade/highlight codes back to their base color family
 * so color-similarity & dominant-tone rotation detect visual color family duplicates.
 * @type {Record<string, string>}
 */
export const BASE_COLOR_FAMILY = {
  R: 'R', c: 'R', r: 'R', d: 'R',
  P: 'P', h: 'P', p: 'P',
  O: 'O', o: 'O',
  Y: 'Y', y: 'Y', z: 'Y',
  G: 'G', l: 'G', g: 'G',
  S: 'S', s: 'S', a: 'S', e: 'S',
  C: 'C', f: 'C',
  T: 'T', t: 'T',
  B: 'B', b: 'B',
  K: 'K',
  W: 'W',
  V: 'V', v: 'V', u: 'V', m: 'V',
  N: 'N', n: 'N', k: 'N'
};

/**
 * Group themes per docs/02 §5.1 (7 visual theme buckets).
 * @param {string} theme
 * @returns {string}
 */
export function normalizeThemeBucket(theme) {
  if (theme === '建筑' || theme === '交通') return '建筑与交通';
  return theme;
}

/**
 * Thresholds for cross-level deduplication (used by both offline generator & L3 gate).
 */
export const DEDUP_THRESHOLDS = {
  /** Reject if trimmed silhouette IoU (best across all 8 D4 symmetries + translations) reaches this */
  maxSilhouetteIoU: 0.90,
  /** Reject if silhouette IoU >= comboSilhouetteIoU AND base-color IoU >= comboColorIoU */
  comboSilhouetteIoU: 0.78,
  comboColorIoU: 0.62,
  /** Reject if two levels have identical trimmed dimensions/mask and share >= this ratio of special tiles */
  maxSpecialTileOverlap: 0.80
};

/**
 * Rotate a direction 90° clockwise `rot` times, optionally preceded by horizontal flip.
 * @param {string} d
 * @param {boolean} flipH
 * @param {number} rot
 * @returns {string}
 */
export function transformDir(d, flipH, rot) {
  if (!DIRS.includes(/** @type {any} */ (d))) return d;
  let cur = d;
  if (flipH) {
    if (cur === '>') cur = '<';
    else if (cur === '<') cur = '>';
  }
  const idx = DIRS.indexOf(/** @type {any} */ (cur));
  return DIRS[(idx + rot) % 4];
}

/**
 * Trim empty outer rows/columns from an art grid (and optional matching types grid & sol coords).
 * Guarantees translation invariance for all canonical fingerprints.
 * @param {string[]} art
 * @param {string[]} [types]
 * @param {[number, number, string][]} [sol]
 */
export function trimLevelGrid(art, types, sol) {
  const H = art.length;
  const W = art[0].length;
  let minY = H, maxY = -1, minX = W, maxX = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (art[y][x] !== '.') {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  if (maxY < minY) {
    return { H: 0, W: 0, art: [], types: [], sol: [] };
  }
  const nH = maxY - minY + 1;
  const nW = maxX - minX + 1;
  /** @type {string[]} */
  const tArt = [];
  /** @type {string[]} */
  const tTypes = [];
  for (let y = minY; y <= maxY; y++) {
    tArt.push(art[y].slice(minX, maxX + 1));
    if (types) {
      tTypes.push(types[y].slice(minX, maxX + 1));
    }
  }
  /** @type {[number, number, string][]} */
  const tSol = sol ? sol.map(([y, x, d]) => [y - minY, x - minX, d]) : [];
  return { H: nH, W: nW, art: tArt, types: tTypes, sol: tSol };
}

/**
 * Apply one of the 8 dihedral (D4) symmetries to a trimmed grid:
 * first optional horizontal flip (`flipH`), then `rot` (0..3) clockwise 90° rotations.
 * @param {number} H
 * @param {number} W
 * @param {string[]} art
 * @param {string[]} [types]
 * @param {[number, number, string][]} [sol]
 * @param {boolean} [flipH=false]
 * @param {number} [rot=0]
 */
export function applyD4(H, W, art, types, sol, flipH = false, rot = 0) {
  /** @param {number} y @param {number} x */
  const mapCoord = (y, x) => {
    let cy = y;
    let cx = flipH ? (W - 1 - x) : x;
    let curH = H;
    let curW = W;
    for (let r = 0; r < rot; r++) {
      const ny = cx;
      const nx = curH - 1 - cy;
      cy = ny;
      cx = nx;
      const tmp = curH;
      curH = curW;
      curW = tmp;
    }
    return { y: cy, x: cx, H: curH, W: curW };
  };

  const outH = (rot % 2 === 0) ? H : W;
  const outW = (rot % 2 === 0) ? W : H;
  /** @type {string[][]} */
  const outArt = Array.from({ length: outH }, () => new Array(outW).fill('.'));
  /** @type {string[][] | null} */
  const outTypes = types && types.length === H
    ? Array.from({ length: outH }, () => new Array(outW).fill(' '))
    : null;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const pt = mapCoord(y, x);
      outArt[pt.y][pt.x] = art[y][x];
      if (outTypes && types) {
        const ch = types[y][x];
        outTypes[pt.y][pt.x] = art[y][x] === '.' ? ' ' : transformDir(ch === ' ' ? '.' : ch, flipH, rot);
      }
    }
  }

  /** @type {[number, number, string][]} */
  const outSol = (sol || []).map(([y, x, d]) => {
    const pt = mapCoord(y, x);
    return [pt.y, pt.x, transformDir(d, flipH, rot)];
  });

  return {
    H: outH,
    W: outW,
    art: outArt.map(r => r.join('')),
    types: outTypes ? outTypes.map(r => r.join('')) : [],
    sol: outSol
  };
}

/**
 * Enumerate all 8 D4 symmetry variants of a trimmed level.
 * @param {string[]} art
 * @param {string[]} [types]
 * @param {[number, number, string][]} [sol]
 */
export function allD4Variants(art, types, sol) {
  const trimmed = trimLevelGrid(art, types, sol);
  const variants = [];
  for (const flipH of [false, true]) {
    for (let rot = 0; rot < 4; rot++) {
      variants.push(applyD4(trimmed.H, trimmed.W, trimmed.art, trimmed.types, trimmed.sol, flipH, rot));
    }
  }
  return variants;
}

/**
 * Normalize a level's name for duplicate comparison.
 * @param {string} name
 * @returns {string}
 */
export function normalizeLevelName(name) {
  return String(name || '').trim().replace(/[\s·\-_—]+/g, '');
}

/**
 * Compute dominant base color family and color distribution of an `art` grid.
 * @param {string[]} art
 */
export function getDominantColor(art) {
  /** @type {Record<string, number>} */
  const counts = {};
  let total = 0;
  for (const row of art) {
    for (const ch of row) {
      if (ch === '.') continue;
      const fam = BASE_COLOR_FAMILY[ch] || ch;
      counts[fam] = (counts[fam] || 0) + 1;
      total++;
    }
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    dominant: ranked[0]?.[0] || '',
    ratio: total > 0 && ranked[0] ? ranked[0][1] / total : 0,
    counts,
    distinctFamilies: ranked.length,
    total
  };
}

/**
 * Build D4- & translation-invariant canonical fingerprints for a level.
 * @param {{ levelId?: number; name: string; theme: string; art: string[]; types?: string[]; sol?: [number, number, string][] }} def
 */
export function computeLevelFingerprint(def) {
  const variants = allD4Variants(def.art, def.types, def.sol);
  const trimmed = variants[0]; // identity transform of trimmed grid

  let canonicalSilhouette = '';
  let canonicalColorArt = '';
  let canonicalTypes = '';
  let canonicalStructure = '';

  for (const v of variants) {
    const sil = `${v.H}x${v.W}:` + v.art.map(row => row.replace(/[^.]/g, '#')).join('/');
    const col = `${v.H}x${v.W}:` + v.art
      .map(row => [...row].map(ch => (ch === '.' ? '.' : (BASE_COLOR_FAMILY[ch] || ch))).join(''))
      .join('/');

    if (!canonicalSilhouette || sil < canonicalSilhouette) canonicalSilhouette = sil;
    if (!canonicalColorArt || col < canonicalColorArt) canonicalColorArt = col;

    if (v.types.length > 0) {
      const typ = `${v.H}x${v.W}:` + v.types.join('/');
      if (!canonicalTypes || typ < canonicalTypes) canonicalTypes = typ;

      const solStr = v.sol.map(([y, x, d]) => `${y},${x},${d}`).join(';');
      const struct = `${typ}|${solStr}`;
      if (!canonicalStructure || struct < canonicalStructure) canonicalStructure = struct;
    }
  }

  const dom = getDominantColor(def.art);
  return {
    levelId: def.levelId ?? 0,
    name: def.name,
    normName: normalizeLevelName(def.name),
    theme: def.theme,
    themeBucket: normalizeThemeBucket(def.theme),
    dominantColor: dom.dominant,
    dominantRatio: dom.ratio,
    distinctColorFamilies: dom.distinctFamilies,
    totalCells: dom.total,
    trimmedH: trimmed.H,
    trimmedW: trimmed.W,
    trimmed,
    variants,
    canonicalSilhouette,
    canonicalColorArt,
    canonicalTypes,
    canonicalStructure
  };
}

/**
 * Compute maximum D4 + translation similarity between two level fingerprints:
 * - `silhouetteIoU`: Jaccard similarity of occupied cells
 * - `colorIoU`: Jaccard similarity requiring matching base color family
 * - `specialOverlap`: fraction of special tiles (`^ > v < +`) matching in both position & direction
 *
 * @param {ReturnType<typeof computeLevelFingerprint>} a
 * @param {ReturnType<typeof computeLevelFingerprint>} b
 */
export function computePairSimilarity(a, b) {
  const A = a.trimmed;
  let bestSilhouetteIoU = 0;
  let bestColorIoU = 0;
  let bestComboScore = -1;
  let comboSil = 0;
  let comboCol = 0;
  let bestSpecialOverlap = 0;

  // Quick size-ratio upper bound: max possible IoU <= min(nA, nB) / max(nA, nB)
  const countA = a.totalCells;
  const countB = b.totalCells;

  // Deduplicate identical D4 variants of B to skip redundant symmetry checks
  /** @type {Set<string>} */
  const seenVar = new Set();

  for (const B of b.variants) {
    const vKey = `${B.H}x${B.W}:${B.art.join('/')}|${B.types.join('/')}`;
    if (seenVar.has(vKey)) continue;
    seenVar.add(vKey);

    // Slide B over A across all alignments where bounding boxes overlap substantially
    const minDy = -Math.floor(B.H * 0.35);
    const maxDy = A.H - Math.ceil(B.H * 0.65);
    const minDx = -Math.floor(B.W * 0.35);
    const maxDx = A.W - Math.ceil(B.W * 0.65);

    const dyFrom = Math.min(minDy, Math.floor((A.H - B.H) / 2));
    const dyTo = Math.max(maxDy, Math.ceil((A.H - B.H) / 2));
    const dxFrom = Math.min(minDx, Math.floor((A.W - B.W) / 2));
    const dxTo = Math.max(maxDx, Math.ceil((A.W - B.W) / 2));

    for (let dy = dyFrom; dy <= dyTo; dy++) {
      const y0 = Math.max(0, dy);
      const y1 = Math.min(A.H, dy + B.H);
      if (y1 <= y0) continue;

      for (let dx = dxFrom; dx <= dxTo; dx++) {
        const x0 = Math.max(0, dx);
        const x1 = Math.min(A.W, dx + B.W);
        if (x1 <= x0) continue;

        let interSil = 0;
        let interCol = 0;
        let interSpec = 0;
        let specA = 0;
        let specB = 0;

        for (let y = y0; y < y1; y++) {
          const rowA = A.art[y];
          const rowB = B.art[y - dy];
          const tRowA = A.types[y];
          const tRowB = B.types[y - dy];
          for (let x = x0; x < x1; x++) {
            const cA = rowA[x];
            const cB = rowB[x - dx];
            if (cA !== '.' && cB !== '.') {
              interSil++;
              if ((BASE_COLOR_FAMILY[cA] || cA) === (BASE_COLOR_FAMILY[cB] || cB)) {
                interCol++;
              }
              if (tRowA && tRowB) {
                const tpA = tRowA[x];
                const tpB = tRowB[x - dx];
                const isSpecA = tpA !== '.' && tpA !== ' ';
                const isSpecB = tpB !== '.' && tpB !== ' ';
                if (isSpecA && isSpecB && tpA === tpB) interSpec++;
              }
            }
          }
        }

        const union = countA + countB - interSil;
        const silIoU = union > 0 ? interSil / union : 0;
        const colIoU = union > 0 ? interCol / union : 0;

        if (silIoU > bestSilhouetteIoU) bestSilhouetteIoU = silIoU;
        if (colIoU > bestColorIoU) bestColorIoU = colIoU;
        const combo = silIoU * 0.55 + colIoU * 0.45;
        if (combo > bestComboScore) {
          bestComboScore = combo;
          comboSil = silIoU;
          comboCol = colIoU;
        }

        if (interSpec > 0 && A.types.length > 0 && B.types.length > 0) {
          if (specA === 0) {
            for (const row of A.types) for (const ch of row) if (ch !== '.' && ch !== ' ') specA++;
          }
          if (specB === 0) {
            for (const row of B.types) for (const ch of row) if (ch !== '.' && ch !== ' ') specB++;
          }
          const specUnion = specA + specB - interSpec;
          const spOverlap = specUnion > 0 ? interSpec / specUnion : 0;
          if (spOverlap > bestSpecialOverlap) bestSpecialOverlap = spOverlap;
        }
      }
    }
  }

  return {
    silhouetteIoU: bestSilhouetteIoU,
    colorIoU: bestColorIoU,
    comboSil,
    comboCol,
    specialOverlap: bestSpecialOverlap
  };
}

/**
 * Validate a single candidate level against an existing corpus of level fingerprints.
 * Useful inside offline generators to reject duplicate/too-similar levels before accepting.
 *
 * @param {{ levelId?: number; name: string; theme: string; art: string[]; types?: string[]; sol?: [number, number, string][] }} candidate
 * @param {ReturnType<typeof computeLevelFingerprint>[]} existing
 * @param {{
 *   checkRotation?: boolean;
 *   thresholds?: typeof DEDUP_THRESHOLDS;
 * }} [opts]
 */
export function checkCandidateAgainstCorpus(candidate, existing, opts = {}) {
  const th = opts.thresholds || DEDUP_THRESHOLDS;
  const fp = computeLevelFingerprint(candidate);
  /** @type {string[]} */
  const errors = [];

  for (const prev of existing) {
    if (fp.normName === prev.normName) {
      errors.push(`画名重复: "${fp.name}" 与 Lv.${prev.levelId} "${prev.name}"`);
    }
    if (fp.canonicalColorArt === prev.canonicalColorArt) {
      errors.push(`画面完全重复(含平移/旋转/镜像): 与 Lv.${prev.levelId} "${prev.name}"`);
    } else if (fp.canonicalSilhouette === prev.canonicalSilhouette) {
      errors.push(`剪影完全重复(含平移/旋转/镜像): 与 Lv.${prev.levelId} "${prev.name}"`);
    } else {
      const sim = computePairSimilarity(fp, prev);
      if (sim.silhouetteIoU >= th.maxSilhouetteIoU) {
        errors.push(
          `剪影相似度超限(${(sim.silhouetteIoU * 100).toFixed(1)}% >= ${(th.maxSilhouetteIoU * 100).toFixed(0)}%): 与 Lv.${prev.levelId} "${prev.name}"`
        );
      } else if (sim.comboSil >= th.comboSilhouetteIoU && sim.comboCol >= th.comboColorIoU) {
        errors.push(
          `画面相似度超限(剪影${(sim.comboSil * 100).toFixed(1)}% / 配色${(sim.comboCol * 100).toFixed(1)}%): 与 Lv.${prev.levelId} "${prev.name}"`
        );
      }
      if (
        fp.canonicalTypes &&
        prev.canonicalTypes &&
        sim.silhouetteIoU >= 0.85 &&
        sim.specialOverlap >= th.maxSpecialTileOverlap
      ) {
        errors.push(
          `机关布局重叠度过高(${(sim.specialOverlap * 100).toFixed(1)}%): 与 Lv.${prev.levelId} "${prev.name}"`
        );
      }
    }

    if (fp.canonicalTypes && prev.canonicalTypes) {
      if (fp.canonicalTypes === prev.canonicalTypes) {
        errors.push(`牌型布局指纹重复(含D4对称): 与 Lv.${prev.levelId} "${prev.name}"`);
      }
      if (fp.canonicalStructure === prev.canonicalStructure) {
        errors.push(`牌型+标准解结构指纹重复(含D4对称): 与 Lv.${prev.levelId} "${prev.name}"`);
      }
    }
  }

  if (opts.checkRotation && existing.length > 0) {
    const prev1 = existing[existing.length - 1];
    const prev2 = existing.length >= 2 ? existing[existing.length - 2] : null;
    if (fp.themeBucket === prev1.themeBucket) {
      errors.push(`题材轮换违规: 与前一关 Lv.${prev1.levelId} 同属「${fp.themeBucket}」`);
    } else if (prev2 && fp.themeBucket === prev2.themeBucket) {
      errors.push(`题材轮换违规(连续3关内重复): 与 Lv.${prev2.levelId} 同属「${fp.themeBucket}」`);
    }
    if (fp.dominantColor && fp.dominantColor === prev1.dominantColor) {
      errors.push(`主色调连排违规: 与 Lv.${prev1.levelId} 同为「${fp.dominantColor}」主调`);
    }
  }

  return { ok: errors.length === 0, errors, fingerprint: fp };
}

/**
 * Audit an entire ordered list of levels for:
 * 1) Duplicate names & canonical D4 art / fuzzy similarity;
 * 2) Duplicate D4 board types & solution structural fingerprints;
 * 3) Theme 3-level window rotation & adjacent dominant-color non-repetition
 *    (strictly enforced for levels with `levelId >= rotationEnforceFromId`, while
 *     reporting any historical v1.0.0 launch-pack exceptions as legacy notes).
 *
 * @param {{ levelId: number; name: string; theme: string; art: string[]; types?: string[]; sol?: [number, number, string][] }[]} levels
 * @param {{ rotationEnforceFromId?: number; thresholds?: typeof DEDUP_THRESHOLDS }} [opts]
 */
export function auditLevelPackDedup(levels, opts = {}) {
  const rotationEnforceFromId = opts.rotationEnforceFromId ?? 21;
  const th = opts.thresholds || DEDUP_THRESHOLDS;

  const fps = levels.map(computeLevelFingerprint);
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const legacyNotes = [];

  let maxSilPair = { a: 0, b: 0, sil: 0, col: 0 };
  let maxColPair = { a: 0, b: 0, sil: 0, col: 0 };

  for (let i = 0; i < fps.length; i++) {
    const cur = fps[i];
    for (let j = 0; j < i; j++) {
      const prev = fps[j];
      if (cur.normName === prev.normName) {
        errors.push(`Lv.${cur.levelId} 与 Lv.${prev.levelId} 画名重复: "${cur.name}"`);
      }
      if (cur.canonicalColorArt === prev.canonicalColorArt) {
        errors.push(`Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 画面完全重复(含平移/旋转/镜像)`);
      } else if (cur.canonicalSilhouette === prev.canonicalSilhouette) {
        errors.push(`Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 剪影完全重复(含平移/旋转/镜像)`);
      } else {
        const sim = computePairSimilarity(cur, prev);
        if (sim.silhouetteIoU > maxSilPair.sil) {
          maxSilPair = { a: prev.levelId, b: cur.levelId, sil: sim.silhouetteIoU, col: sim.colorIoU };
        }
        if (sim.colorIoU > maxColPair.col) {
          maxColPair = { a: prev.levelId, b: cur.levelId, sil: sim.silhouetteIoU, col: sim.colorIoU };
        }
        if (sim.silhouetteIoU >= th.maxSilhouetteIoU) {
          errors.push(
            `Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 剪影相似度 ${(sim.silhouetteIoU * 100).toFixed(1)}% >= ${(th.maxSilhouetteIoU * 100).toFixed(0)}%`
          );
        } else if (sim.comboSil >= th.comboSilhouetteIoU && sim.comboCol >= th.comboColorIoU) {
          errors.push(
            `Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 画面相似度过高(剪影 ${(sim.comboSil * 100).toFixed(1)}%, 配色 ${(sim.comboCol * 100).toFixed(1)}%)`
          );
        }
        if (
          cur.canonicalTypes &&
          prev.canonicalTypes &&
          sim.silhouetteIoU >= 0.85 &&
          sim.specialOverlap >= th.maxSpecialTileOverlap
        ) {
          errors.push(
            `Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 机关布局重叠度 ${(sim.specialOverlap * 100).toFixed(1)}% >= ${(th.maxSpecialTileOverlap * 100).toFixed(0)}%`
          );
        }
      }

      if (cur.canonicalTypes && prev.canonicalTypes) {
        if (cur.canonicalTypes === prev.canonicalTypes) {
          errors.push(`Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 牌型布局指纹重复(含D4对称)`);
        }
        if (cur.canonicalStructure === prev.canonicalStructure) {
          errors.push(`Lv.${cur.levelId}(${cur.name}) 与 Lv.${prev.levelId}(${prev.name}) 牌型+标准解结构指纹重复(含D4对称)`);
        }
      }
    }

    // Rotation rules: 3-consecutive-level distinct theme & adjacent distinct dominant color
    if (i >= 1) {
      const prev1 = fps[i - 1];
      const enforce = cur.levelId >= rotationEnforceFromId;
      const pushIssue = (msg) => {
        if (enforce) errors.push(msg);
        else legacyNotes.push(msg);
      };

      if (cur.themeBucket === prev1.themeBucket) {
        pushIssue(`Lv.${prev1.levelId}(${prev1.name}) → Lv.${cur.levelId}(${cur.name}) 连续题材重复: 「${cur.themeBucket}」`);
      } else if (i >= 2 && cur.themeBucket === fps[i - 2].themeBucket) {
        pushIssue(
          `Lv.${fps[i - 2].levelId}(${fps[i - 2].name}) / Lv.${cur.levelId}(${cur.name}) 在连续3关内题材重复: 「${cur.themeBucket}」`
        );
      }

      if (cur.dominantColor && cur.dominantColor === prev1.dominantColor) {
        pushIssue(`Lv.${prev1.levelId}(${prev1.name}) → Lv.${cur.levelId}(${cur.name}) 主色调连排重复: 「${cur.dominantColor}」`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    legacyNotes,
    stats: {
      totalChecked: fps.length,
      maxSilPair,
      maxColPair
    }
  };
}
