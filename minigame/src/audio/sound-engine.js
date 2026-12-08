// @ts-check
import {
  BGM_ASSET_PATH,
  BGM_SUBPACKAGE_NAME,
  SAME_LAYER_MAX_VOICES,
  VIBRATE_THROTTLE_MS
} from '../core/constants.js';

/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').BgmPlayer} BgmPlayer */

// G-major pentatonic (Japanese Yo healing scale: G-A-B-D-E), harmonically locked to "微风画室" BGM
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const CASCADE_OSC_WINDOW_SEC = 0.06;
const CASCADE_OSC_SOFT_LIMIT = 12;
const CASCADE_OSC_HARD_LIMIT = 24;
const BGM_DUCK_RATIO = 0.58;

/** Optional Fish Audio healing voice cues stored inside the lazy `audio_bgm` subpackage. */
const FISH_CLIPS = {
  winClear: 'subpackages/audio_bgm/fish/win_clear.mp3',
  comboSuper: 'subpackages/audio_bgm/fish/combo_super.mp3',
  comboMega: 'subpackages/audio_bgm/fish/combo_mega.mp3',
  dailyWin: 'subpackages/audio_bgm/fish/daily_win.mp3',
  failComfort: 'subpackages/audio_bgm/fish/fail_comfort.mp3'
};

/**
 * Compute G-major pentatonic frequency starting at G4 (392 Hz), cycling gently in upper register after layer 12.
 * @param {number} layer
 * @returns {number}
 */
export function pentatonicFreq(layer) {
  const n = layer < 12 ? layer : 10 + ((layer - 10) % 5);
  return 392 * PENTA[n % 5] * Math.pow(2, Math.floor(n / 5));
}

/** @param {AudioParam} param @param {number} value @param {number} time */
function safeLinearRamp(param, value, time) {
  if (typeof param.linearRampToValueAtTime === 'function') param.linearRampToValueAtTime(value, time);
  else if (typeof param.setValueAtTime === 'function') param.setValueAtTime(value, time);
}

/** @param {AudioParam} param @param {number} value @param {number} time */
function safeExpRamp(param, value, time) {
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(Math.max(0.0005, value), time);
  } else if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  }
}

/** @param {AudioParam} param @param {number} value @param {number} time */
function safeSetAt(param, value, time) {
  if (typeof param.setValueAtTime === 'function') param.setValueAtTime(value, time);
  else param.value = value;
}

/**
 * Return healing melodic partials for a skin soundStyle (`[freq, oscType, amp, decaySec, attackSec]`).
 * @param {SkinDef['soundStyle']} style
 * @param {number} f
 * @returns {[number, OscillatorType, number, number, number][]}
 */
function stylePartials(style, f) {
  if (style === 'marimba') {
    return [[f, 'sine', 0.175, 0.46, 0.005], [f * 1.0018, 'sine', 0.052, 0.38, 0.008], [f * 2.0, 'sine', 0.036, 0.22, 0.004], [f * 3.98, 'sine', 0.018, 0.085, 0.003]];
  }
  if (style === 'musicbox') {
    return [[f * 2, 'sine', 0.105, 0.56, 0.003], [f * 2.0022, 'sine', 0.046, 0.48, 0.006], [f, 'sine', 0.055, 0.34, 0.006], [f * 4.006, 'sine', 0.022, 0.22, 0.0025]];
  }
  if (style === 'bamboo') {
    return [[f, 'sine', 0.165, 0.34, 0.0045], [f * 1.002, 'sine', 0.045, 0.28, 0.007], [f * 2.0, 'sine', 0.042, 0.18, 0.0035], [f * 2.756, 'sine', 0.016, 0.075, 0.0025]];
  }
  return [[f, 'sine', 0.165, 0.44, 0.0045], [f * 1.0019, 'sine', 0.052, 0.38, 0.0075], [f * 2.0, 'sine', 0.040, 0.19, 0.0035], [f * 3.0, 'sine', 0.013, 0.085, 0.003]];
}

export class SoundEngine {
  /** @param {IPlatformAdapter} platform */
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
    this.bgmCurrentVolume = 0.24;
    this.bgmTargetVolume = 0.24;
    this.bgmDucked = false;
    this.bgmRequested = false;
    this.isHidden = false;
    this.muted = false;
    this.bgmEnabled = true;
    this.haptics = true;
    /** @type {SkinDef['soundStyle']} */
    this.soundStyle = 'wood';
    this.lastVibrateTs = 0;
    /** @type {number[]} */
    this._cascadeOscTimes = [];
    this._lastCascadeT = 0;
  }

  /** @returns {number} */
  _bgmDesiredVolume() {
    return this.bgmDucked ? this.bgmBaseVolume * BGM_DUCK_RATIO : this.bgmBaseVolume;
  }

  /**
   * Prune expired timestamps in the short sliding cascade oscillator window and return active count.
   * Prevents 2x fast-forward cascades from overloading iOS WebAudio polyphony.
   * @param {number} t
   * @returns {number}
   */
  _cascadeLoad(t) {
    if (t < this._lastCascadeT) this._cascadeOscTimes.length = 0;
    this._lastCascadeT = t;
    const cutoff = t - CASCADE_OSC_WINDOW_SEC;
    let keepFrom = 0;
    while (keepFrom < this._cascadeOscTimes.length && this._cascadeOscTimes[keepFrom] < cutoff) {
      keepFrom++;
    }
    if (keepFrom > 0) this._cascadeOscTimes.splice(0, keepFrom);
    return this._cascadeOscTimes.length;
  }

  /** @param {number} t @param {number} count */
  _recordCascadeOscs(t, count) {
    for (let i = 0; i < count; i++) this._cascadeOscTimes.push(t);
  }

  /**
   * Play a gentle Fish Audio voice clip inside `audio_bgm` ONLY when subpackage is ready & unmuted.
   * @param {string} clipPath
   * @param {number} [volume=0.36]
   */
  _playFishClip(clipPath, volume = 0.36) {
    if (!this.bgmSubpackageReady || this.muted || this.isHidden) return;
    if (typeof this.platform.playAudioClip !== 'function') return;
    try {
      this.platform.playAudioClip(clipPath, volume);
    } catch {
      // ignore offline or unsupported clip errors
    }
  }

  /** Attach hardware BGM player once subpackage is ready and sync play/pause/ducking state. */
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
   * Lazily initialize and start looping BGM (only downloads `audio_bgm` when unmuted & BGM enabled).
   * Non-blocking: resolves `true` once attached, or `false` if muted/disabled/offline (SFX unaffected).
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
    if (this.muted || !this.bgmEnabled) return Promise.resolve(false);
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
    if (!this.platform.loadSubpackage) this.bgmSubpackageReady = true;
    this._attachAndSyncBgm();
    return Promise.resolve(Boolean(this.bgm));
  }

  /** Sync BGM play/pause state and trigger deferred subpackage load once unmuted/enabled. */
  syncBgm() {
    this.bgmTargetVolume = this._bgmDesiredVolume();
    if (!this.bgm) {
      if (this.bgmRequested && !this.muted && this.bgmEnabled && !this.isHidden) {
        void this.startBgm();
      }
      return;
    }
    try {
      if (!this.muted && this.bgmEnabled && !this.isHidden && this.bgmRequested) {
        this.bgmCurrentVolume = this.bgmTargetVolume;
        this.bgm.setVolume(this.bgmCurrentVolume);
        this.bgm.play();
      } else {
        this.bgm.pause();
      }
    } catch {
      // ignore transient iOS audio state errors
    }
  }

  /**
   * Set BGM ducking target with a gentle 20% immediate nudge; `stepBgmFade(dtSec)` finishes the ramp smoothly.
   * @param {boolean} ducked
   */
  setBgmDucking(ducked) {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    const target = this._bgmDesiredVolume();
    this.bgmTargetVolume = target;
    if (this.bgm && !this.muted && this.bgmEnabled && !this.isHidden && this.bgmRequested) {
      this.bgmCurrentVolume += (target - this.bgmCurrentVolume) * 0.2;
      try {
        this.bgm.setVolume(this.bgmCurrentVolume);
      } catch {
        // ignore transient iOS audio state errors
      }
    }
  }

  /**
   * Smoothly interpolate BGM volume between `bgmBaseVolume` (0.24) and ducked (`0.24 * 0.58`).
   * @param {number} dtSec
   */
  stepBgmFade(dtSec) {
    if (!this.bgm || this.muted || !this.bgmEnabled || this.isHidden || !this.bgmRequested) return;
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    const target = this._bgmDesiredVolume();
    this.bgmTargetVolume = target;
    const diff = target - this.bgmCurrentVolume;
    if (Math.abs(diff) < 0.0005) {
      if (this.bgmCurrentVolume !== target) {
        this.bgmCurrentVolume = target;
        try { this.bgm.setVolume(target); } catch { /* ignore */ }
      }
      return;
    }
    const dt = Math.min(1, dtSec);
    const rate = target < this.bgmCurrentVolume ? 10 : 4.5;
    const next = this.bgmCurrentVolume + diff * (1 - Math.exp(-rate * dt));
    this.bgmCurrentVolume = Math.abs(target - next) < 0.0005 ? target : next;
    try {
      this.bgm.setVolume(this.bgmCurrentVolume);
    } catch {
      // ignore transient iOS audio state errors
    }
  }

  /** Lazily initialize or resume AudioContext & BGM on first user gesture. */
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
            const raw = Math.random() * 2 - 1;
            lp1 = lp1 * 0.72 + raw * 0.28;
            lp2 = lp2 * 0.72 + lp1 * 0.28;
            const u = i / len;
            ch[i] = lp2 * Math.sin(Math.min(1, u * 4.5) * (Math.PI * 0.5)) * Math.pow(1 - u, 3.2);
          }
          this.noiseBuf = buf;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch {
      // ignore unsupported audio devices
    }
    this.startBgm();
  }

  /**
   * Handle platform hide/show lifecycle; auto-retries deferred/offline `audio_bgm` on `'show'`.
   * @param {'hide' | 'show'} state
   */
  onLifecycle(state) {
    this.isHidden = state === 'hide';
    if (state === 'show' && !this.bgm && this.bgmRequested && !this.muted && this.bgmEnabled) {
      void this.startBgm();
    } else {
      this.syncBgm();
    }
    if (!this.ctx) return;
    try {
      if (state === 'hide' && this.ctx.state === 'running' && this.ctx.suspend) this.ctx.suspend();
      if (state === 'show' && this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch {
      // ignore
    }
  }

  /**
   * Play a warm Japanese healing voice (kalimba / celesta / furin / bamboo) for a falling domino layer.
   * Strictly unchained `.connect()` for iOS WeChat WebAudio safety.
   * @param {number} layer
   * @param {number} voiceInLayer 1-based count in current layer
   */
  playClack(layer, voiceInLayer) {
    if (voiceInLayer > SAME_LAYER_MAX_VOICES) return;
    const highSoften = layer >= 9 ? 0.66 : (layer >= 6 ? 0.78 : (layer >= 3 ? 0.90 : 1.0));
    const vol = (voiceInLayer === 1 ? 1.0 : 0.48) * highSoften;
    if (!this.ctx || this.muted) return;

    try {
      const t = this.ctx.currentTime;
      const load = this._cascadeLoad(t);
      if (load >= CASCADE_OSC_HARD_LIMIT) return;
      const lightMode = load >= CASCADE_OSC_SOFT_LIMIT;
      const f = pentatonicFreq(layer);
      let spawned = 0;

      // 1) Velvety felt-mallet / cedar brush touch
      if (!lightMode && this.noiseBuf) {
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
        spawned++;
      }

      // 2) Tactile Japanese "poko / shishi-odoshi" wooden waterdrop body (primary voice)
      if (!lightMode && voiceInLayer === 1 && this.soundStyle !== 'musicbox') {
        const body = this.ctx.createOscillator();
        body.type = 'sine';
        if (this.soundStyle === 'bamboo') {
          safeSetAt(body.frequency, 285, t);
          safeExpRamp(body.frequency, 410, t + 0.028);
        } else {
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
        spawned++;
      }

      // 3) Healing melodic partials tailored per skin pack
      const partials = stylePartials(this.soundStyle, f);
      const activePartials = lightMode ? partials.slice(0, 2) : partials;
      const gainScale = lightMode ? vol * 0.85 : vol;
      for (const [freq, type, amp, dur, atk] of activePartials) {
        this.spawnNote(freq, dur, amp * gainScale, 0, type, atk);
        spawned++;
      }

      // 4) Sunlit furin wind-chime echo halo on cascading chains
      if (!lightMode && voiceInLayer === 1 && layer >= 3) {
        this.spawnNote(layer >= 7 ? f : f * 2, 0.34, 0.024 * vol, 0.105, 'sine', 0.012);
        spawned++;
      }
      this._recordCascadeOscs(t, spawned);
    } catch {
      // ignore iOS WebAudio edge errors
    }
  }

  /**
   * Deep resonant stone-wood thud + bronze ping when a Heavy ('2') domino cracks on its 1st hit.
   * Throttled by `voiceInLayer` and guarded against rapid 2x oscillator bursts on iOS.
   * @param {number} [voiceInLayer=1]
   */
  playHeavyCrack(voiceInLayer = 1) {
    if (voiceInLayer > SAME_LAYER_MAX_VOICES) return;
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const load = this._cascadeLoad(t);
      if (load >= CASCADE_OSC_HARD_LIMIT) return;
      const lightMode = load >= CASCADE_OSC_SOFT_LIMIT;
      const vol = voiceInLayer === 1 ? 1.0 : 0.52;
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      safeSetAt(o.frequency, 215, t);
      safeExpRamp(o.frequency, 118, t + 0.065);
      const g = this.ctx.createGain();
      safeSetAt(g.gain, 0.0008, t);
      safeLinearRamp(g.gain, 0.145 * vol, t + 0.004);
      safeExpRamp(g.gain, 0.0008, t + 0.12);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
      let spawned = 1;
      if (!lightMode) {
        this.spawnNote(587.33, 0.11, 0.055 * vol, 0.004, 'sine', 0.003);
        this.spawnNote(880.0, 0.09, 0.032 * vol, 0.012, 'sine', 0.003);
        spawned += 2;
      }
      this._recordCascadeOscs(t, spawned);
    } catch {
      // ignore iOS WebAudio edge errors
    }
    if (voiceInLayer === 1 && this.haptics) this.platform.vibrateShort('medium');
  }

  /**
   * Airy wooden-arch glint chime when a domino wave crosses over a Bridge ('=') tile.
   * Throttled by `voiceInLayer` and guarded against rapid 2x oscillator bursts on iOS.
   * @param {number} layer
   * @param {number} [voiceInLayer=1]
   */
  playBridgePass(layer, voiceInLayer = 1) {
    if (voiceInLayer > SAME_LAYER_MAX_VOICES) return;
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const load = this._cascadeLoad(t);
    if (load >= CASCADE_OSC_HARD_LIMIT) return;
    const lightMode = load >= CASCADE_OSC_SOFT_LIMIT;
    const vol = voiceInLayer === 1 ? 1.0 : 0.52;
    const f = pentatonicFreq(Math.min(10, layer + 2));
    this.spawnNote(f * 1.5, 0.18, 0.042 * vol, 0, 'sine', 0.004);
    if (!lightMode) this.spawnNote(f * 2.0, 0.14, 0.022 * vol, 0.014, 'sine', 0.004);
    this._recordCascadeOscs(t, lightMode ? 1 : 2);
  }

  /**
   * Optional Fish Audio voice cue when finishing a high-combo cascade (>= 40 / >= 80).
   * @param {number} chainSize
   */
  playComboVoice(chainSize) {
    if (chainSize >= 80) this._playFishClip(FISH_CLIPS.comboMega, 0.36);
    else if (chainSize >= 40) this._playFishClip(FISH_CLIPS.comboSuper, 0.34);
  }

  /** Throttled light haptic pulse during cascade (>= 45ms spacing). @param {number} nowMs */
  pulseCascadeHaptic(nowMs) {
    if (!this.haptics) return;
    if (nowMs - this.lastVibrateTs >= VIBRATE_THROTTLE_MS) {
      this.lastVibrateTs = nowMs;
      this.platform.vibrateShort('light');
    }
  }

  /** Japanese healing UI tap ("水滴木珠"): feather-light upward water-droplet bead pop. */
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
      this.spawnNote(1396.91, 0.065, 0.018, 0.006, 'sine', 0.004);
    } catch {
      // ignore
    }
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /** Gentle Japanese healing undo/rewind ("时光轻退"): warm descending kalimba third (E5 -> B4). */
  playUndo() {
    this.spawnNote(659.25, 0.18, 0.072, 0, 'sine', 0.005);
    this.spawnNote(1318.51, 0.08, 0.016, 0, 'sine', 0.004);
    this.spawnNote(493.88, 0.26, 0.068, 0.045, 'sine', 0.006);
    this.spawnNote(494.82, 0.22, 0.022, 0.048, 'sine', 0.008);
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /** Airy Japanese firefly wind-chime ("萤火风铃") when showing a level hint. */
  playHint() {
    [493.88, 587.33, 739.99, 987.77].forEach((f, idx) => {
      const d = idx * 0.052;
      this.spawnNote(f, 0.38, 0.068, d, 'sine', 0.005);
      this.spawnNote(f * 1.002, 0.32, 0.024, d + 0.003, 'sine', 0.008);
      this.spawnNote(f * 2, 0.16, 0.016, d, 'sine', 0.004);
    });
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /** Comforting warm-cloud sigh ("暖云轻叹") on out-of-pushes fail + gentle Fish Audio comfort cue. */
  playFail() {
    this.spawnNote(196.0, 0.72, 0.068, 0, 'sine', 0.014);
    this.spawnNote(587.33, 0.30, 0.088, 0, 'sine', 0.008);
    this.spawnNote(493.88, 0.36, 0.084, 0.145, 'sine', 0.008);
    this.spawnNote(440.0, 0.56, 0.088, 0.295, 'sine', 0.010);
    this.spawnNote(440.9, 0.46, 0.026, 0.300, 'sine', 0.012);
    this._playFishClip(FISH_CLIPS.failComfort, 0.34);
    if (this.haptics) this.platform.vibrateShort('medium');
  }

  /**
   * Ghibli-inspired harp, celesta & glass furin victory bloom + Fish Audio celebration cue.
   * @param {boolean} [isDaily=false]
   */
  playWin(isDaily = false) {
    this.spawnNote(196.0, 1.35, 0.095, 0, 'sine', 0.018);
    this.spawnNote(293.66, 1.15, 0.058, 0.02, 'sine', 0.018);
    [392.0, 493.88, 587.33, 739.99, 880.0, 987.77, 1174.66, 1567.98].forEach((f, idx) => {
      const d = idx * 0.076;
      const baseVol = idx >= 6 ? 0.072 : (idx >= 4 ? 0.088 : 0.102);
      const decay = idx >= 6 ? 0.95 : 0.72;
      this.spawnNote(f, decay, baseVol, d, 'sine', 0.006);
      this.spawnNote(f * 1.002, decay * 0.85, baseVol * 0.34, d + 0.004, 'sine', 0.010);
      this.spawnNote(f * 2, 0.30, baseVol * 0.18, d, 'sine', 0.004);
    });
    this.spawnNote(1975.53, 0.92, 0.022, 0.68, 'sine', 0.012);
    this.spawnNote(2349.32, 1.05, 0.018, 0.78, 'sine', 0.014);
    this._playFishClip(isDaily ? FISH_CLIPS.dailyWin : FISH_CLIPS.winClear, 0.36);
    if (this.haptics) this.platform.vibrateShort('heavy');
  }

  /** Dedicated Daily Challenge victory celebration helper. */
  playDailyWin() {
    this.playWin(true);
  }

  /**
   * Core velvety tone helper with click-free attack and exponential decay.
   * @param {number} freq @param {number} dur @param {number} vol @param {number} delay
   * @param {OscillatorType} type @param {number} [attack=0.005]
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
   * Soft iOS-safe pitched glide helper (never chains `.connect()`) for adorable healing mascot voices.
   * @param {number} f0 @param {number} f1 @param {number} dur @param {number} vol
   * @param {number} delay @param {OscillatorType} [type='sine'] @param {number} [filterHz=0]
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
   * Play expressive, gentle Japanese-healing mascot voices harmonized to G major pentatonic.
   * @param {string} skinId @param {'push' | 'combo' | 'pet' | 'win'} mood @param {number} [baseDelay=0]
   */
  playMascotSound(skinId, mood, baseDelay = 0) {
    if (!this.ctx || this.muted) return;
    const d0 = Math.max(0, baseDelay);
    let matched = false;
    if (skinId === 'sakura_cat') {
      matched = true;
      if (mood === 'push') {
        this.spawnGlide(740.0, 987.77, 0.115, 0.052, d0, 'triangle', 1900);
        this.spawnGlide(1480.0, 1975.5, 0.085, 0.014, d0 + 0.004, 'sine', 2600);
      } else if (mood === 'combo' || mood === 'win') {
        this.spawnGlide(587.33, 932.33, 0.09, 0.064, d0, 'triangle', 1850);
        this.spawnGlide(932.33, 783.99, 0.17, 0.060, d0 + 0.08, 'triangle', 1700);
        this.spawnNote(1567.98, 0.24, 0.022, d0 + 0.09, 'sine', 0.006);
        if (mood === 'win') this.spawnGlide(783.99, 1174.66, 0.14, 0.054, d0 + 0.26, 'triangle', 1900);
      } else {
        for (let k = 0; k < 4; k++) this.spawnNote(164.81, 0.052, 0.032, d0 + k * 0.058, 'sine', 0.014);
        this.spawnGlide(783.99, 1046.5, 0.095, 0.058, d0 + 0.04, 'triangle', 1800);
        this.spawnGlide(1046.5, 880.0, 0.15, 0.050, d0 + 0.125, 'triangle', 1650);
        this.spawnNote(1975.53, 0.22, 0.018, d0 + 0.14, 'sine', 0.008);
      }
    } else if (skinId === 'starlight_whale') {
      matched = true;
      if (mood === 'push') {
        this.spawnGlide(293.66, 440.0, 0.095, 0.060, d0, 'sine');
        this.spawnNote(1174.66, 0.16, 0.020, d0 + 0.045, 'sine', 0.005);
      } else if (mood === 'combo' || mood === 'win') {
        this.spawnGlide(392.0, 587.33, 0.22, 0.068, d0, 'sine');
        this.spawnGlide(587.33, 783.99, 0.26, 0.056, d0 + 0.15, 'sine');
        this.spawnNote(1174.66, 0.22, 0.024, d0 + 0.12, 'sine', 0.005);
        this.spawnNote(1567.98, 0.26, 0.022, d0 + 0.19, 'sine', 0.005);
        this.spawnNote(1975.53, 0.30, 0.018, d0 + 0.26, 'sine', 0.006);
      } else {
        this.spawnGlide(392.0, 523.25, 0.085, 0.058, d0, 'sine');
        this.spawnGlide(493.88, 659.25, 0.11, 0.056, d0 + 0.095, 'sine');
        this.spawnNote(987.77, 0.28, 0.024, d0 + 0.12, 'sine', 0.006);
        this.spawnNote(1567.98, 0.34, 0.020, d0 + 0.16, 'sine', 0.006);
      }
    } else if (skinId === 'bamboo_panda') {
      matched = true;
      if (mood === 'push') {
        this.spawnGlide(392.0, 493.88, 0.075, 0.062, d0, 'triangle', 1400);
        this.spawnNote(587.33, 0.11, 0.040, d0 + 0.05, 'sine', 0.004);
      } else if (mood === 'combo' || mood === 'win') {
        this.spawnGlide(587.33, 783.99, 0.09, 0.060, d0, 'triangle', 1550);
        this.spawnGlide(783.99, 987.77, 0.12, 0.054, d0 + 0.085, 'triangle', 1650);
        [587.33, 783.99, 880.0, 1174.66].forEach((f, i) => this.spawnNote(f, 0.24, 0.036, d0 + 0.12 + i * 0.048, 'sine', 0.005));
      } else {
        this.spawnGlide(440.0, 587.33, 0.07, 0.058, d0, 'triangle', 1450);
        this.spawnGlide(523.25, 783.99, 0.095, 0.056, d0 + 0.085, 'triangle', 1600);
        this.spawnNote(1174.66, 0.20, 0.024, d0 + 0.15, 'sine', 0.005);
      }
    }
    if (matched && mood === 'pet' && this.haptics) this.platform.vibrateShort('light');
  }

  /**
   * Audition a skin's 3-note G-major pentatonic timbre + staggered mascot chirp without mutating `soundStyle`.
   * @param {string} skinId @param {SkinDef['soundStyle']} soundStyle
   */
  playSkinPreview(skinId, soundStyle) {
    if (!this.ctx || this.muted) return;
    [0, 2, 4].forEach((layer, idx) => {
      const f = pentatonicFreq(layer);
      const d = idx * 0.095;
      if (soundStyle === 'bamboo') this.spawnGlide(285, 410, 0.036, 0.075, d, 'sine');
      for (const [freq, type, amp, dur, atk] of stylePartials(soundStyle, f).slice(0, 3)) {
        this.spawnNote(freq, dur * 0.82, amp * 0.85, d, type, atk);
      }
    });
    this.spawnNote(pentatonicFreq(4) * 2, 0.32, 0.022, 0.28, 'sine', 0.010);
    if (skinId !== 'warm_wood') this.playMascotSound(skinId, 'pet', 0.24);
    else if (this.haptics) this.platform.vibrateShort('light');
  }

  /** Legacy alias preserved for backward compatibility. @param {number} freq @param {number} dur @param {number} vol @param {number} delay @param {OscillatorType} type */
  playTone(freq, dur, vol, delay, type) { this.spawnNote(freq, dur, vol, delay, type, 0.005); }
}
