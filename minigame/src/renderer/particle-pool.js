// @ts-check
import { UI_COLORS } from './ui-tokens.js';

/**
 * Fixed-capacity 384-slot zero-GC particle pool (swap-remove + ring overwrite when saturated)
 * for dust puffs, split starbursts, directional turn sparks, and victory confetti.
 */
export class ParticlePool {
  constructor(capacity = 384) {
    this.capacity = capacity;
    this.count = 0;
    this.ringCursor = 0;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.sizeW = new Float32Array(capacity);
    this.sizeH = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.vrot = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    /** 0 = rect (dust/confetti), 1 = 4-point star (split burst), 2 = circle (turn spark/glow) */
    this.shape = new Uint8Array(capacity);
    /** @type {string[]} */
    this.color = new Array(capacity).fill(UI_COLORS.ink.inverseShort);
  }

  clear() {
    this.count = 0;
    this.ringCursor = 0;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} vx
   * @param {number} vy
   * @param {number} gravity
   * @param {number} w
   * @param {number} h
   * @param {number} lifeSec
   * @param {string} color
   * @param {number} [vrot=0]
   * @param {0 | 1 | 2} [shape=0]
   */
  spawn(x, y, vx, vy, gravity, w, h, lifeSec, color, vrot = 0, shape = 0) {
    let i;
    if (this.count < this.capacity) {
      i = this.count++;
    } else {
      // Ring overwrite keeps late-cascade climax effects alive on 100-244 domino chains
      i = this.ringCursor % this.capacity;
      this.ringCursor = (i + 1) % this.capacity;
    }
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.gravity[i] = gravity;
    this.sizeW[i] = w;
    this.sizeH[i] = h;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.vrot[i] = vrot;
    this.age[i] = 0;
    this.life[i] = lifeSec;
    this.shape[i] = shape;
    this.color[i] = color;
  }

  /**
   * Emit 3 dust puffs on normal domino impact (docs/06 §4.1).
   * @param {number} cx
   * @param {number} cy
   * @param {number} dx
   * @param {number} dy
   * @param {readonly string[]} [colors]
   */
  spawnDust(cx, cy, dx, dy, colors) {
    for (let k = 0; k < 3; k++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 45;
      const col = colors && colors.length
        ? colors[k % colors.length]
        : UI_COLORS.particles.defaultDust;
      this.spawn(
        cx,
        cy,
        Math.cos(ang) * spd + dx * 28,
        Math.sin(ang) * spd + dy * 28,
        0,
        5,
        5,
        0.32,
        col,
        (Math.random() - 0.5) * 4,
        0
      );
    }
  }

  /**
   * Emit 6 warm golden 4-point star sparkles when a split (`+`) domino fans out in 3 directions.
   * @param {number} cx
   * @param {number} cy
   * @param {readonly string[]} [colors]
   */
  spawnSplitBurst(cx, cy, colors) {
    const base = UI_COLORS.particles.splitBurst;
    const pal = [base[0], base[1], base[2], (colors && colors[0]) || base[3]];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 48 + Math.random() * 42;
      this.spawn(
        cx,
        cy,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        0,
        8.5,
        8.5,
        0.42,
        pal[k % pal.length],
        (k % 2 === 0 ? 1 : -1) * 4.2,
        1
      );
    }
  }

  /**
   * Emit 4 sky-blue directional glint beads along the redirected vector of a turn domino.
   * @param {number} cx
   * @param {number} cy
   * @param {number} dx
   * @param {number} dy
   */
  spawnTurnSpark(cx, cy, dx, dy) {
    const pal = UI_COLORS.particles.turnSpark;
    for (let k = 0; k < 4; k++) {
      const spread = (Math.random() - 0.5) * 38;
      const fwd = 56 + Math.random() * 48;
      const vx = dx !== 0 ? dx * fwd : spread;
      const vy = dy !== 0 ? dy * fwd : spread;
      this.spawn(
        cx,
        cy,
        vx,
        vy,
        0,
        5.5,
        5.5,
        0.34,
        pal[k % pal.length],
        0,
        2
      );
    }
  }

  /**
   * Emit 6 warm amber-bronze stone chips when a Heavy ('2') domino absorbs its 1st hit and cracks.
   * @param {number} cx
   * @param {number} cy
   */
  spawnHeavyCrack(cx, cy) {
    const pal = UI_COLORS.particles.heavyCrack;
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 42 + Math.random() * 44;
      this.spawn(
        cx,
        cy,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 16,
        110,
        5.2,
        5.2,
        0.38,
        pal[k % pal.length],
        (Math.random() - 0.5) * 9,
        k % 2 === 0 ? 0 : 1
      );
    }
  }

  /**
   * Emit 4 sunlit sky-gold sparkles racing across a Bridge ('=') tile as a wave passes through.
   * @param {number} cx
   * @param {number} cy
   * @param {number} dx
   * @param {number} dy
   */
  spawnBridgeShimmer(cx, cy, dx, dy) {
    const pal = UI_COLORS.particles.bridgeShimmer;
    for (let k = 0; k < 4; k++) {
      const spread = (Math.random() - 0.5) * 26;
      const fwd = 44 + Math.random() * 38;
      const vx = dx !== 0 ? dx * fwd : spread;
      const vy = dy !== 0 ? dy * fwd : spread;
      this.spawn(
        cx,
        cy,
        vx,
        vy,
        0,
        6.5,
        6.5,
        0.32,
        pal[k % pal.length],
        (k % 2 === 0 ? 1 : -1) * 3.5,
        k % 2 === 0 ? 1 : 2
      );
    }
  }

  /**
   * Fan out from the corners for strong finishes. Gold stars mark a perfect clear.
   * @param {number} left
   * @param {number} bottom
   * @param {number} width
   * @param {number} height
   * @param {string[]} palette
   * @param {'normal'|'great'|'perfect'} [tier]
   */
  spawnConfetti(left, bottom, width, height, palette, tier = 'great') {
    const count = tier === 'perfect' ? 56 : tier === 'great' ? 40 : 24;
    for (let k = 0; k < count; k++) {
      const star = tier === 'perfect' && k % 3 === 0;
      const side = k % 2 ? 1 : -1;
      const origin = tier === 'normal' ? Math.random() : 0.5 + side * (0.32 + Math.random() * 0.16);
      const x = left + origin * width;
      const y = bottom + Math.random() * 12;
      const vx = tier === 'normal' ? (Math.random() - 0.5) * 90 : -side * width * (0.1 + Math.random() * 0.55);
      const vy = -(height * (0.9 + Math.random() * 0.7));
      this.spawn(
        x,
        y,
        vx,
        vy,
        height * 0.75,
        star ? 12 : 7,
        10,
        1.1 + Math.random() * 0.65,
        star ? UI_COLORS.status.accentGold : palette[k % palette.length],
        (Math.random() - 0.5) * 10,
        star ? 1 : 0
      );
    }
  }

  /**
   * Advance all active particles by `dtSec`.
   * @param {number} dtSec
   */
  update(dtSec) {
    let i = 0;
    while (i < this.count) {
      this.age[i] += dtSec;
      if (this.age[i] >= this.life[i]) {
        // swap-remove
        const last = --this.count;
        if (i < last) {
          this.x[i] = this.x[last];
          this.y[i] = this.y[last];
          this.vx[i] = this.vx[last];
          this.vy[i] = this.vy[last];
          this.gravity[i] = this.gravity[last];
          this.sizeW[i] = this.sizeW[last];
          this.sizeH[i] = this.sizeH[last];
          this.rot[i] = this.rot[last];
          this.vrot[i] = this.vrot[last];
          this.age[i] = this.age[last];
          this.life[i] = this.life[last];
          this.shape[i] = this.shape[last];
          this.color[i] = this.color[last];
        }
        continue;
      }
      this.vy[i] += this.gravity[i] * dtSec;
      this.x[i] += this.vx[i] * dtSec;
      this.y[i] += this.vy[i] * dtSec;
      this.rot[i] += this.vrot[i] * dtSec;
      i++;
    }
  }

  /**
   * Draw all live particles onto the 2D context.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    if (this.count === 0) return;
    ctx.save();
    for (let i = 0; i < this.count; i++) {
      const p = this.age[i] / this.life[i];
      const alpha = Math.max(0, 1 - p);
      const scale = this.gravity[i] === 0 ? (1 - p * 0.6) : 1;
      const sh = this.shape[i];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(this.x[i], this.y[i]);
      if (this.rot[i] !== 0) ctx.rotate(this.rot[i]);
      ctx.fillStyle = this.color[i];
      const w = this.sizeW[i] * scale;
      const h = this.sizeH[i] * scale;
      if (sh === 1) {
        const arm = w * 0.56;
        const waist = w * 0.18;
        ctx.beginPath();
        ctx.moveTo(0, -arm);
        ctx.lineTo(waist, -waist);
        ctx.lineTo(arm, 0);
        ctx.lineTo(waist, waist);
        ctx.lineTo(0, arm);
        ctx.lineTo(-waist, waist);
        ctx.lineTo(-arm, 0);
        ctx.lineTo(-waist, -waist);
        ctx.closePath();
        ctx.fill();
      } else if (sh === 2) {
        const r = Math.max(0.6, w * 0.45);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
