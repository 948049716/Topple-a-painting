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
 * Organic per-frame durations (ms) for each animal and pose (4-frame cel loops: f0 -> f1 -> f2 -> f3).
 * Replaces rigid metronome flipping with natural biological timing (e.g., cat slow-sleep -> bubble swell -> pop;
 * panda hold -> bite -> puffed-cheek munch -> happy tongue lick; whale smooth 4-phase swim stroke).
 * @type {Record<string, Record<string, readonly [number, number, number, number]>>}
 */
const FRAME_SCHEDULES = {
  sakura_cat: {
    idle: [1550, 460, 660, 400],
    watch: [230, 210, 230, 190],
    combo: [135, 135, 135, 145],
    pet: [200, 195, 215, 190]
  },
  starlight_whale: {
    idle: [420, 420, 420, 420],
    watch: [220, 210, 220, 200],
    combo: [130, 135, 135, 140],
    pet: [195, 195, 205, 190]
  },
  bamboo_panda: {
    idle: [950, 420, 560, 540],
    watch: [240, 210, 230, 200],
    combo: [135, 135, 135, 145],
    pet: [200, 195, 215, 195]
  }
};

/**
 * Resolve the current 4-frame cel index (`0..3`) for `(skinId, pose)` using organic per-frame timing.
 * @param {string} skinId
 * @param {'idle' | 'watch' | 'combo' | 'pet'} pose
 * @param {number} elapsedMs
 * @returns {number}
 */
export function selectMascotFrame(skinId, pose, elapsedMs) {
  const bySkin = FRAME_SCHEDULES[skinId] || FRAME_SCHEDULES.sakura_cat;
  const sched = bySkin[pose] || bySkin.idle;
  const total = sched[0] + sched[1] + sched[2] + sched[3];
  const t = ((Math.max(0, elapsedMs) % total) + total) % total;
  let acc = 0;
  for (let i = 0; i < 4; i++) {
    acc += sched[i];
    if (t < acc) return i;
  }
  return 0;
}

/**
 * Helper: switch mascot pose cleanly with anticipation squash/pop impulse (never resets spring phase abruptly).
 * @param {CanvasRenderer} r
 * @param {'idle' | 'watch' | 'combo' | 'pet'} nextPose
 * @param {number} untilMs
 * @param {number} nowMs
 */
function setMascotPose(r, nextPose, untilMs, nowMs) {
  const m = r.mascot;
  if (m.pose !== nextPose) {
    m.pose = nextPose;
    m.poseEnteredMs = nowMs;
    m.lastFrameIdx = -1;
    // Gentle anticipation squash-pop so silhouette shifts feel organic & springy
    m.scaleVelY -= 1.15;
  }
  m.poseUntilMs = Math.max(m.poseUntilMs, untilMs);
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
  setMascotPose(r, 'watch', nowMs + 1600, nowMs);
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.22;
  r.mascot.scaleVelY += 1.45;
  r.mascot.hopVelY = Math.min(r.mascot.hopVelY, -78);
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
      setMascotPose(r, 'combo', nowMs + 1550, nowMs);
    }
    if (isMilestone) {
      r.mascot.springStartMs = nowMs;
      r.mascot.springStrength = 0.34;
      // Additive velocity impulse — never clips or resets in-flight motion!
      r.mascot.scaleVelY += 1.85;
      r.mascot.hopVelY = Math.min(r.mascot.hopVelY, -138);
      r.mascot.rotVel += (comboN % 2 === 0 ? 1 : -1) * 1.1;
      spawnMascotFx(r, skin.id, 'combo', 4);
      if (nowMs - r.mascot.lastComboChimeMs >= 1150) {
        r.mascot.lastComboChimeMs = nowMs;
        return true;
      }
    }
  } else if (r.mascot.pose === 'idle') {
    setMascotPose(r, 'watch', nowMs + 1250, nowMs);
    r.mascot.scaleVelY += 0.9;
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
  setMascotPose(r, 'combo', nowMs + 3200, nowMs);
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.40;
  r.mascot.scaleVelY += 2.2;
  r.mascot.hopVelY = -168;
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
  setMascotPose(r, 'pet', nowMs + 1500, nowMs);
  r.mascot.springStartMs = nowMs;
  r.mascot.springStrength = 0.16;
  r.mascot.scaleVelY -= 1.2;
  r.mascot.rotVel += 0.7;
  r.mascot.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'fail', 2);
}

/**
 * Cute inquisitive head-tilt reaction when the player taps Undo.
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function onMascotUndo(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  setMascotPose(r, 'watch', nowMs + 950, nowMs);
  r.mascot.scaleVelY -= 0.85;
  r.mascot.rotVel += (r.mascot.lookCurrentX >= 0 ? -1.35 : 1.35);
  r.mascot.skewVelX += 0.6;
}

/**
 * Attentive perk-up reaction when the player taps Hint: mascot peeks eagerly toward the hinted column.
 * @param {CanvasRenderer} r
 * @param {number} col
 * @param {number} nowMs
 */
export function onMascotHint(r, col, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  const { W } = r.engine.currentLevel();
  setMascotPose(r, 'watch', nowMs + 1500, nowMs);
  r.mascot.lookTargetX = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;
  r.mascot.scaleVelY += 1.45;
  r.mascot.hopVelY = Math.min(r.mascot.hopVelY, -96);
  spawnMascotFx(r, skin.id, 'push', 2);
}

/**
 * Cheerful entrance pop when equipping a themed skin.
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function onMascotAppear(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  r.mascot.prevSp = null;
  r.mascot.currSp = null;
  r.mascot.fadeT = 1;
  setMascotPose(r, 'pet', nowMs + 1350, nowMs);
  r.mascot.scaleVelY += 2.0;
  r.mascot.hopVelY = -132;
  r.mascot.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'pet', 4);
}

/**
 * Direct player interaction: tapping/petting the mascot perched on top of the board.
 * Rapid 3-tap streak unlocks an extra joyful high-hop + particle burst!
 * @param {CanvasRenderer} r
 * @param {number} nowMs
 */
export function triggerMascotPet(r, nowMs) {
  const skin = r.getSkin();
  if (skin.id === 'warm_wood') return;
  const m = r.mascot;
  m.petCount++;
  m.petStreak = (nowMs - m.lastPetMs <= 2400) ? (m.petStreak + 1) : 1;
  m.lastPetMs = nowMs;
  const isSuperDelight = m.petStreak >= 3;
  setMascotPose(r, isSuperDelight ? 'combo' : 'pet', nowMs + (isSuperDelight ? 1950 : 1750), nowMs);
  m.springStartMs = nowMs;
  m.springStrength = isSuperDelight ? 0.42 : 0.32;
  m.scaleVelY += isSuperDelight ? 2.3 : 1.65;
  m.hopVelY = Math.min(m.hopVelY, isSuperDelight ? -168 : -112);
  m.rotVel += (m.petCount % 2 === 0 ? 1 : -1) * (isSuperDelight ? 1.6 : 1.0);
  m.lookTargetX = 0;
  spawnMascotFx(r, skin.id, 'pet', isSuperDelight ? 8 : 5);
  if (isSuperDelight) m.petStreak = 0;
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
 * at strict 1:1 natural aspect ratio (ZERO squashing) with 4-frame organic cel animation,
 * 2nd-order velocity spring physics, jelly horizontal shear, landing squash cushion,
 * smooth crossfade transitions, drag-preview anticipation, and tap-to-pet hitbox.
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

  const m = r.mascot;
  const dt = Math.max(0.001, Math.min(0.05, Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0.016));

  // Clear crossfade history cleanly if active skin switched
  if (m.lastSkinId !== skin.id) {
    m.lastSkinId = skin.id;
    m.prevSp = null;
    m.currSp = null;
    m.fadeT = 1;
    m.lastFrameIdx = -1;
  }

  // Live drag-preview anticipation: when player holds & aims a domino, mascot leans & crouches eagerly!
  const isAiming = Boolean(r.dragVisual && r.dragVisual.cellIndex >= 0 && snap.ended === 'playing' && !snap.busy);
  if (isAiming && r.dragVisual) {
    const { W } = snap.level;
    const col = r.dragVisual.cellIndex % W;
    const dirNudge = r.dragVisual.dir === '>' ? 0.22 : (r.dragVisual.dir === '<' ? -0.22 : 0);
    const colNorm = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;
    m.lookTargetX = Math.max(-1, Math.min(1, colNorm + dirNudge));
    if (m.pose === 'idle') {
      setMascotPose(r, 'watch', nowMs + 600, nowMs);
    } else if (m.pose === 'watch') {
      m.poseUntilMs = Math.max(m.poseUntilMs, nowMs + 420);
    }
  } else if (m.pose !== 'idle' && nowMs >= m.poseUntilMs && !snap.busy) {
    setMascotPose(r, 'idle', 0, nowMs);
    m.lookTargetX = 0;
  }

  // Smooth gaze tracking
  const gazeEase = 1 - Math.exp(-9.5 * dt);
  m.lookCurrentX += (m.lookTargetX - m.lookCurrentX) * gazeEase;

  // Select 4-frame organic cel index locked to pose start
  const poseElapsed = m.pose === 'idle' ? Math.max(0, nowMs) : Math.max(0, nowMs - m.poseEnteredMs);
  const celIdx = selectMascotFrame(skin.id, m.pose, poseElapsed);
  const spCandidate = `mascot_${skin.id}_${m.pose}_${celIdx}`;
  const spFallback0 = `mascot_${skin.id}_${m.pose}_0`;
  const spIdle0 = `mascot_${skin.id}_idle_0`;
  const activeSp = r.atlas.has(spCandidate)
    ? spCandidate
    : (r.atlas.has(spFallback0) ? spFallback0 : (r.atlas.has(spIdle0) ? spIdle0 : null));
  if (!activeSp) return;

  // Phase-locked rhythmic micro-impulses synchronized with 4-frame transitions
  const isWinCheer = m.pose === 'combo' && snap.ended === 'won' && nowMs < m.poseUntilMs;
  if (celIdx !== m.lastFrameIdx) {
    m.lastFrameIdx = celIdx;
    if (m.pose === 'combo') {
      if ((celIdx === 1 || celIdx === 2) && m.hopY >= -1) {
        m.hopVelY = -(isWinCheer ? 114 : 92);
        m.scaleVelY += 1.0;
        m.rotVel += (celIdx === 1 ? -0.95 : 0.95);
      } else if (celIdx === 3) {
        m.scaleVelY -= 0.75;
      }
    } else if (m.pose === 'idle' && skin.id === 'bamboo_panda' && celIdx === 2) {
      // Cute chubby cheek-bounce when panda munches bamboo
      m.scaleVelY -= 0.55;
    } else if (m.pose === 'idle' && skin.id === 'sakura_cat' && celIdx === 2) {
      // Soft deep sleep exhale swell when bubble puffs big
      m.scaleVelY += 0.42;
    } else if (m.pose === 'pet' && (celIdx === 1 || celIdx === 2)) {
      m.rotVel += (celIdx === 1 ? -0.55 : 0.55);
      m.scaleVelY -= 0.35;
    }
  }

  // Trigger smooth crossfade whenever active sprite changes (longer on pose change, brisk on cel advance)
  if (activeSp !== m.currSp) {
    const prevPoseKey = m.currSp ? m.currSp.slice(0, m.currSp.lastIndexOf('_')) : '';
    const nextPoseKey = activeSp.slice(0, activeSp.lastIndexOf('_'));
    m.prevSp = m.currSp;
    m.currSp = activeSp;
    m.fadeDur = prevPoseKey && prevPoseKey !== nextPoseKey ? 0.095 : 0.055;
    m.fadeT = m.prevSp ? 0 : 1;
  }
  if (m.fadeT < 1) {
    m.fadeT = Math.min(1, m.fadeT + dt / Math.max(0.02, m.fadeDur));
  }

  // 2nd-order velocity-based spring physics (squash/stretch, gravity hop, jelly shear, rotation)
  const targetScaleY = isAiming ? -0.055 : 0;
  const accSy = (targetScaleY - m.scaleOffY) * 185 - m.scaleVelY * 14.5;
  m.scaleVelY += accSy * dt;
  m.scaleOffY = Math.max(-0.22, Math.min(0.26, m.scaleOffY + m.scaleVelY * dt));

  if (m.hopY < 0 || m.hopVelY < 0) {
    m.hopVelY += 620 * dt;
    m.hopY = Math.max(-14, m.hopY + m.hopVelY * dt);
    if (m.hopY >= 0) {
      const impact = Math.max(0, m.hopVelY);
      m.hopY = 0;
      m.hopVelY = 0;
      if (impact > 24) {
        m.scaleVelY -= Math.min(2.6, impact * 0.012);
      }
    }
  }

  const gazeDelta = m.lookTargetX - m.lookCurrentX;
  const targetSkew = Math.max(-0.16, Math.min(0.16, gazeDelta * 0.24 + m.lookCurrentX * 0.048));
  const accSkew = (targetSkew - m.skewX) * 145 - m.skewVelX * 15;
  m.skewVelX += accSkew * dt;
  m.skewX = Math.max(-0.20, Math.min(0.20, m.skewX + m.skewVelX * dt));

  const accRot = (0 - m.rotOff) * 150 - m.rotVel * 14;
  m.rotVel += accRot * dt;
  m.rotOff = Math.max(-0.24, Math.min(0.24, m.rotOff + m.rotVel * dt));

  // Species-specific continuous breathing & ambient living rhythm
  const breathSpeed = m.pose === 'idle' ? 0.0022 : 0.0034;
  const breath = Math.sin(nowMs * breathSpeed);
  const breathAmp = m.pose === 'idle' ? 0.028 : 0.020;

  let ambientX = 0;
  let ambientY = 0;
  let ambientRot = m.lookCurrentX * 0.052;
  let ambientSkew = 0;

  if (skin.id === 'starlight_whale') {
    // Graceful figure-8 tidal hover
    ambientX = Math.sin(nowMs * 0.0014) * 2.4;
    ambientY = Math.sin(nowMs * 0.0028) * 2.8 - 1.6;
    ambientRot += Math.cos(nowMs * 0.0014) * 0.040;
  } else if (skin.id === 'bamboo_panda') {
    // Cozy chubby side-to-side sway
    ambientRot += Math.sin(nowMs * 0.0023) * 0.034;
    ambientSkew += Math.sin(nowMs * 0.0023) * 0.020;
  } else if (skin.id === 'sakura_cat') {
    // Gentle purring sway during pet or watchful ear-tilt
    if (m.pose === 'pet') {
      ambientRot += Math.sin(nowMs * 0.0046) * 0.042;
      ambientSkew += Math.sin(nowMs * 0.0046) * 0.025;
    }
  }

  // Volume-preserving squash & stretch
  const sy = Math.max(0.76, Math.min(1.28, (1 + m.scaleOffY) * (1 - breath * breathAmp)));
  const sx = Math.max(0.78, Math.min(1.26, 1 / Math.sqrt(sy)));
  const totalOffsetY = m.hopY + ambientY;
  const totalRot = ambientRot + m.rotOff;
  const totalSkew = m.skewX + ambientSkew;

  const sz = anchor.size;
  const pivotX = anchor.cx + m.lookCurrentX * 4.5 + ambientX;
  const pivotY = anchor.baseY + totalOffsetY;

  ctx.save();
  // Grounded contact shadow responds live to hop height & squash width
  const liftRatio = Math.max(0, -totalOffsetY / Math.max(24, sz * 0.35));
  const shadowScaleX = Math.max(0.58, (1 - liftRatio * 0.28) * sx);
  const shadowScaleY = Math.max(0.58, 1 - liftRatio * 0.28);
  const shadowAlpha = Math.max(0.10, 0.23 * (1 - liftRatio * 0.45));
  ctx.save();
  ctx.fillStyle = `rgba(32, 18, 28, ${shadowAlpha.toFixed(3)})`;
  ctx.translate(pivotX, anchor.baseY + 1.5);
  ctx.scale(sz * 0.30 * shadowScaleX, sz * 0.065 * shadowScaleY);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(pivotX, pivotY);
  ctx.rotate(totalRot);
  // Soft jelly shear (head leads smoothly while feet stay anchored at y=0)
  if (typeof ctx.transform === 'function' && Math.abs(totalSkew) > 0.001) {
    ctx.transform(1, 0, -totalSkew, 1, 0, 0);
  }
  ctx.scale(sx, sy);

  // Smooth crossfade between previous & current sprite (eliminates jarring cel snap)
  const drawY = -sz * 0.96875; // exact baseline alignment for 124/128 normalized sprite
  if (m.prevSp && m.fadeT < 1 && r.atlas.has(m.prevSp)) {
    const smoothT = m.fadeT * m.fadeT * (3 - 2 * m.fadeT);
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * Math.max(0, 1 - smoothT * 0.85);
    r.atlas.drawSprite(ctx, m.prevSp, -sz * 0.5, drawY, sz, sz);
    ctx.globalAlpha = prevAlpha * Math.min(1, 0.22 + smoothT * 0.78);
    r.atlas.drawSprite(ctx, activeSp, -sz * 0.5, drawY, sz, sz);
    ctx.globalAlpha = prevAlpha;
  } else {
    r.atlas.drawSprite(ctx, activeSp, -sz * 0.5, drawY, sz, sz);
  }
  ctx.restore();

  updateAndDrawMascotFx(r, ctx, dt);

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
