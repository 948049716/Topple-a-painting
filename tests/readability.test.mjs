// P3 pixel-art recognizability pass: contrast seams, framed victory masterpiece, same-color reveal
// bridges, theme mystery title & gallery silhouette teaser — all verified across the 4 skins.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LEVEL_PACK_FILES, SKINS } from '../minigame/src/core/constants.js';
import { GameEngine } from '../minigame/src/core/engine.js';
import { SaveManager } from '../minigame/src/core/save.js';
import { compileLevel } from '../minigame/src/core/simulator.js';
import { drawArtFinish, drawArtSeams, getArtSeamColor } from '../minigame/src/renderer/art-contour.js';
import {
  WIN_FRAME_MAX_SCALE,
  WIN_MAT_COLORS,
  drawFramedMasterpiece,
  drawSettledBridges,
  ensureFusedCache,
  getWinFrameLayout
} from '../minigame/src/renderer/board-renderer.js';
import { CanvasRenderer } from '../minigame/src/renderer/canvas-renderer.js';
import { victoryTag, victoryTier, victoryPanelTop } from '../minigame/src/renderer/victory.js';
import { UI_COLORS } from '../minigame/src/renderer/ui-tokens.js';
import { drawWinPanel, getMysteryTitle } from '../minigame/src/renderer/screens/play-hud.js';
import { UIAtlas } from '../minigame/src/renderer/ui-atlas.js';
import { drawMiniSilhouette } from '../minigame/src/renderer/ui-widgets.js';
import { LEVEL_SOURCES as SOURCES_021_050 } from '../design/levels/levels_021_050.src.mjs';
import { LEVEL_SOURCES as SOURCES_051_100 } from '../design/levels/levels_051_100.src.mjs';
import { checkLevelStyleRatchet, checkSourcePackSync, hashLevelArt } from '../tools/lib/level-style.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = LEVEL_PACK_FILES.flatMap(rel =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'minigame', rel), 'utf8'))
);

/** Recording 2D context: tracks fillStyle at each fill / fillRect and every drawImage. */
function makeRecCtx() {
  let fillStyle = '#000000';
  const rec = { fillRects: /** @type {any[]} */ ([]), pathFills: /** @type {string[]} */ ([]), drawImages: /** @type {any[]} */ ([]) };
  const ctx = /** @type {any} */ ({
    rec,
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = v; },
    strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt', globalAlpha: 1,
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {},
    quadraticCurveTo() {}, ellipse() {}, rect() {}, clip() {}, stroke() {}, fillText() {}, strokeText() {},
    fill() { rec.pathFills.push(fillStyle); },
    fillRect(x, y, w, h) { rec.fillRects.push({ x, y, w, h, fillStyle }); },
    drawImage(img, ...a) { rec.drawImages.push({ img, a }); },
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {}
  });
  return ctx;
}

function makePlatform() {
  return /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeRecCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeRecCtx() }),
    getViewportMetrics: () => ({
      width: 360, height: 760, dpr: 2, safeTop: 44, safeBottom: 20,
      capsuleRect: { left: 266, top: 48, right: 353, bottom: 80, width: 87, height: 32 }
    })
  });
}

function makeEngine() {
  const map = new Map();
  const sm = new SaveManager({
    readStorage: k => (map.has(k) ? map.get(k) : null),
    writeStorage: (k, v) => { map.set(k, v); }
  });
  sm.load();
  return new GameEngine(LEVELS, sm);
}

test('Art seams: contrasting neighbors get a darkened seam, same-material tones stay seamless', () => {
  assert.equal(getArtSeamColor('K', 'K'), null, 'identical colors never get a seam');
  assert.equal(getArtSeamColor('C', 'f'), null, 'cream vs warm-paper (same material) stays seamless');
  assert.equal(getArtSeamColor(null, 'W'), null);
  const kw = getArtSeamColor('W', 'K');
  assert.ok(typeof kw === 'string' && kw.startsWith('rgba('), 'white vs charcoal must separate');
  assert.equal(getArtSeamColor('K', 'W'), kw, 'seam color is order independent');
  assert.ok(getArtSeamColor('S', 'B'), 'sky blue vs wood brown (hue + value change) must separate');

  // Every level's fused painting draws seams purely with fillRect (zero drawImage) and only on boundaries
  let total = 0;
  for (const def of LEVELS) {
    const lv = compileLevel(def);
    const ctx = makeRecCtx();
    const px = Array.from({ length: lv.W + 1 }, (_, i) => i * 20);
    const py = Array.from({ length: lv.H + 1 }, (_, j) => j * 20);
    const n = drawArtSeams(ctx, lv.colors, lv.W, lv.H, px, py, 1.6);
    assert.equal(ctx.rec.drawImages.length, 0);
    assert.equal(ctx.rec.fillRects.length, n);
    for (const fr of ctx.rec.fillRects) assert.ok(fr.w > 0 && fr.h > 0, `Lv.${def.levelId} seam rect must be positive`);
    total += n;
  }
  assert.ok(total > 1000, `seams must appear across the 100-level corpus (got ${total})`);
});

test('Finished art lights the edges of color patches without outlining every pixel', () => {
  const ctx = makeRecCtx();
  const tile = { W: 3, H: 2, colors: ['O', 'O', null, 'O', 'O', 'K'] };
  drawArtFinish(ctx, tile, [0, 10, 20, 30], [0, 10, 20], 10);
  const fills = style => ctx.rec.fillRects.filter(fr => fr.fillStyle === style);
  const ink = UI_COLORS.pixel;
  assert.deepEqual(fills(ink.fusedTopHighlight).map(f => f.y), [0, 0]);
  assert.deepEqual(fills(ink.fusedLeftLight).map(f => f.x), [0, 0, 20]);
  assert.ok(fills(ink.fusedBotShadow).every(f => f.y + f.h === 20));
  assert.equal(fills(ink.fusedGlint).length, 1);
  assert.ok(ctx.rec.fillRects.every(f => f.y >= 10 || f.x + f.w <= 20), 'empty corner stays clear');

  const small = makeRecCtx();
  drawArtFinish(small, tile, [0, 3, 6, 9], [0, 3, 6], 3);
  assert.deepEqual(new Set(small.rec.fillRects.map(f => f.fillStyle)),
    new Set([ink.fusedTopHighlight, ink.fusedBotShadow]));
});

test('ensureFusedCache bakes seams into the finished painting with zero drawImage', () => {
  const lv = compileLevel(LEVELS.find(l => l.levelId === 14));
  const offCtxs = [];
  const r = /** @type {any} */ ({
    platform: { createOffscreenCanvas: (w, h) => { const c = makeRecCtx(); offCtxs.push(c); return { width: w, height: h, getContext: () => c }; } },
    vp: { dpr: 3 }, scale: 1, board: { cellSize: 19, gap: 1.5 }, fusedCache: null, fusedCacheKey: ''
  });
  ensureFusedCache(r, lv);
  const c = offCtxs[0];
  assert.equal(c.rec.drawImages.length, 0);
  assert.ok(c.rec.fillRects.some(fr => String(fr.fillStyle).startsWith('rgba(') && (fr.w < 3 || fr.h < 3)),
    'fused cache must contain thin rgba() seam strips');
});

test('Framed victory masterpiece fits inside the board frame & uses each skin\'s own mat tint (all 4 skins)', () => {
  const ids = [1, 2, 14, 48, 50, 99, 100];
  for (const skin of SKINS) {
    for (const id of ids) {
      const engine = makeEngine();
      if (!engine.save.data.unlockedSkins.includes(skin.id)) engine.save.data.unlockedSkins.push(skin.id);
      assert.ok(engine.equipSkin(skin.id));
      engine.save.data.highestUnlockedLevel = 100;
      assert.ok(engine.loadLevelById(id));
      const renderer = new CanvasRenderer(makePlatform(), engine, new UIAtlas(makePlatform()));
      renderer.screen = 'play';
      renderer.recomputeBoardMetrics();
      const level = engine.currentLevel();
      const L = getWinFrameLayout(renderer, level);
      const b = renderer.board;
      assert.ok(L.scale > 0.4 && L.scale <= WIN_FRAME_MAX_SCALE + 1e-9, `[${skin.id}] Lv.${id} scale ${L.scale}`);
      const deco = L.matPad + L.border;
      const fx0 = L.cx - L.artW * L.scale / 2 - deco;
      const fx1 = L.cx + L.artW * L.scale / 2 + deco;
      const fy0 = L.cy + 1.5 - L.artH * L.scale / 2 - deco;
      const fy1 = L.cy + 1.5 + L.artH * L.scale / 2 + deco;
      assert.ok(fx0 >= b.frameX + 8 && fx1 <= b.frameX + b.frameW - 8, `[${skin.id}] Lv.${id} frame must stay inside board horizontally`);
      assert.ok(fy0 >= b.frameY + 20 && fy1 <= b.frameY + b.frameH, `[${skin.id}] Lv.${id} frame must stay inside board vertically`);

      const ctx = makeRecCtx();
      drawFramedMasterpiece(renderer, ctx, level, skin, 1, 1);
      assert.ok(ctx.rec.fillRects.some(fr => fr.fillStyle === WIN_MAT_COLORS[skin.id]), `[${skin.id}] must paint its own mat tint`);
      assert.equal(ctx.rec.drawImages.length, 1, 'exactly one crisp fused-painting blit');
      const [, , dw, dh] = ctx.rec.drawImages[0].a;
      assert.ok(dw > 0 && dh > 0, 'drawImage sizes must be > 0 (iOS CoreGraphics safety)');

      // Full render pass in the completed state must not throw for any skin
      renderer.winFusionComplete = true;
      renderer.render(5000, 0.016);
    }
  }
});

test('Same-color reveal bridges only join revealed neighbors that share a color', () => {
  const lv = compileLevel(LEVELS.find(l => l.levelId === 2));
  const r = /** @type {any} */ ({ board: { cellSize: 24, gap: 3 }, visualDown: new Uint8Array(lv.W * lv.H) });
  let i0 = -1;
  for (let i = 0; i < lv.W * lv.H && i0 < 0; i++) {
    const x = i % lv.W;
    if (x + 1 < lv.W && lv.present[i] && lv.present[i + 1] && lv.colors[i] === lv.colors[i + 1]) i0 = i;
  }
  assert.ok(i0 >= 0, 'Lv.2 heart must contain a same-color horizontal pair');
  const ctx = makeRecCtx();
  r.visualDown[i0] = 1;
  assert.equal(drawSettledBridges(r, ctx, lv, i0, true), 0, 'no bridge toward a still-standing neighbor');
  r.visualDown[i0 + 1] = 1;
  assert.equal(drawSettledBridges(r, ctx, lv, i0, false) >= 1, true, 'bridge toward a revealed same-color neighbor');
  assert.equal(ctx.rec.drawImages.length, 0);

  // Different colors never bridge
  const lv14 = compileLevel(LEVELS.find(l => l.levelId === 14));
  const r2 = /** @type {any} */ ({ board: { cellSize: 19, gap: 1.5 }, visualDown: new Uint8Array(lv14.W * lv14.H).fill(1) });
  const ctx2 = makeRecCtx();
  let bridges = 0;
  for (let i = 0; i < lv14.W * lv14.H; i++) if (lv14.present[i]) bridges += drawSettledBridges(r2, ctx2, lv14, i, false);
  let samePairs = 0;
  for (let i = 0; i < lv14.W * lv14.H; i++) {
    if (!lv14.colors[i]) continue;
    const x = i % lv14.W;
    if (x + 1 < lv14.W && lv14.colors[i + 1] === lv14.colors[i]) samePairs++;
    if (i + lv14.W < lv14.W * lv14.H && lv14.colors[i + lv14.W] === lv14.colors[i]) samePairs++;
  }
  assert.equal(bridges, samePairs, 'bridges must equal the number of same-color adjacent revealed pairs');
});

test('Mystery title reveals only the theme category & gallery teaser draws a crisp silhouette', () => {
  assert.equal(getMysteryTitle({ theme: '动物' }), '动物·??');
  assert.equal(getMysteryTitle({ theme: '' }), '??');
  assert.equal(getMysteryTitle({}), '??');
  for (const def of LEVELS) assert.ok(typeof def.theme === 'string' && def.theme.length > 0, `Lv.${def.levelId} needs a theme`);

  const lv = compileLevel(LEVELS.find(l => l.levelId === 92));
  const ctx = makeRecCtx();
  assert.ok(drawMiniSilhouette(ctx, lv, 0, 0, 60, 60, '#d9b98a', '#6b3b18'));
  assert.equal(ctx.rec.drawImages.length, 0);
  const presentCount = Array.from(lv.present).filter(Boolean).length;
  assert.equal(ctx.rec.fillRects.length, presentCount * 2, 'contour + fill per present cell (incl. bridge tiles)');
  const fills = new Set(ctx.rec.fillRects.map(f => f.fillStyle));
  assert.deepEqual([...fills].sort(), ['#6b3b18', '#d9b98a'], 'silhouette must not leak any artwork colors');
});

test('Style Ratchet Gate rejects new/modified bloated art, expires exemptions on edit & enforces ratchet shrinking', () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'design/level_style_baseline.json'), 'utf8')).legacyExemptions;
  // 1) Production baseline is cleared to 0 legacy exemptions & all 100 levels pass strictly
  assert.equal(Object.keys(baseline).length, 0, 'All 100 production levels must be strict-clean with 0 legacy exemptions');
  for (const def of LEVELS) {
    const res = checkLevelStyleRatchet(def, baseline);
    assert.equal(res.ok, true, `Lv.${def.levelId} failed style ratchet: ${res.errors.join('; ')}`);
    assert.equal(res.exempted, false, `Lv.${def.levelId} must not rely on a legacy exemption`);
  }

  // 2) Brand-new level with >7 colors is hard-rejected
  const bloatedNew = checkLevelStyleRatchet(
    { levelId: 101, name: '彩虹杂色', art: ['ROYG', 'SPCT', 'BKWR', 'ROYG'] },
    baseline
  );
  assert.equal(bloatedNew.ok, false);
  assert.ok(bloatedNew.errors.some(e => e.includes('colors=11>7')));

  // 3) Brand-new level with >10% muddy low-contrast seams (W #ffffff vs f #fff4de) is hard-rejected
  const muddyNew = checkLevelStyleRatchet(
    { levelId: 102, name: '浑浊奶白', art: ['WfWf', 'fWfW', 'WfWf', 'fWfW'] },
    baseline
  );
  assert.equal(muddyNew.ok, false);
  assert.ok(muddyNew.errors.some(e => e.includes('muddy-seams=')));

  // 4) Modifying a grandfathered legacy level immediately revokes its exemption
  const legacyOrig = ['ROYG', 'SPCT', 'BKWR', 'ROYG'];
  const syntheticBaseline = {
    '103': { artHash: hashLevelArt(legacyOrig), colors: 11, muddySeamPct: 0 }
  };
  assert.equal(checkLevelStyleRatchet({ levelId: 103, name: '旧画', art: legacyOrig }, syntheticBaseline).exempted, true);
  const editedArt = ['GOYR', 'SPCT', 'BKWR', 'ROYG'];
  assert.notEqual(hashLevelArt(editedArt), syntheticBaseline['103'].artHash);
  const expired = checkLevelStyleRatchet({ levelId: 103, name: '旧画', art: editedArt }, syntheticBaseline);
  assert.equal(expired.ok, false, 'Edited legacy art must not keep baseline exemption');

  // 5) Clean level still listed in baseline fails (ratchet only shrinks)
  const lv2 = LEVELS.find(l => l.levelId === 2);
  const stale = checkLevelStyleRatchet(lv2, {
    '2': { artHash: hashLevelArt(lv2.art), colors: 2, muddySeamPct: 0 }
  });
  assert.equal(stale.ok, false);
  assert.ok(stale.errors.some(e => e.includes('remove stale entry')));
});

test('Source <-> Pack Sync Gate passes production corpus and catches limit/art/mechanic drift', () => {
  const sourceMap = new Map([...SOURCES_021_050, ...SOURCES_051_100].map(s => [s.levelId, s]));
  const prod = checkSourcePackSync(LEVELS, sourceMap);
  assert.equal(prod.ok, true, `Production source/pack drift: ${prod.errors.join('; ')}`);

  // Catch limit drift
  const badLimitMap = new Map(sourceMap);
  badLimitMap.set(34, { ...sourceMap.get(34), limit: 2 });
  const rLimit = checkSourcePackSync(LEVELS, badLimitMap);
  assert.equal(rLimit.ok, false);
  assert.ok(rLimit.errors.some(e => e.includes('Lv.34') && e.includes('src.limit')));

  // Catch heavy/bridge mechanic drift
  const badMechMap = new Map(sourceMap);
  badMechMap.set(92, { ...sourceMap.get(92), heavies: 0 });
  const rMech = checkSourcePackSync(LEVELS, badMechMap);
  assert.equal(rMech.ok, false);
  assert.ok(rMech.errors.some(e => e.includes('Lv.92') && e.includes('src.heavies')));
});

function clearBoard(engine, id, { daily = null, help = false } = {}) {
  assert.ok(engine.loadLevelById(id, false, daily));
  if (help) assert.equal(engine.requestHint(), 'SHOWN');
  const lv = engine.currentLevel();
  for (const [y, x, dir] of lv.def.sol) {
    assert.ok(engine.pushCell(y * lv.W + x, dir));
    engine.completeCascade();
  }
  assert.equal(engine.ended, 'won');
}

test('Perfect streak counts sequential campaign clears once per level and stays out of daily and saves', () => {
  const engine = makeEngine();
  clearBoard(engine, 1);
  clearBoard(engine, 2);
  clearBoard(engine, 2);
  assert.equal(engine.perfectStreak, 2);
  assert.match(victoryTag(engine), /连续完美 2 关/);
  clearBoard(engine, 8, { daily: '2026-12-10' });
  assert.doesNotMatch(victoryTag(engine), /连续/);
  clearBoard(engine, 3);
  assert.equal(engine.perfectStreak, 3);
  clearBoard(engine, 4, { help: true });
  assert.equal(engine.perfectStreak, 0);
  clearBoard(engine, 5);
  clearBoard(engine, 7);
  assert.equal(engine.perfectStreak, 1);
  assert.equal(new GameEngine(LEVELS, engine.save).perfectStreak, 0);
  assert.ok(!('perfectStreak' in engine.save.data));
});

test('Normal, large-chain and perfect victories use distinct particle budgets', () => {
  const engine = makeEngine();
  const r = new CanvasRenderer(makePlatform(), engine, new UIAtlas(makePlatform()));
  r.recomputeBoardMetrics();
  for (const [tier, count, help, fraction] of [
    ['normal', 24, true, 0.5], ['great', 40, true, 0.7], ['perfect', 56, false, 0.5]
  ]) {
    engine.usedHelpInRun = help;
    engine.bestChainInLevel = Math.floor(engine.currentLevel().total * fraction);
    r.particles.clear();
    r.triggerWinCelebration(50);
    assert.equal(victoryTier(engine), tier);
    assert.equal(r.particles.count, count);
    assert.equal(r.particles.shape.slice(0, count).includes(1), tier === 'perfect');
  }
});

test('Compact victory panel clears framed art and only previews a playable next level on each skin', () => {
  for (const skin of SKINS) {
    const engine = makeEngine();
    engine.save.data.unlockedSkins = SKINS.map(s => s.id);
    assert.ok(engine.equipSkin(skin.id));
    const r = new CanvasRenderer(makePlatform(), engine, new UIAtlas(makePlatform()));
    r.resize({ width: 320, height: 568, safeTop: 8, safeBottom: 6, dpr: 1, capsuleRect: null });
    for (const [id, daily, preview] of [[51, null, true], [48, '2026-12-11', false], [100, null, false]]) {
      clearBoard(engine, id, { daily });
      r.recomputeBoardMetrics();
      r.hitBoxes = [];
      const ctx = makeRecCtx();
      drawWinPanel(r, ctx, engine.getSnapshot(), skin, 5000);
      const btn = r.hitBoxes.find(b => b.id === 'next_level');
      assert.equal(Boolean(btn), preview);
      if (btn) {
        const silhouette = ctx.rec.fillRects.filter(f => f.fillStyle === UI_COLORS.gallery.silhouetteFill && f.y >= btn.y);
        assert.equal(silhouette.length, engine.levels[engine.levelIndex + 1].present.filter(Boolean).length);
      }
      const frame = getWinFrameLayout(r, engine.currentLevel());
      const bottom = frame.cy + 1.5 + frame.artH * frame.scale / 2 + frame.matPad + frame.border;
      assert.ok(bottom <= victoryPanelTop(r) - 7, skin.id + ' artwork runs into buttons');
    }
  }
});

test('Collection rewards fire on initial acquisition and first gold upgrade only', async () => {
  const { collectionGroup } = await import('../minigame/src/renderer/screens/collection-row.js');
  const engine = makeEngine();
  const r = new CanvasRenderer(makePlatform(), engine, new UIAtlas(makePlatform()));
  for (const id of [1, 2, 3]) {
    clearBoard(engine, id);
    assert.equal(engine.collectionChange, 'new');
    assert.equal(collectionGroup(r, id).missing, 4 - id);
  }
  clearBoard(engine, 4, { help: true });
  assert.equal(engine.collectionChange, 'new');
  assert.deepEqual(collectionGroup(r, 4), { start: 0, end: 4, missing: 0, gold: 3, perfect: false });
  clearBoard(engine, 4);
  assert.equal(engine.collectionChange, 'gold');
  assert.equal(collectionGroup(r, 4).perfect, true);
  clearBoard(engine, 4, { help: true });
  assert.equal(engine.collectionChange, '');
  assert.equal(collectionGroup(r, 4).gold, 4);
  clearBoard(engine, 5, { daily: '2026-12-10' });
  assert.equal(engine.collectionChange, '');
  assert.equal(engine.save.data.clearedLevels[5], undefined);
  assert.ok(!('collectionChange' in engine.save.data));
});

test('Collection flight and group celebration leave next action available on every skin', () => {
  for (const skin of SKINS) {
    const engine = makeEngine();
    engine.save.data.unlockedSkins = SKINS.map(s => s.id);
    engine.equipSkin(skin.id);
    const r = new CanvasRenderer(makePlatform(), engine, new UIAtlas(makePlatform()));
    for (const id of [1, 2, 3, 4]) clearBoard(engine, id);
    r.recomputeBoardMetrics();
    r.endPanelOpenMs = 100;
    for (const elapsed of [0, 320, 640, 1200]) {
      const ctx = makeRecCtx();
      const labels = [];
      ctx.fillText = text => labels.push(text);
      r.hitBoxes = [];
      drawWinPanel(r, ctx, engine.getSnapshot(), skin, 100 + elapsed);
      assert.ok(labels.some(t => t.includes('全金框')));
      assert.ok(labels.includes('下一组 →'));
      assert.equal(r.hitBoxes.filter(b => b.id === 'next_level' && !b.disabled).length, 1);
    }
  }
});
