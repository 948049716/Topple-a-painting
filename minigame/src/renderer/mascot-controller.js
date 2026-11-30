// @ts-check
/** @typedef {import('../../../types/domain.d.ts').EngineSnapshot} EngineSnapshot */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('./canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Compute 1:1 un-squashed anchor rect for the active skin's live mascot perched on top of the awning.
 * @param {CanvasRenderer} r
 * @param {SkinDef} skin
 * @returns {{ cx: number; baseY: number; size: number } | null}
 */
export function getMascotAnchor(r, skin) {
  if (skin.id === 'warm_wood') return null;
  const { frameX, frameY, frameW } = r.board;
  const baseSize = r.logicalH < 700 ? 72 : 86;
  const size = Math.min(baseSize, Math.max(64, Math.round(frameW * 0.245)));
  if (skin.id === 'sakura_cat') {
    return { cx: frameX + frameW * 0.50, baseY: frameY - 12, size };
  }
  if (skin.id === 'starlight_whale') {
    return { cx: frameX + frameW * 0.44, baseY: frameY - 10, size: Math.round(size * 1.04) };
  }
  if (skin.id === 'bamboo_panda') {
    return { cx: frameX + frameW * 0.44, baseY: frameY - 4, size: Math.round(size * 1.02) };
  }
  return null;
}

/**
 * Spawn thematic floating emotion particles directly above the live mascot.
 * @param {CanvasRenderer} r
 * @param {string} skinId
 * @param {'push' | 'combo' | 'pet' | 'win' | 'fail'} mode
 * @param {number} count
 */
export function spawnMascotFx(r, skinId, mode, count) {
  const anchor = getMascotAnchor(r, r.getSkin());
  if (!anchor) return;
  const originX = anchor.cx;
  const originY = anchor.baseY - anchor.size * 0.90;
  /** @type {('heart' | 'star' | 'note' | 'drop' | 'leaf')[]} */
  const kinds = mode === 'pet'
    ? (skinId === 'starlight_whale' ? ['heart', 'star', 'drop'] : ['heart', 'note', 'heart'])
    : mode === 'fail'
    ? ['heart']
    : skinId === 'sakura_cat'
    ? ['heart', 'leaf', 'star']
    : skinId === 'starlight_whale'
    ? ['star', 'drop', 'star']
    : ['leaf', 'note', 'star'];
  const colors = skinId === 'sakura_cat'
    ? ['#ff7aa2', '#ffb6cc', '#ffd966']
    : skinId === 'starlight_whale'
    ? ['#ffd966', '#7fd4ff', '#ff94b8']
    : ['#74c958', '#ffd966', '#ff85a8'];

  for (let i = 0; i < count; i++) {
    if (r.mascot.fx.length >= 24) r.mascot.fx.shift();
    const side = (i % 2 === 0 ? -1 : 1);
    const spread = side * (16 + Math.floor(i / 2) * 11 + Math.random() * 8);
    r.mascot.fx.push({
      x: originX + spread,
      y: originY + (Math.random() - 0.5) * 10,
      vx: spread * 0.85 + (Math.random() - 0.5) * 14,
      vy: -(34 + Math.random() * 24),
      kind: kinds[i % kinds.length],
      age: 0,
      life: 0.85 + Math.random() * 0.45,
      size: 5.5 + Math.random() * 3.0,
      color: colors[i % colors.length],
      rot: (Math.random() - 0.5) * 0.6
    });
  }
}

/**
 * React when the player pushes a domino: mascot perks up attentively toward the starting column.
 * @param {CanvasRenderer} r
 * @param {number} cellIndex
 * @param {number} nowMs
 */
export function onMascotPushStart(r, cellIndex, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  const { W } = r.engine.currentLevel();
  const col = cellIndex % W;
  r.mascot.pose = 'watch';
  r.mascot.poseUntilMs = nowMs + 1600;
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.20;
  r.mascot.lookTargetX = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;
  spawnMascotFx(r, skin.id, 'push', 2);
}

/**
 * React live during a falling cascade: tracks active domino column and cheers on combo milestones.
 * Returns true when a combo milestone mascot voice chime should be played.
 * @param {CanvasRenderer} r
 * @param {number} cellIndex
 * @param {number} comboN
 * @param {number} nowMs
 * @returns {boolean}
 */
export function onMascotCascadeStep(r, cellIndex, comboN, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return false;
  const { W } = r.engine.currentLevel();
  const col = cellIndex % W;
  r.mascot.lookTargetX = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;

  if (comboN >= 6) {
    const isMilestone = comboN === 6 || comboN === 14 || comboN === 26 || comboN === 42 || comboN === 65;
    if (r.mascot.pose !== 'combo' || isMilestone) {
      r.mascot.pose = 'combo';
      r.mascot.poseUntilMs = Math.max(r.mascot.poseUntilMs, nowMs + 1500);
    }
    if (isMilestone) {
      r.mascot.springStartMs = nowMs;
      r.mascot.springStrength = 0.32;
      spawnMascotFx(r, skin.id, 'combo', 4);
      if (nowMs - r.mascot.lastComboChimeMs >= 1150) {
        r.mascot.lastComboChimeMs = nowMs;
        return true;
      }
    }
  } else if (r.mascot.pose === 'idle') {
    r.mascot.pose = 'watch';
    r.mascot.poseUntilMs = nowMs + 1200;
  }
  return false;
}

/**
 * Celebratory victory reaction when the full painting is revealed.
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function onMascotWin(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  r.mascot.pose = 'combo';
  r.mascot.poseUntilMs = nowMs + 2800;
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.36;
  r.mascot.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'win', 7);
}

/**
 * Gentle comforting reaction when pushes run out before completing the painting.
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function onMascotFail(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  r.mascot.pose = 'pet';
  r.mascot.poseUntilMs = nowMs + 1400;
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.14;
  r.mascot.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'fail', 2);
}

/**
 * Direct player interaction: tapping/petting the mascot perched on top of the board.
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function triggerMascotPet(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  r.mascot.petCount++;
  r.mascot.pose = 'pet';
  r.mascot.poseUntilMs = nowMs + 1750;
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.34;
  r.mascot.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'pet', 5);
}

/**
 * Render floating thematic emotion icons above the mascot.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} dtSec
 */
export function updateAndDrawMascotFx(r, ctx, dtSec) {
  if (r.mascot.fx.length === 0) return;
  ctx.save();
  let i = 0;
  while (i < r.mascot.fx.length) {
    const p = r.mascot.fx[i];
    p.age += dtSec;
    if (p.age >= p.life) {
      r.mascot.fx.splice(i, 1);
      continue;
    }
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.vx *= Math.pow(0.25, dtSec);
    p.vy *= Math.pow(0.55, dtSec);
    const t = p.age / p.life;
    const alpha = t < 0.16 ? (t / 0.16) : Math.max(0, 1 - (t - 0.16) / 0.84);
    const sc = t < 0.22 ? (0.5 + (t / 0.22) * 0.65) : (1.15 - t * 0.25);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot + Math.sin(p.age * 5) * 0.12);
    ctx.scale(sc, sc);
    const s = p.size;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#472518';
    ctx.lineWidth = 1.1;

    if (p.kind === 'heart') {
      const rad = s * 0.36;
      ctx.beginPath();
      ctx.arc(-rad * 0.85, -rad * 0.25, rad, Math.PI * 0.82, Math.PI * 1.98);
      ctx.arc(rad * 0.85, -rad * 0.25, rad, Math.PI * 1.02, Math.PI * 0.18);
      ctx.lineTo(0, s * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'star') {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4 - Math.PI / 2;
        const rad = k % 2 === 0 ? s * 0.82 : s * 0.34;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'drop') {
      const rad = s * 0.42;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.82);
      ctx.lineTo(rad * 0.92, rad * 0.15);
      ctx.arc(0, rad * 0.30, rad, -0.15, Math.PI + 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'leaf') {
      ctx.save();
      ctx.rotate(-0.45);
      ctx.scale(s * 0.78, s * 0.38);
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.restore();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(-s * 0.18, s * 0.25);
      ctx.rotate(-0.35);
      ctx.scale(s * 0.36, s * 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.restore();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.12, s * 0.18);
      ctx.lineTo(s * 0.12, -s * 0.72);
      ctx.lineTo(s * 0.56, -s * 0.44);
      ctx.lineTo(s * 0.46, -s * 0.18);
      ctx.stroke();
    }
    ctx.restore();
    i++;
  }
  ctx.restore();
}

/**
 * Draw the active themed skin's live interactive animal mascot perched on top of the awning
 * at strict 1:1 natural aspect ratio (ZERO squashing) with 60 FPS breathing, spring bounces,
 * domino-tracking gaze lean, and tap-to-pet hit box.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {EngineSnapshot} snap
 * @param {number} nowMs
 * @param {number} dtSec
 */
export function drawLiveMascot(r, ctx, skin, snap, nowMs, dtSec) {
  const anchor = getMascotAnchor(r, skin);
  if (!anchor) return;

  if (r.mascot.pose !== 'idle' && nowMs >= r.mascot.poseUntilMs && !snap.busy) {
    r.mascot.pose = 'idle';
    r.mascot.lookTargetX = 0;
  }

  const gazeEase = 1 - Math.exp(-8 * dtSec);
  r.mascot.lookCurrentX += (r.mascot.lookTargetX - r.mascot.lookCurrentX) * gazeEase;

  const posePeriodMs = r.mascot.pose === 'combo'
    ? 175
    : (r.mascot.pose === 'watch' ? 240 : (r.mascot.pose === 'pet' ? 260 : 680));
  const celIdx = Math.floor(Math.max(0, nowMs) / posePeriodMs) % 2;
  const spName = `mascot_${skin.id}_${r.mascot.pose}_${celIdx}`;
  const spAlt = `mascot_${skin.id}_${r.mascot.pose}_0`;
  const fallbackName = `mascot_${skin.id}_idle_0`;
  const activeSp = r.atlas.has(spName)
    ? spName
    : (r.atlas.has(spAlt) ? spAlt : (r.atlas.has(fallbackName) ? fallbackName : null));
  if (!activeSp) return;

  const breath = Math.sin(nowMs * 0.0028);
  let sx = 1 + breath * 0.020;
  let sy = 1 - breath * 0.022;
  let offsetY = 0;
  let rot = r.mascot.lookCurrentX * 0.065;

  if (skin.id === 'starlight_whale') {
    offsetY = Math.sin(nowMs * 0.0024) * 2.6 - 1.5;
    rot += Math.sin(nowMs * 0.0018) * 0.032;
  } else if (skin.id === 'bamboo_panda') {
    rot += Math.sin(nowMs * 0.0022) * 0.028;
  }

  const springElapsed = (nowMs - r.mascot.springStartMs) / 1000;
  if (springElapsed >= 0 && springElapsed < 0.72 && r.mascot.springStrength > 0) {
    const decay = Math.exp(-6.2 * springElapsed);
    const osc = Math.sin(springElapsed * 17.5);
    const amp = r.mascot.springStrength * decay;
    sx += -osc * amp * 0.42;
    sy += osc * amp * 0.48;
    if (r.mascot.pose === 'combo' || r.mascot.pose === 'pet') {
      offsetY -= Math.max(0, Math.sin(Math.min(1, springElapsed * 2.6) * Math.PI)) * (anchor.size * 0.14 * r.mascot.springStrength * 3.0);
    }
  }

  if (r.mascot.pose === 'combo' && snap.ended === 'won' && nowMs < r.mascot.poseUntilMs) {
    const hop = Math.abs(Math.sin(nowMs * 0.0095));
    offsetY -= hop * 5.5;
    rot += Math.sin(nowMs * 0.0095) * 0.055;
  }

  const sz = anchor.size;
  const pivotX = anchor.cx + r.mascot.lookCurrentX * 4;
  const pivotY = anchor.baseY + offsetY;

  ctx.save();
  const shadowScale = Math.max(0.68, 1 + offsetY * 0.028);
  ctx.save();
  ctx.fillStyle = 'rgba(32, 18, 28, 0.22)';
  ctx.translate(pivotX, anchor.baseY + 1.5);
  ctx.scale(sz * 0.30 * shadowScale, sz * 0.065 * shadowScale);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(pivotX, pivotY);
  ctx.rotate(rot);
  ctx.scale(sx, sy);
  r.atlas.drawSprite(ctx, activeSp, -sz * 0.5, -sz * 0.9625, sz, sz);
  ctx.restore();

  updateAndDrawMascotFx(r, ctx, dtSec);

  if (r.overlay === 'none') {
    const hitW = sz * 0.92;
    const hitH = sz * 0.88;
    r.hitBoxes.push({
      id: 'pet_mascot',
      x: anchor.cx - hitW * 0.5,
      y: anchor.baseY - hitH,
      w: hitW,
      h: hitH
    });
  }
}
