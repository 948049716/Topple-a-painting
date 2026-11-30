// @ts-check

const VELOCITY_WINDOW_MS = 95;
const RELEASE_PAUSE_CUTOFF_MS = 85;
const MAX_FLING_SPEED = 2900; // logical px / sec
const MIN_FLING_SPEED = 48;   // logical px / sec
const FLING_FRICTION = 3.45;  // exponential deceleration constant (1/s)
const OVERSCROLL_MAX = 72;    // max rubber-band pull distance in logical px
const RUBBER_SPAN = 56;       // rubber-band softness scale
const SPRING_OMEGA = 15.0;    // critically damped bounce-back angular frequency (rad/s)

/**
 * Clamp a value into [min, max].
 * @param {number} v
 * @param {number} min
 * @param {number} max
 */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Frame-rate-independent 1D momentum scroll controller with:
 * - 95ms sliding-window pointer velocity tracking (resists lift-off jitter)
 * - Nonlinear iOS-style rubber-band overscroll & critically damped spring bounce-back
 * - Smooth damped mouse-wheel / trackpad easing
 * - Smooth animated jump-to-target (e.g. "回到进度")
 */
export class ScrollPhysics {
  constructor() {
    this.offset = 0;
    this.velocity = 0;
    this.maxScroll = 0;
    this.dragging = false;
    /** @type {number | null} */
    this.targetOffset = null;
    this.targetRate = 13.5;
    /** Visual activity factor (0..1) for smooth scrollbar highlight fade. */
    this.activeAlpha = 0;
    this.idleTimer = 1;
    /** @type {{ t: number; d: number }[]} */
    this.samples = [];
    this.lastMoveMs = 0;
  }

  /**
   * Update scroll bounds (e.g. after layout or content change).
   * @param {number} maxScroll
   */
  setBounds(maxScroll) {
    this.maxScroll = Math.max(0, maxScroll);
    if (!this.dragging && Math.abs(this.velocity) < 1 && this.targetOffset === null) {
      this.offset = clamp(this.offset, 0, this.maxScroll);
    }
    if (this.targetOffset !== null) {
      this.targetOffset = clamp(this.targetOffset, 0, this.maxScroll);
    }
  }

  /**
   * Immediately position the scroll offset with zero momentum.
   * @param {number} offset
   */
  jumpTo(offset) {
    this.offset = clamp(offset, 0, this.maxScroll);
    this.velocity = 0;
    this.targetOffset = null;
    this.dragging = false;
    this.samples.length = 0;
  }

  /**
   * Immediately shift offset by `delta` and clamp into bounds (preserves synchronous API semantics).
   * @param {number} delta
   */
  scrollByImmediate(delta) {
    this.offset = clamp(this.offset + delta, 0, this.maxScroll);
    this.velocity = 0;
    this.targetOffset = null;
  }

  /**
   * Smoothly ease scroll position toward `target` (interruptible by user drag/wheel).
   * @param {number} target
   * @param {number} [rate=11.5]
   */
  animateTo(target, rate = 11.5) {
    this.dragging = false;
    this.velocity = 0;
    this.targetOffset = clamp(target, 0, this.maxScroll);
    this.targetRate = rate;
    this.idleTimer = 0;
    this.samples.length = 0;
  }

  /**
   * Begin touch/pointer drag. Halts active inertia and returns whether the list was flinging quickly
   * so callers can suppress accidental item clicks when tapping to stop a fast scroll.
   * @param {number} nowMs
   * @returns {boolean} true if halted a fast fling
   */
  beginDrag(nowMs) {
    const wasFlinging = Math.abs(this.velocity) > 140;
    this.dragging = true;
    this.velocity = 0;
    this.targetOffset = null;
    this.samples.length = 0;
    this.lastMoveMs = nowMs;
    this.idleTimer = 0;
    return wasFlinging;
  }

  /**
   * Apply a 1:1 pointer drag increment (`delta > 0` scrolls down toward larger offsets).
   * Applies soft rubber-band resistance past `[0, maxScroll]`.
   * @param {number} delta
   * @param {number} nowMs
   */
  moveDrag(delta, nowMs) {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.dragging = true;
    this.targetOffset = null;
    this.idleTimer = 0;

    let applied = delta;
    if (this.offset < 0 && delta < 0) {
      const over = -this.offset;
      applied = delta / (1 + over / RUBBER_SPAN);
    } else if (this.offset > this.maxScroll && delta > 0) {
      const over = this.offset - this.maxScroll;
      applied = delta / (1 + over / RUBBER_SPAN);
    }
    this.offset = clamp(this.offset + applied, -OVERSCROLL_MAX, this.maxScroll + OVERSCROLL_MAX);

    this.samples.push({ t: nowMs, d: delta });
    this.lastMoveMs = nowMs;
    const cutoff = nowMs - VELOCITY_WINDOW_MS;
    while (this.samples.length > 10 || (this.samples.length > 0 && this.samples[0].t < cutoff)) {
      this.samples.shift();
    }
  }

  /**
   * Finish touch/pointer drag and launch natural momentum glide from recent drag velocity.
   * @param {number} nowMs
   */
  endDrag(nowMs) {
    if (!this.dragging) return;
    this.dragging = false;

    // If user held finger still before lifting, do not fling unexpectedly
    if (this.samples.length === 0 || nowMs - this.lastMoveMs > RELEASE_PAUSE_CUTOFF_MS) {
      this.velocity = 0;
      this.samples.length = 0;
      return;
    }

    const cutoff = nowMs - VELOCITY_WINDOW_MS;
    let sumD = 0;
    let earliestT = this.samples[0].t;
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      if (s.t >= cutoff) {
        if (sumD === 0) earliestT = s.t;
        sumD += s.d;
      }
    }
    const spanMs = Math.max(16, Math.min(VELOCITY_WINDOW_MS, nowMs - earliestT));
    let v = (sumD / spanMs) * 1000;

    // Gentle attenuation if the user paused briefly (35..85ms) before release
    const tailPause = nowMs - this.lastMoveMs;
    if (tailPause > 35) {
      v *= Math.max(0, 1 - (tailPause - 35) / (RELEASE_PAUSE_CUTOFF_MS - 35));
    }

    if (Math.abs(v) < MIN_FLING_SPEED) {
      this.velocity = 0;
    } else {
      this.velocity = clamp(v, -MAX_FLING_SPEED, MAX_FLING_SPEED);
    }
    this.samples.length = 0;
    this.idleTimer = 0;
  }

  /**
   * Inject smooth damped wheel scroll impulse (mouse wheel or laptop trackpad).
   * @param {number} delta
   */
  addWheel(delta) {
    if (!Number.isFinite(delta) || delta === 0 || this.maxScroll <= 0) return;
    this.dragging = false;
    this.velocity = 0;
    const base = this.targetOffset !== null ? this.targetOffset : this.offset;
    this.targetOffset = clamp(base + delta, 0, this.maxScroll);
    this.targetRate = 15.0;
    this.idleTimer = 0;
  }

  /**
   * Advance scroll physics by `dtSec`.
   * @param {number} dtSec
   * @returns {{ offset: number; delta: number; moving: boolean }}
   */
  step(dtSec) {
    const dt = clamp(dtSec || 1 / 60, 0.001, 0.05);
    const prev = this.offset;
    let moving = this.dragging;

    if (!this.dragging) {
      if (this.targetOffset !== null) {
        const diff = this.targetOffset - this.offset;
        if (Math.abs(diff) < 0.35) {
          this.offset = this.targetOffset;
          this.targetOffset = null;
        } else {
          this.offset += diff * (1 - Math.exp(-this.targetRate * dt));
          moving = true;
        }
      } else {
        const under = this.offset < 0;
        const over = this.offset > this.maxScroll;
        if (under || over) {
          // Critically damped spring bounce-back to exact boundary
          const bound = under ? 0 : this.maxScroll;
          const x = this.offset - bound;
          // Exact analytical critically damped spring solution: x(t) = (x0 + (v0 + w*x0)*t) * e^(-w*t)
          const w = SPRING_OMEGA;
          const e = Math.exp(-w * dt);
          // Softly cushion outward impact velocity, then let pure critically damped spring pull back cleanly
          const v0 = (x * this.velocity > 0) ? this.velocity * Math.exp(-12 * dt) : this.velocity;
          const nextX = (x + (v0 + w * x) * dt) * e;
          const nextV = (v0 - w * (v0 + w * x) * dt) * e;
          this.offset = bound + nextX;
          this.velocity = nextV;
          if (Math.abs(nextX) < 0.3 && Math.abs(nextV) < 8) {
            this.offset = bound;
            this.velocity = 0;
          } else {
            moving = true;
          }
        } else if (Math.abs(this.velocity) > 0) {
          // Frame-rate-independent analytical exponential deceleration
          const decay = Math.exp(-FLING_FRICTION * dt);
          this.offset += (this.velocity * (1 - decay)) / FLING_FRICTION;
          this.velocity *= decay;

          // If momentum carries past boundary, soften excess into gentle bounce instead of snapping hard
          if (this.offset < -OVERSCROLL_MAX * 0.65) {
            this.offset = -OVERSCROLL_MAX * 0.65;
            this.velocity *= 0.25;
          } else if (this.offset > this.maxScroll + OVERSCROLL_MAX * 0.65) {
            this.offset = this.maxScroll + OVERSCROLL_MAX * 0.65;
            this.velocity *= 0.25;
          }

          if (Math.abs(this.velocity) < 10 && this.offset >= 0 && this.offset <= this.maxScroll) {
            this.velocity = 0;
          } else {
            moving = true;
          }
        }
      }
    }

    if (moving) {
      this.idleTimer = 0;
      this.activeAlpha = Math.min(1, this.activeAlpha + dt * 10);
    } else {
      this.idleTimer += dt;
      if (this.idleTimer > 0.65) {
        this.activeAlpha = Math.max(0, this.activeAlpha - dt * 2.6);
      }
    }

    return { offset: this.offset, delta: this.offset - prev, moving };
  }

  /**
   * Compute rubber-band-aware scrollbar thumb metrics.
   * @param {number} trackLen
   * @param {number} contentLen
   * @param {number} viewLen
   * @returns {{ thumbPos: number; thumbLen: number; alpha: number }}
   */
  getThumbMetrics(trackLen, contentLen, viewLen) {
    const baseLen = Math.max(26, (viewLen / Math.max(1, contentLen)) * trackLen);
    let over = 0;
    if (this.offset < 0) over = -this.offset;
    else if (this.offset > this.maxScroll) over = this.offset - this.maxScroll;

    const shrink = over > 0 ? 1 / (1 + over / 60) : 1;
    const thumbLen = Math.max(16, baseLen * shrink);
    const ratio = this.maxScroll > 0 ? clamp(this.offset / this.maxScroll, 0, 1) : 0;
    const thumbPos = ratio * (trackLen - thumbLen);
    const alpha = 0.36 + this.activeAlpha * 0.34;
    return { thumbPos, thumbLen, alpha };
  }
}

/**
 * Horizontal inertia pager with rubber-band edge drag, flick-velocity page flipping,
 * and critically damped spring settling (used for the multi-set Graduation Collage album).
 */
export class PagerPhysics {
  constructor() {
    this.pageCount = 1;
    this.pageIndex = 0;
    /** Continuous page coordinate (e.g. 0.0 = page 0, 1.0 = page 1). */
    this.pos = 0;
    /** Velocity in pages / sec. */
    this.velocity = 0;
    this.dragging = false;
    /** @type {{ t: number; dx: number }[]} */
    this.samples = [];
    this.lastMoveMs = 0;
  }

  /** @param {number} count */
  setPageCount(count) {
    this.pageCount = Math.max(1, count);
    this.pageIndex = clamp(this.pageIndex, 0, this.pageCount - 1);
    if (!this.dragging) {
      this.pos = clamp(this.pos, -0.3, this.pageCount - 1 + 0.3);
    }
  }

  /** @param {number} idx */
  jumpToPage(idx) {
    this.pageIndex = clamp(idx, 0, this.pageCount - 1);
    this.pos = this.pageIndex;
    this.velocity = 0;
    this.dragging = false;
    this.samples.length = 0;
  }

  /** @param {number} idx */
  animateToPage(idx) {
    this.pageIndex = clamp(idx, 0, this.pageCount - 1);
    this.dragging = false;
    this.samples.length = 0;
  }

  /** @param {number} nowMs */
  beginDrag(nowMs) {
    this.dragging = true;
    this.velocity = 0;
    this.samples.length = 0;
    this.lastMoveMs = nowMs;
  }

  /**
   * Move horizontal album position by pointer delta (`dxPx > 0` means dragging right -> previous page).
   * @param {number} dxPx
   * @param {number} pageWidthPx
   * @param {number} nowMs
   */
  moveDrag(dxPx, pageWidthPx, nowMs) {
    if (!Number.isFinite(dxPx) || dxPx === 0 || pageWidthPx <= 1) return;
    this.dragging = true;
    let deltaPages = -dxPx / pageWidthPx;
    const maxPage = Math.max(0, this.pageCount - 1);
    if ((this.pos < 0 && deltaPages < 0) || (this.pos > maxPage && deltaPages > 0)) {
      const over = this.pos < 0 ? -this.pos : this.pos - maxPage;
      deltaPages /= (1 + over * 4.2);
    }
    this.pos = clamp(this.pos + deltaPages, -0.28, maxPage + 0.28);

    this.samples.push({ t: nowMs, dx: dxPx });
    this.lastMoveMs = nowMs;
    const cutoff = nowMs - VELOCITY_WINDOW_MS;
    while (this.samples.length > 10 || (this.samples.length > 0 && this.samples[0].t < cutoff)) {
      this.samples.shift();
    }
  }

  /**
   * Release drag and pick target page using both drag offset and flick velocity.
   * @param {number} pageWidthPx
   * @param {number} nowMs
   * @returns {number} resolved target pageIndex
   */
  endDrag(pageWidthPx, nowMs) {
    if (!this.dragging) return this.pageIndex;
    this.dragging = false;
    const maxPage = Math.max(0, this.pageCount - 1);
    const width = Math.max(1, pageWidthPx);

    let velPages = 0;
    if (this.samples.length > 0 && nowMs - this.lastMoveMs <= RELEASE_PAUSE_CUTOFF_MS) {
      const cutoff = nowMs - VELOCITY_WINDOW_MS;
      let sumDx = 0;
      let earliestT = this.samples[0].t;
      for (let i = 0; i < this.samples.length; i++) {
        const s = this.samples[i];
        if (s.t >= cutoff) {
          if (sumDx === 0) earliestT = s.t;
          sumDx += s.dx;
        }
      }
      const spanMs = Math.max(16, Math.min(VELOCITY_WINDOW_MS, nowMs - earliestT));
      velPages = ((-sumDx / width) / spanMs) * 1000;
    }
    this.samples.length = 0;

    // Flick velocity threshold (~220px/s on 300px frame => ~0.73 pages/s) flips immediately
    let target = this.pageIndex;
    if (Math.abs(velPages) >= 0.72) {
      target = velPages > 0 ? Math.floor(this.pos) + 1 : Math.ceil(this.pos) - 1;
    } else {
      const offsetFromStart = this.pos - this.pageIndex;
      if (offsetFromStart > 0.24) target = Math.min(maxPage, this.pageIndex + 1);
      else if (offsetFromStart < -0.24) target = Math.max(0, this.pageIndex - 1);
      else target = Math.round(this.pos);
    }

    this.pageIndex = clamp(target, 0, maxPage);
    this.velocity = clamp(velPages, -6.5, 6.5);
    return this.pageIndex;
  }

  /**
   * Advance critically damped spring toward `pageIndex`.
   * @param {number} dtSec
   * @returns {{ pos: number; pageIndex: number; settling: boolean }}
   */
  step(dtSec) {
    if (this.dragging) {
      return { pos: this.pos, pageIndex: this.pageIndex, settling: false };
    }
    const dt = clamp(dtSec || 1 / 60, 0.001, 0.05);
    const x = this.pos - this.pageIndex;
    if (Math.abs(x) < 0.0015 && Math.abs(this.velocity) < 0.02) {
      this.pos = this.pageIndex;
      this.velocity = 0;
      return { pos: this.pos, pageIndex: this.pageIndex, settling: false };
    }
    const w = 13.5;
    const e = Math.exp(-w * dt);
    const nextX = (x + (this.velocity + w * x) * dt) * e;
    const nextV = (this.velocity - w * (this.velocity + w * x) * dt) * e;
    this.pos = this.pageIndex + nextX;
    this.velocity = nextV;
    return { pos: this.pos, pageIndex: this.pageIndex, settling: true };
  }
}
