// @ts-check
import { SAME_LAYER_MAX_VOICES, VIBRATE_THROTTLE_MS } from '../core/constants.js';

/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

/**
 * Compute G-major pentatonic frequency starting at G4 (392 Hz), cycling in high register after layer 12.
 * @param {number} layer
 * @returns {number}
 */
export function pentatonicFreq(layer) {
  const n = layer < 12 ? layer : 10 + ((layer - 10) % 5);
  return 392 * PENTA[n % 5] * Math.pow(2, Math.floor(n / 5));
}

/** @typedef {import('../../../types/platform.d.ts').BgmPlayer} BgmPlayer */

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
    this.bgmSrc = 'assets/bgm_moonlight_studio.mp3';
    this.bgmBaseVolume = 0.34;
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
   * Initialize and start looping background music (safe for iOS autoplay & WeChat InnerAudioContext).
   * @param {string} [src='assets/bgm_moonlight_studio.mp3']
   */
  startBgm(src = this.bgmSrc) {
    this.bgmSrc = src;
    this.bgmRequested = true;
    try {
      if (!this.bgm && this.platform.createBgmPlayer) {
        this.bgm = this.platform.createBgmPlayer(src);
      }
      this.syncBgm();
    } catch {
      // ignore unsupported BGM devices
    }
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
   * Gently dip BGM volume during big domino cascades or victory fanfare so pentatonic SFX shines cleanly.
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
   */
  ensureReady() {
    try {
      if (!this.ctx) {
        this.ctx = this.platform.createAudioContext();
        if (this.ctx && this.ctx.createBuffer) {
          const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.024));
          const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const ch = buf.getChannelData(0);
          let prev = 0;
          for (let i = 0; i < len; i++) {
            // Soft low-passed wooden tap noise (warm, never harsh static)
            const raw = Math.random() * 2 - 1;
            prev = prev * 0.62 + raw * 0.38;
            const env = Math.pow(1 - i / len, 3.6);
            ch[i] = prev * env;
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
   * Play warm wooden domino clack + velvety G-major pentatonic note for a given cascade layer.
   * Caps same-layer voices at 2 and gently attenuates upper octaves to stay warm & ASMR-like.
   * @param {number} layer
   * @param {number} voiceInLayer 1-based count in current layer
   */
  playClack(layer, voiceInLayer) {
    if (voiceInLayer > SAME_LAYER_MAX_VOICES) return;
    const highSoften = layer >= 8 ? 0.78 : (layer >= 5 ? 0.88 : 1.0);
    const vol = (voiceInLayer === 1 ? 1.0 : 0.56) * highSoften;
    if (!this.ctx || this.muted) return;

    try {
      const t = this.ctx.currentTime;
      const f = pentatonicFreq(layer);

      // 1) Crisp warm wooden impact transient (filtered tap noise, 24ms)
      if (this.noiseBuf) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = this.soundStyle === 'bamboo'
          ? 2100
          : (this.soundStyle === 'musicbox' ? 3600 : 2550);
        bp.Q.value = this.soundStyle === 'musicbox' ? 2.4 : 1.5;
        const g = this.ctx.createGain();
        const noiseGain = this.soundStyle === 'musicbox' ? 0.22 : 0.42;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(noiseGain * vol, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
        n.connect(bp);
        bp.connect(g);
        g.connect(this.ctx.destination);
        n.start(t);
      }

      // 2) Tactile wooden body knock (short pitch-dropping low-mid thump on primary voice)
      if (voiceInLayer === 1 && this.soundStyle !== 'musicbox') {
        const body = this.ctx.createOscillator();
        body.type = 'sine';
        const baseKnock = this.soundStyle === 'bamboo' ? 320 : 235;
        body.frequency.setValueAtTime(baseKnock, t);
        body.frequency.exponentialRampToValueAtTime(baseKnock * 0.52, t + 0.032);
        const gb = this.ctx.createGain();
        gb.gain.setValueAtTime(0.001, t);
        gb.gain.linearRampToValueAtTime(0.16 * vol, t + 0.0025);
        gb.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
        body.connect(gb);
        gb.connect(this.ctx.destination);
        body.start(t);
        body.stop(t + 0.045);
      }

      // 3) Melodic tone tailored by active sound pack (smooth 2.5ms attack eliminates pops)
      /** @type {[number, OscillatorType, number, number][]} */
      let partials;
      if (this.soundStyle === 'marimba') {
        partials = [[f, 'sine', 0.21, 0.28], [f * 2, 'sine', 0.045, 0.14], [f * 3.98, 'sine', 0.035, 0.07]];
      } else if (this.soundStyle === 'musicbox') {
        partials = [[f * 2, 'sine', 0.13, 0.40], [f * 4.01, 'sine', 0.035, 0.20]];
      } else if (this.soundStyle === 'bamboo') {
        partials = [[f, 'triangle', 0.16, 0.19], [f * 2.75, 'sine', 0.04, 0.09]];
      } else {
        partials = [[f, 'sine', 0.19, 0.22], [f * 2, 'sine', 0.04, 0.12], [f * 3.98, 'sine', 0.025, 0.07]];
      }

      for (const [freq, type, amp, dur] of partials) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g2 = this.ctx.createGain();
        g2.gain.setValueAtTime(0.0008, t);
        g2.gain.linearRampToValueAtTime(amp * vol, t + 0.0028);
        g2.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(g2);
        g2.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
      }
    } catch {
      // ignore iOS WebAudio edge errors
    }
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
   * Warm tactile wooden button/undo pop (G-major harmonic pair, zero sterile beep).
   */
  playUndo() {
    this.playTone(587.33, 0.065, 0.075, 0, 'sine');
    this.playTone(392.0, 0.09, 0.055, 0.028, 'sine');
    if (this.haptics) this.platform.vibrateShort('light');
  }

  /**
   * Soft warm descending wooden marimba 2-note sigh on fail (gentle, non-jarring).
   */
  playFail() {
    this.playTone(293.66, 0.22, 0.14, 0, 'sine');
    this.playTone(246.94, 0.34, 0.15, 0.13, 'sine');
    this.playTone(493.88, 0.14, 0.03, 0.13, 'sine');
    if (this.haptics) this.platform.vibrateShort('medium');
  }

  /**
   * Warm G-major storybook harp-bell victory bloom (harmonically locked to Moonlight Studio BGM).
   */
  playWin() {
    // Warm G3 foundation + ascending G-major pentatonic shimmer (G4-B4-D5-G5-A5-B5-D6)
    this.playTone(196.0, 0.95, 0.12, 0, 'sine');
    const notes = [392.0, 493.88, 587.33, 783.99, 880.0, 987.77, 1174.66];
    notes.forEach((f, idx) => {
      const vol = idx >= 4 ? 0.105 : 0.125;
      this.playTone(f, 0.62, vol, idx * 0.072, 'sine');
      this.playTone(f * 2, 0.26, vol * 0.22, idx * 0.072, 'sine');
    });
    if (this.haptics) this.platform.vibrateShort('heavy');
  }

  /**
   * @param {number} freq
   * @param {number} dur
   * @param {number} vol
   * @param {number} delay
   * @param {OscillatorType} type
   */
  playTone(freq, dur, vol, delay, type) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {
      // ignore iOS WebAudio edge errors
    }
  }
}
