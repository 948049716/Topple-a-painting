// @ts-check
import {
  BGM_ASSET_PATH,
  BGM_SUBPACKAGE_NAME,
  SAME_LAYER_MAX_VOICES,
  VIBRATE_THROTTLE_MS
} from '../core/constants.js';

/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

// G-major pentatonic (Japanese Yo healing scale: G-A-B-D-E), harmonically locked to "微风画室" BGM
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

/**
 * Compute G-major pentatonic frequency starting at G4 (392 Hz), cycling gently in upper register after layer 12.
 * @param {number} layer
 * @returns {number}
 */
export function pentatonicFreq(layer) {
  const n = layer < 12 ? layer : 10 + ((layer - 10) % 5);
  return 392 * PENTA[n % 5] * Math.pow(2, Math.floor(n / 5));
}

/** @typedef {import('../../../types/platform.d.ts').BgmPlayer} BgmPlayer */

/**
 * Safely schedule a linear ramp (falls back gracefully on minimal mock AudioParams).
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} time
 */
function safeLinearRamp(param, value, time) {
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, time);
  } else if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  }
}

/**
 * Safely schedule an exponential ramp (falls back gracefully on minimal mock AudioParams).
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} time
 */
function safeExpRamp(param, value, time) {
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(Math.max(0.0005, value), time);
  } else if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  }
}

/**
 * Safely set a timed AudioParam value (falls back to `.value` assignment).
 * @param {AudioParam} param
 * @param {number} value
 * @param {number} time
 */
function safeSetAt(param, value, time) {
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

export class SoundEngine {
  /**
   * @param {IPlatformAdapter} platform
   */
  constructor(platform) {
    this.platform = platform;
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {AudioBuffer | null} */
    this.noiseBuf = null;
    /** @type {BgmPlayer | null} */
    this.bgm = null;
    this.bgmSrc = BGM_ASSET_PATH;
    this.bgmSubpackage = BGM_SUBPACKAGE_NAME;
    this.bgmSubpackageReady = false;
    /** @type {Promise<boolean> | null} */
    this.bgmLoadPromise = null;
    this.bgmBaseVolume = 0.24;
    this.bgmDucked = false;
    this.bgmRequested = false;
    this.isHidden = false;
    this.muted = false;
    this.bgmEnabled = true;
    this.haptics = true;
    /** @type {SkinDef['soundStyle']} */
    this.soundStyle = 'wood';
    this.lastVibrateTs = 0;
  }

  /**
   * Attach hardware BGM player once subpackage is ready and sync play/pause/ducking state.
   */
  _attachAndSyncBgm() {
    try {
      if (!this.bgm && this.platform.createBgmPlayer) {
        this.bgm = this.platform.createBgmPlayer(this.bgmSrc);
      }
      this.syncBgm();
    } catch {
      // ignore unsupported BGM devices
    }
  }

  /**
   * Initialize and start looping background music (safe for iOS autoplay & WeChat subpackage loading).
   * Non-blocking: resolves `true` once attached, or `false` if subpackage load fails offline (SFX unaffected).
   * @param {string} [src=this.bgmSrc]
   * @param {string} [subpackageName=this.bgmSubpackage]
   * @returns {Promise<boolean>}
   */
  startBgm(src = this.bgmSrc, subpackageName = this.bgmSubpackage) {
    this.bgmSrc = src;
    this.bgmSubpackage = subpackageName;
    this.bgmRequested = true;
    if (this.bgm) {
      this.syncBgm();
      return Promise.resolve(true);
    }
    if (subpackageName && !this.bgmSubpackageReady && this.platform.loadSubpackage) {
      if (this.bgmLoadPromise) return this.bgmLoadPromise;
      const p = Promise.resolve()
        .then(() => /** @type {(name: string) => Promise<boolean>} */ (this.platform.loadSubpackage)(subpackageName))
        .then(ok => {
          this.bgmLoadPromise = null;
          if (!ok) return false;
          this.bgmSubpackageReady = true;
          this._attachAndSyncBgm();
          return Boolean(this.bgm);
        })
        .catch(() => {
          this.bgmLoadPromise = null;
          return false;
        });
      this.bgmLoadPromise = p;
      return p;
    }
    this._attachAndSyncBgm();
    return Promise.resolve(Boolean(this.bgm));
  }

  /**
   * Sync BGM play/pause state and ducked volume with current mute, bgmEnabled, and lifecycle state.
   */
  syncBgm() {
    if (!this.bgm) return;
    try {
      if (!this.muted && this.bgmEnabled && !this.isHidden && this.bgmRequested) {
        const vol = this.bgmDucked ? this.bgmBaseVolume * 0.58 : this.bgmBaseVolume;
        this.bgm.setVolume(vol);
        this.bgm.play();
      } else {
        this.bgm.pause();
      }
    } catch {
      // ignore transient iOS audio state errors
    }
  }

  /**
   * Gently dip BGM volume during big domino cascades or victory fanfare so healing SFX shines cleanly.
   * @param {boolean} ducked
   */
  setBgmDucking(ducked) {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    if (this.bgm && !this.muted && this.bgmEnabled && !this.isHidden && this.bgmRequested) {
      try {
        this.bgm.setVolume(this.bgmDucked ? this.bgmBaseVolume * 0.58 : this.bgmBaseVolume);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Lazily initialize or resume AudioContext & BGM on first user gesture.
   * Pre-builds a velvety felt-mallet / bamboo-leaf impact buffer (zero harsh static).
   */
  ensureReady() {
    try {
      if (!this.ctx) {
        this.ctx = this.platform.createAudioContext();
        if (this.ctx && this.ctx.createBuffer) {
          const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.022));
          const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const ch = buf.getChannelData(0);
          let lp1 = 0;
          let lp2 = 0;
          for (let i = 0; i < len; i++) {
            // Double-smoothed velvety wool mallet / soft bamboo brush transient
            const raw = Math.random() * 2 - 1;
            lp1 = lp1 * 0.72 + raw * 0.28;
            lp2 = lp2 * 0.72 + lp1 * 0.28;
            const u = i / len;
            const env = Math.sin(Math.min(1, u * 4.5) * (Math.PI * 0.5)) * Math.pow(1 - u, 3.2);
            ch[i] = lp2 * env;
          }
          this.noiseBuf = buf;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
        this.ctx.resume();
      }
    } catch {
      // ignore unsupported audio devices
    }
    this.startBgm();
  }

  /**
   * Handle platform hide/show and audio interruption lifecycle safely.
   * @param {'hide' | 'show'} state
   */
  onLifecycle(state) {
    this.isHidden = state === 'hide';
    this.syncBgm();
    if (!this.ctx) return;
    try {
      if (state === 'hide' && this.ctx.state === 'running' && this.ctx.suspend) this.ctx.suspend();
      if (state === 'show' && this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch {
      // ignore
    }
  }

  /**
   * Play a warm Japanese healing voice (kalimba / celesta / furin wind-chime / bamboo waterdrop)
   * for a falling domino layer.
   * Features:
   * - Velvety felt-mallet wooden touch (never harsh)
   * - Organic chorused detuned partials (airy storybook warmth)
   * - Subtle delayed furin wind-chime halo on longer cascades (layer >= 3)
   * - Strictly unchained .connect() for iOS WeChat WebAudio safety
   * @param {number} layer
   * @param {number} voiceInLayer 1-based count in current layer
   */
  playClack(layer, voiceInLayer) {
    if (voiceInLayer > SAME_LAYER_MAX_VOICES) return;
    // Gently soften upper octave chimes so high chains sparkle like glass wind-chimes without piercing
    const highSoften = layer >= 9 ? 0.66 : (layer >= 6 ? 0.78 : (layer >= 3 ? 0.90 : 1.0));
    const vol = (voiceInLayer === 1 ? 1.0 : 0.48) * highSoften;
    if (!this.ctx || this.muted) return;

    try {
      const t = this.ctx.currentTime;
      const f = pentatonicFreq(layer);

      // 1) Velvety felt-mallet / cedar brush touch (soft, cozy, never sharp)
      if (this.noiseBuf) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = this.soundStyle === 'bamboo'
          ? 1650
          : (this.soundStyle === 'musicbox' ? 2800 : (this.soundStyle === 'marimba' ? 1350 : 1550));
        bp.Q.value = this.soundStyle === 'musicbox' ? 2.2 : 1.1;
        const g = this.ctx.createGain();
        const noiseGain = this.soundStyle === 'musicbox' ? 0.11 : (this.soundStyle === 'bamboo' ? 0.24 : 0.20);
        safeSetAt(g.gain, 0.0008, t);
        safeLinearRamp(g.gain, noiseGain * vol, t + 0.003);
        safeExpRamp(g.gain, 0.0008, t + 0.022);
        n.connect(bp);
        bp.connect(g);
        g.connect(this.ctx.destination);
        n.start(t);
      }

      // 2) Tactile Japanese "poko / shishi-odoshi" wooden waterdrop body (primary voice)
      if (voiceInLayer === 1 && this.soundStyle !== 'musicbox') {
        const body = this.ctx.createOscillator();
        body.type = 'sine';
        if (this.soundStyle === 'bamboo') {
          // Hollow courtyard bamboo water-drop resonance (upward water-droplet bloom)
          safeSetAt(body.frequency, 285, t);
          safeExpRamp(body.frequency, 410, t + 0.028);
        } else {
          // Warm felt-mallet wooden cushion knock
          const baseKnock = this.soundStyle === 'marimba' ? 225 : 260;
          safeSetAt(body.frequency, baseKnock, t);
          safeExpRamp(body.frequency, baseKnock * 0.62, t + 0.026);
        }
        const gb = this.ctx.createGain();
        const bodyAmp = this.soundStyle === 'bamboo' ? 0.105 : 0.085;
        safeSetAt(gb.gain, 0.0008, t);
        safeLinearRamp(gb.gain, bodyAmp * vol, t + 0.0035);
        safeExpRamp(gb.gain, 0.0008, t + 0.042);
        body.connect(gb);
        gb.connect(this.ctx.destination);
        body.start(t);
        body.stop(t + 0.048);
      }

      // 3) Healing melodic partials tailored per skin pack (kalimba / rosewood / celesta musicbox / bamboo chime)
      /** @type {[number, OscillatorType, number, number, number][]} */
      // tuple: [freq, oscType, amp, decaySec, attackSec]
      let partials;
      if (this.soundStyle === 'marimba') {
        // 樱花绘本: warm rosewood marimba + airy sakura wind-chime shimmer
        partials = [
          [f, 'sine', 0.175, 0.46, 0.005],
          [f * 1.0018, 'sine', 0.052, 0.38, 0.008],
          [f * 2.0, 'sine', 0.036, 0.22, 0.004],
          [f * 3.98, 'sine', 0.018, 0.085, 0.003]
        ];
      } else if (this.soundStyle === 'musicbox') {
        // 星夜八音盒: dreamy Japanese hand-crank celesta music box with warm sub-body
        partials = [
          [f * 2, 'sine', 0.105, 0.56, 0.003],
          [f * 2.0022, 'sine', 0.046, 0.48, 0.006],
          [f, 'sine', 0.055, 0.34, 0.006],
          [f * 4.006, 'sine', 0.022, 0.22, 0.0025]
        ];
      } else if (this.soundStyle === 'bamboo') {
        // 和风竹林: warm courtyard bamboo xylophone + pure crystalline water-bell harmonic
        partials = [
          [f, 'sine', 0.165, 0.34, 0.0045],
          [f * 1.002, 'sine', 0.045, 0.28, 0.007],
          [f * 2.0, 'sine', 0.042, 0.18, 0.0035],
          [f * 2.756, 'sine', 0.016, 0.075, 0.0025]
        ];
      } else {
        // 原木暖阳 (默认): Japanese iyashikei Kalimba + Felt Celesta + sunlit furin whisper
        partials = [
          [f, 'sine', 0.165, 0.44, 0.0045],
          [f * 1.0019, 'sine', 0.052, 0.38, 0.0075],
          [f * 2.0, 'sine', 0.040, 0.19, 0.0035],
          [f * 3.0, 'sine', 0.013, 0.085, 0.003]
        ];
      }

      for (const [freq, type, amp, dur, atk] of partials) {
        this.spawnNote(freq, dur, amp * vol, 0, type, atk);
      }

      // 4) Dreamy sunlit furin wind-chime echo halo on cascading chains (layer >= 3, primary voice)
      if (voiceInLayer === 1 && layer >= 3) {
        const echoFreq = layer >= 7 ? f : f * 2;
        this.spawnNote(echoFreq, 0.34, 0.024 * vol, 0.105, 'sine', 0.012);
      }
    } catch {
      // ignore iOS WebAudio edge errors
    }
  }

  /**
   * Deep resonant stone-wood thud + crisp bronze ping when a Heavy ('2') domino cracks on its 1st hit.
   * Strictly unchained .connect() for iOS WeChat WebAudio safety.
   */
  playHeavyCrack() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      safeSetAt(o.frequency, 215, t);
      safeExpRamp(o.frequency, 118, t + 0.065);
      const g = this.ctx.createGain();
      safeSetAt(g.gain, 0.0008, t);
      safeLinearRamp(g.gain, 0.145, t + 0.004);
      safeExpRamp(g.gain, 0.0008, t + 0.12);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.13);

      // Warm metallic harmonic crack shimmer (D5 + A5)
      this.spawnNote(587.33, 0.11, 0.055, 0.004, 'sine', 0.003);
      this.spawnNote(880.0, 0.09, 0.032, 0.012, 'sine', 0.003);
    } catch {
      // ignore iOS WebAudio edge errors
    }
    if (this.haptics) this.platform.vibrateShort('medium');
  }

  /**
   * Airy wooden-arch glint chime when a domino wave crosses over a Bridge ('=') tile.
   * Harmonically locked to G-major pentatonic (B5 + D6).
   * @param {number} layer
   */
  playBridgePass(layer) {
    if (!this.ctx || this.muted) return;
    const f = pentatonicFreq(Math.min(10, layer + 2));
    this.spawnNote(f * 1.5, 0.18, 0.042, 0, 'sine', 0.004);
    this.spawnNote(f * 2.0, 0.14, 0.022, 0.014, 'sine', 0.004);
  }

  /**
   * Throttled light haptic pulse during cascade (>= 45ms spacing).
   * @param {number} nowMs
   */
  pulseCascadeHaptic(nowMs) {
    if (!this.haptics) return;
    if (nowMs - this.lastVibrateTs >= VIBRATE_THROTTLE_MS) {
      this.lastVibrateTs = nowMs;
      this.platform.vibrateShort('light');
    }
  }

  /**
   * Japanese healing UI tap ("水滴木珠"): feather-light upward water-droplet bead pop.
   * Inspired by Animal Crossing / Neko Atsume cozy ceramic & dewdrop clicks.
   */
  playTap() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      safeSetAt(o.frequency, 523.25, t);
      safeExpRamp(o.frequency, 698.46, t + 0.032);
      const g = this.ctx.createGain();
      safeSetAt(g.gain, 0.0008, t);
      safeLinearRamp(g.gain, 0.072, t + 0.004);
      safeExpRamp(g.gain, 0.0008, t + 0.095);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.11);

      // Tiny crystalline dewdrop sparkle above the bead
      this.spawnNote(1396.91, 0.065, 0.018, 0.006, 'sine', 0.004);
    } catch {
      // ignore
    }
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /**
   * Gentle Japanese healing undo/rewind ("时光轻退"): warm descending kalimba third (E5 -> B4).
   */
  playUndo() {
    this.spawnNote(659.25, 0.18, 0.072, 0, 'sine', 0.005);
    this.spawnNote(1318.51, 0.08, 0.016, 0, 'sine', 0.004);
    this.spawnNote(493.88, 0.26, 0.068, 0.045, 'sine', 0.006);
    this.spawnNote(494.82, 0.22, 0.022, 0.048, 'sine', 0.008);
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /**
   * Airy Japanese firefly wind-chime ("萤火风铃") when showing a level hint.
   */
  playHint() {
    const notes = [493.88, 587.33, 739.99, 987.77]; // B4 - D5 - F#5 - B5
    notes.forEach((f, idx) => {
      const d = idx * 0.052;
      this.spawnNote(f, 0.38, 0.068, d, 'sine', 0.005);
      this.spawnNote(f * 1.002, 0.32, 0.024, d + 0.003, 'sine', 0.008);
      this.spawnNote(f * 2, 0.16, 0.016, d, 'sine', 0.004);
    });
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /**
   * Comforting Japanese warm-cloud sigh ("暖云轻叹") on out-of-pushes fail — zero jarring buzz.
   */
  playFail() {
    // Warm G3 cushion + gentle descending felt-kalimba D5 -> B4 -> A4
    this.spawnNote(196.0, 0.72, 0.068, 0, 'sine', 0.014);
    this.spawnNote(587.33, 0.30, 0.088, 0, 'sine', 0.008);
    this.spawnNote(493.88, 0.36, 0.084, 0.145, 'sine', 0.008);
    this.spawnNote(440.0, 0.56, 0.088, 0.295, 'sine', 0.010);
    this.spawnNote(440.9, 0.46, 0.026, 0.300, 'sine', 0.012);
    if (this.haptics) this.platform.vibrateShort('medium');
  }

  /**
   * Studio Ghibli-inspired harp, celesta & glass furin wind-chime victory bloom ("绘本成画风铃竖琴").
   * Harmonically locked to Gmaj9 in "微风画室" BGM.
   */
  playWin() {
    // Soft warm G3 + D4 pedal pad
    this.spawnNote(196.0, 1.35, 0.095, 0, 'sine', 0.018);
    this.spawnNote(293.66, 1.15, 0.058, 0.02, 'sine', 0.018);

    // Dreamy rising Gmaj9 harp & celesta bloom (G4 - B4 - D5 - F#5 - A5 - B5 - D6 - G6)
    const notes = [392.0, 493.88, 587.33, 739.99, 880.0, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      const d = idx * 0.076;
      const baseVol = idx >= 6 ? 0.072 : (idx >= 4 ? 0.088 : 0.102);
      const decay = idx >= 6 ? 0.95 : 0.72;
      // Warm fundamental + chorused celesta twin + airy octave shimmer
      this.spawnNote(f, decay, baseVol, d, 'sine', 0.006);
      this.spawnNote(f * 1.002, decay * 0.85, baseVol * 0.34, d + 0.004, 'sine', 0.010);
      this.spawnNote(f * 2, 0.30, baseVol * 0.18, d, 'sine', 0.004);
    });

    // Final sunlit glass furin wind-chime sparkles hovering at the crest
    this.spawnNote(1975.53, 0.92, 0.022, 0.68, 'sine', 0.012); // B6
    this.spawnNote(2349.32, 1.05, 0.018, 0.78, 'sine', 0.014); // D7

    if (this.haptics) this.platform.vibrateShort('heavy');
  }

  /**
   * Core velvety tone helper with click-free attack and exponential decay.
   * @param {number} freq
   * @param {number} dur
   * @param {number} vol
   * @param {number} delay
   * @param {OscillatorType} type
   * @param {number} [attack=0.005]
   */
  spawnNote(freq, dur, vol, delay, type, attack = 0.005) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      safeSetAt(g.gain, 0.0008, t);
      safeLinearRamp(g.gain, vol, t + attack);
      safeExpRamp(g.gain, 0.0008, t + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.025);
    } catch {
      // ignore iOS WebAudio edge errors
    }
  }

  /**
   * Soft iOS-safe pitched glide helper (never chains .connect()) for adorable healing mascot voices.
   * @param {number} f0
   * @param {number} f1
   * @param {number} dur
   * @param {number} vol
   * @param {number} delay
   * @param {OscillatorType} [type='sine']
   * @param {number} [filterHz=0]
   */
  spawnGlide(f0, f1, dur, vol, delay, type = 'sine', filterHz = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      o.type = type;
      safeSetAt(o.frequency, Math.max(40, f0), t);
      safeExpRamp(o.frequency, Math.max(40, f1), t + dur * 0.85);
      const g = this.ctx.createGain();
      const atk = Math.min(0.018, dur * 0.22);
      safeSetAt(g.gain, 0.0008, t);
      safeLinearRamp(g.gain, vol, t + atk);
      safeExpRamp(g.gain, 0.0008, t + dur);
      if (filterHz > 0) {
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = filterHz;
        o.connect(flt);
        flt.connect(g);
      } else {
        o.connect(g);
      }
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.025);
    } catch {
      // ignore iOS WebAudio edge errors
    }
  }

  /**
   * Play expressive, gentle Japanese-healing mascot voices harmonized to G major pentatonic
   * when pushing dominoes, hitting combos, winning, or petting the perched skin animal.
   * Strictly unchained .connect() for iOS WeChat WebAudio safety.
   * @param {string} skinId
   * @param {'push' | 'combo' | 'pet' | 'win'} mood
   */
  playMascotSound(skinId, mood) {
    if (!this.ctx || this.muted) return;
    if (skinId === 'sakura_cat') {
      if (mood === 'push') {
        // Soft curious kitten "mrrp?" upward chirrup (G5 -> B5)
        this.spawnGlide(740.0, 987.77, 0.115, 0.052, 0, 'triangle', 1900);
        this.spawnGlide(1480.0, 1975.5, 0.085, 0.014, 0.004, 'sine', 2600);
      } else if (mood === 'combo' || mood === 'win') {
        // Joyful melodic kitten "nya~!" (D5 -> A5 -> G5) + warm kalimba sparkle
        this.spawnGlide(587.33, 932.33, 0.09, 0.064, 0, 'triangle', 1850);
        this.spawnGlide(932.33, 783.99, 0.17, 0.060, 0.08, 'triangle', 1700);
        this.spawnNote(1567.98, 0.24, 0.022, 0.09, 'sine', 0.006);
        if (mood === 'win') {
          this.spawnGlide(783.99, 1174.66, 0.14, 0.054, 0.26, 'triangle', 1900);
        }
      } else {
        // Petted: cozy soft rhythmic purr + sweet affectionate "mew~" sigh
        for (let k = 0; k < 4; k++) {
          this.spawnNote(164.81, 0.052, 0.032, k * 0.058, 'sine', 0.014);
        }
        this.spawnGlide(783.99, 1046.5, 0.095, 0.058, 0.04, 'triangle', 1800);
        this.spawnGlide(1046.5, 880.0, 0.15, 0.050, 0.125, 'triangle', 1650);
        this.spawnNote(1975.53, 0.22, 0.018, 0.14, 'sine', 0.008);
      }
      if (mood === 'pet' && this.haptics) this.platform.vibrateShort('light');
      return;
    }

    if (skinId === 'starlight_whale') {
      if (mood === 'push') {
        // Playful underwater water-bubble "bloop!" + tiny star twinkle
        this.spawnGlide(293.66, 440.0, 0.095, 0.060, 0, 'sine');
        this.spawnNote(1174.66, 0.16, 0.020, 0.045, 'sine', 0.005);
      } else if (mood === 'combo' || mood === 'win') {
        // Dreamy baby-whale singing glide + shimmering starlight spout droplets
        this.spawnGlide(392.0, 587.33, 0.22, 0.068, 0, 'sine');
        this.spawnGlide(587.33, 783.99, 0.26, 0.056, 0.15, 'sine');
        this.spawnNote(1174.66, 0.22, 0.024, 0.12, 'sine', 0.005);
        this.spawnNote(1567.98, 0.26, 0.022, 0.19, 'sine', 0.005);
        this.spawnNote(1975.53, 0.30, 0.018, 0.26, 'sine', 0.006);
      } else {
        // Petted: bubbly double-bloop whale giggle + crystalline musicbox star chord
        this.spawnGlide(392.0, 523.25, 0.085, 0.058, 0, 'sine');
        this.spawnGlide(493.88, 659.25, 0.11, 0.056, 0.095, 'sine');
        this.spawnNote(987.77, 0.28, 0.024, 0.12, 'sine', 0.006);
        this.spawnNote(1567.98, 0.34, 0.020, 0.16, 'sine', 0.006);
      }
      if (mood === 'pet' && this.haptics) this.platform.vibrateShort('light');
      return;
    }

    if (skinId === 'bamboo_panda') {
      if (mood === 'push') {
        // Crisp playful bamboo-shoot "poko" hop (G4 -> B4)
        this.spawnGlide(392.0, 493.88, 0.075, 0.062, 0, 'triangle', 1400);
        this.spawnNote(587.33, 0.11, 0.040, 0.05, 'sine', 0.004);
      } else if (mood === 'combo' || mood === 'win') {
        // Cheerful baby-panda chirp + courtyard hollow bamboo wind-chime ripple
        this.spawnGlide(587.33, 783.99, 0.09, 0.060, 0, 'triangle', 1550);
        this.spawnGlide(783.99, 987.77, 0.12, 0.054, 0.085, 'triangle', 1650);
        const chimes = [587.33, 783.99, 880.0, 1174.66];
        chimes.forEach((f, idx) => {
          this.spawnNote(f, 0.24, 0.036, 0.12 + idx * 0.048, 'sine', 0.005);
        });
      } else {
        // Petted: cozy bamboo-crunch double-munch + happy playful wooden giggle
        this.spawnGlide(440.0, 587.33, 0.07, 0.058, 0, 'triangle', 1450);
        this.spawnGlide(523.25, 783.99, 0.095, 0.056, 0.085, 'triangle', 1600);
        this.spawnNote(1174.66, 0.20, 0.024, 0.15, 'sine', 0.005);
      }
      if (mood === 'pet' && this.haptics) this.platform.vibrateShort('light');
    }
  }

  /**
   * Audition a skin's signature 3-note G-major pentatonic timbre plus its mascot's playful chirp
   * without mutating the currently equipped `this.soundStyle`.
   * Strictly unchained .connect() for iOS WeChat WebAudio safety.
   * @param {string} skinId
   * @param {SkinDef['soundStyle']} soundStyle
   */
  playSkinPreview(skinId, soundStyle) {
    if (!this.ctx || this.muted) return;
    const prevStyle = this.soundStyle;
    const layers = [0, 2, 4];
    try {
      for (let idx = 0; idx < layers.length; idx++) {
        const f = pentatonicFreq(layers[idx]);
        const d = idx * 0.095;
        if (soundStyle === 'marimba') {
          this.spawnNote(f, 0.36, 0.145, d, 'sine', 0.005);
          this.spawnNote(f * 1.0018, 0.30, 0.044, d + 0.004, 'sine', 0.008);
          this.spawnNote(f * 2.0, 0.18, 0.032, d, 'sine', 0.004);
        } else if (soundStyle === 'musicbox') {
          this.spawnNote(f * 2, 0.46, 0.095, d, 'sine', 0.003);
          this.spawnNote(f * 2.0022, 0.38, 0.040, d + 0.004, 'sine', 0.006);
          this.spawnNote(f, 0.28, 0.046, d + 0.004, 'sine', 0.006);
        } else if (soundStyle === 'bamboo') {
          this.spawnGlide(285, 410, 0.036, 0.075, d, 'sine');
          this.spawnNote(f, 0.28, 0.140, d, 'sine', 0.0045);
          this.spawnNote(f * 2.0, 0.16, 0.036, d, 'sine', 0.0035);
        } else {
          this.spawnNote(f, 0.36, 0.140, d, 'sine', 0.0045);
          this.spawnNote(f * 1.0019, 0.30, 0.044, d + 0.004, 'sine', 0.007);
          this.spawnNote(f * 2.0, 0.16, 0.034, d, 'sine', 0.0035);
        }
      }
      // Schedule gentle furin echo shimmer on top of the 3rd note
      this.spawnNote(pentatonicFreq(4) * 2, 0.32, 0.022, 0.28, 'sine', 0.010);
      // Pair with the perched mascot's signature voice (warm_wood has no mascot)
      if (skinId !== 'warm_wood') {
        this.playMascotSound(skinId, 'pet');
      } else if (this.haptics) {
        this.platform.vibrateShort('light');
      }
    } finally {
      this.soundStyle = prevStyle;
    }
  }

  /**
   * Legacy alias preserved for backward compatibility.
   * @param {number} freq
   * @param {number} dur
   * @param {number} vol
   * @param {number} delay
   * @param {OscillatorType} type
   */
  playTone(freq, dur, vol, delay, type) {
    this.spawnNote(freq, dur, vol, delay, type, 0.005);
  }
}
