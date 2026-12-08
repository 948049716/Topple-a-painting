// @ts-check
/** @typedef {import('../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../types/platform.d.ts').ViewportMetrics} ViewportMetrics */
/** @typedef {import('../types/platform.d.ts').PointerPayload} PointerPayload */
/** @typedef {import('../types/platform.d.ts').AdResult} AdResult */
/** @typedef {import('../types/platform.d.ts').CanvasLike} CanvasLike */

/**
 * Browser / Desktop preview implementation of IPlatformAdapter loading the exact same
 * `minigame/src/` ESM codebase.
 * @implements {IPlatformAdapter}
 */
export class WebPreviewAdapter {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {string} [baseUrl='../minigame/']
   */
  constructor(canvas, baseUrl = '../minigame/') {
    /** @type {'web'} */
    this.name = 'web';
    this.canvas = canvas;
    this.baseUrl = baseUrl;
    /** @type {((p: PointerPayload) => void)[]} */
    this.downCbs = [];
    /** @type {((p: PointerPayload) => void)[]} */
    this.moveCbs = [];
    /** @type {((p: PointerPayload) => void)[]} */
    this.upCbs = [];
    /** @type {((m: ViewportMetrics) => void)[]} */
    this.resizeCbs = [];
    /** @type {((s: 'hide' | 'show') => void)[]} */
    this.lifeCbs = [];
    /** @type {((deltaY: number) => void)[]} */
    this.wheelCbs = [];
    /** @type {HTMLAudioElement | null} */
    this.clipAudio = null;
    this.dragging = false;

    this.bindDOM();
  }

  bindDOM() {
    this.canvas.style.touchAction = 'none';
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());

    /** @param {PointerEvent} e */
    const toPayload = e => {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId };
    };

    this.canvas.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.dragging = true;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      const p = toPayload(e);
      for (const cb of this.downCbs) cb(p);
    });

    this.canvas.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      const p = toPayload(e);
      for (const cb of this.moveCbs) cb(p);
    });

    /** @param {PointerEvent} e */
    const end = e => {
      if (!this.dragging) return;
      this.dragging = false;
      const p = toPayload(e);
      for (const cb of this.upCbs) cb(p);
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      for (const cb of this.wheelCbs) cb(delta);
    }, { passive: false });

    window.addEventListener('resize', () => {
      const m = this.getViewportMetrics();
      for (const cb of this.resizeCbs) cb(m);
    });

    document.addEventListener('visibilitychange', () => {
      const state = document.hidden ? 'hide' : 'show';
      for (const cb of this.lifeCbs) cb(state);
    });
  }

  /** @returns {CanvasLike} */
  createMainCanvas() {
    return this.canvas;
  }

  /**
   * @param {number} w
   * @param {number} h
   * @returns {CanvasLike}
   */
  createOffscreenCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /** @returns {ViewportMetrics} */
  getViewportMetrics() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    const rawRatio = window.devicePixelRatio || 1;
    const dpr = Math.min(3, Math.max(2, rawRatio < 2 ? rawRatio * 2 : rawRatio));
    return {
      width: w,
      height: h,
      dpr: Math.round(dpr * 100) / 100,
      safeTop: 8,
      safeBottom: 6,
      capsuleRect: null
    };
  }

  /**
   * @param {(ts: number) => void} cb
   * @returns {number}
   */
  requestAnimationFrame(cb) {
    return window.requestAnimationFrame(cb);
  }

  /**
   * @template T
   * @param {string} relPath
   * @returns {Promise<T>}
   */
  async loadJson(relPath) {
    const res = await fetch(this.baseUrl + relPath);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${relPath}`);
    return res.json();
  }

  /** @param {(p: PointerPayload) => void} cb */
  onPointerDown(cb) { this.downCbs.push(cb); }
  /** @param {(p: PointerPayload) => void} cb */
  onPointerMove(cb) { this.moveCbs.push(cb); }
  /** @param {(p: PointerPayload) => void} cb */
  onPointerUp(cb) { this.upCbs.push(cb); }
  /** @param {(deltaY: number) => void} cb */
  onWheel(cb) { this.wheelCbs.push(cb); }
  /** @param {(m: ViewportMetrics) => void} cb */
  onResize(cb) { this.resizeCbs.push(cb); }
  /** @param {(s: 'hide' | 'show') => void} cb */
  onLifecycle(cb) { this.lifeCbs.push(cb); }

  /** @returns {AudioContext | null} */
  createAudioContext() {
    const Ctor = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    return Ctor ? new Ctor() : null;
  }

  /**
   * Browser looping BGM player with safe autoplay rejection handling.
   * @param {string} relPath
   * @returns {import('../types/platform.d.ts').BgmPlayer | null}
   */
  createBgmPlayer(relPath) {
    try {
      const audio = new Audio(this.baseUrl + relPath);
      audio.loop = true;
      audio.volume = 0.24;
      return {
        play() {
          try {
            if (audio.paused) {
              const p = audio.play();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            }
          } catch {
            // ignore autoplay block until user gesture
          }
        },
        pause() {
          try {
            audio.pause();
          } catch {
            // ignore
          }
        },
        setVolume(vol) {
          try {
            audio.volume = Math.max(0, Math.min(1, vol));
          } catch {
            // ignore
          }
        },
        destroy() {
          try {
            audio.pause();
            audio.src = '';
          } catch {
            // ignore
          }
        }
      };
    } catch {
      return null;
    }
  }

  /**
   * Play a one-shot non-looping audio clip reusing a single HTMLAudioElement.
   * @param {string} relPath
   * @param {number} [volume=0.36]
   */
  playAudioClip(relPath, volume = 0.36) {
    if (!relPath) return;
    try {
      if (!this.clipAudio) {
        this.clipAudio = new Audio();
        this.clipAudio.loop = false;
      }
      if (this.clipAudio.src) {
        this.clipAudio.pause();
        this.clipAudio.currentTime = 0;
      }
      this.clipAudio.volume = Math.max(0, Math.min(1, volume));
      this.clipAudio.src = /^https?:\/\//i.test(relPath) ? relPath : (this.baseUrl + relPath);
      const p = this.clipAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // ignore autoplay block until user gesture
    }
  }

  /** @param {'light' | 'medium' | 'heavy'} [type='light'] */
  vibrateShort(type = 'light') {
    const ms = type === 'heavy' ? 28 : (type === 'medium' ? 18 : 8);
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      // ignore
    }
  }

  /**
   * @param {string} key
   * @returns {string | null}
   */
  readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * @param {string} key
   * @param {string} value
   */
  writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore
    }
  }

  /**
   * @param {'A1' | 'A2' | 'A3'} _slotId
   * @returns {Promise<AdResult>}
   */
  async showRewardedAd(_slotId) {
    return { completed: true, fallback: true };
  }

  /** @param {{ title: string; query?: string; imageUrl?: string }} opts */
  shareMessage(opts) {
    console.info('[Preview Share]', opts.title);
  }

  /**
   * @param {string} _eventId
   * @param {Record<string, string | number | boolean>} [_data]
   */
  reportEvent(_eventId, _data) {
    // no-op in preview
  }

  /** @param {{ key: string; value: string }[]} _kvList */
  submitLeaderboardScore(_kvList) {
    // no-op in browser preview (local/benchmark leaderboard reads SaveManager live)
  }

  /** @returns {CanvasLike | null} */
  getOpenDataCanvas() {
    return null;
  }

  /** @param {Record<string, unknown>} _msg */
  postOpenDataMessage(_msg) {
    // no-op in browser preview
  }

  /**
   * @param {string} relPath
   * @returns {Promise<CanvasImageSource | null>}
   */
  loadImage(relPath) {
    return new Promise(resolve => {
      const img = new Image();
      if (/^https?:\/\//i.test(relPath)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = /^https?:\/\//i.test(relPath) ? relPath : (this.baseUrl + relPath);
    });
  }

  /**
   * Load bundled subset TrueType font into browser Document.fonts.
   * @param {string} relPath
   * @returns {Promise<string | null>}
   */
  async loadFont(relPath) {
    try {
      if (typeof FontFace === 'undefined' || !document.fonts) return null;
      const family = 'GameRoundedUI';
      const face = new FontFace(family, `url("${this.baseUrl + relPath}")`);
      const loaded = await face.load();
      /** @type {any} */ (document.fonts).add(loaded);
      return family;
    } catch {
      return null;
    }
  }

  /** @returns {{ levelId: number | null; dailyDateKey: string | null }} */
  getLaunchParams() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const lv = sp.get('level');
      const n = lv ? Number(lv) : NaN;
      const rawDaily = (sp.get('daily') || '').trim();
      return {
        levelId: Number.isInteger(n) && n >= 1 ? n : null,
        dailyDateKey: /^\d{4}-\d{2}-\d{2}$/.test(rawDaily) ? rawDaily : null
      };
    } catch {
      return { levelId: null, dailyDateKey: null };
    }
  }

  /** @param {(params: { levelId: number | null; dailyDateKey?: string | null }) => void} _cb */
  onLaunchParams(_cb) {
    // Browser preview has no hot-start share entry.
  }

  /**
   * @param {CanvasLike} canvas
   * @returns {Promise<boolean>}
   */
  async saveCanvasToAlbum(canvas) {
    try {
      const c = /** @type {HTMLCanvasElement} */ (/** @type {unknown} */ (canvas));
      if (!c.toDataURL) return false;
      const a = document.createElement('a');
      a.download = '推出一幅画_20画全家福.png';
      a.href = c.toDataURL('image/png');
      a.click();
      return true;
    } catch {
      return false;
    }
  }

  /** @returns {Promise<boolean>} */
  async requestPrivacy() {
    return true;
  }

  /** @returns {boolean} */
  openPrivacyContract() {
    return false;
  }

  /** @returns {boolean} */
  openFeedback() {
    return false;
  }

  /** @returns {Promise<{ nickname: string; avatarUrl: string } | null>} */
  async requestUserProfile() {
    try {
      const val = window.prompt('请输入画师昵称（浏览器预览模拟微信授权）', '云端画师');
      if (val === null) return null;
      const nick = val.trim().slice(0, 20);
      return nick ? { nickname: nick, avatarUrl: '' } : null;
    } catch {
      return null;
    }
  }

  /**
   * @param {{ title: string; placeholder?: string; confirmText?: string }} opts
   * @returns {Promise<string | null>}
   */
  async promptTextInput(opts) {
    try {
      const val = window.prompt(`${opts.title}${opts.placeholder ? `\n${opts.placeholder}` : ''}`, '');
      if (val === null) return null;
      return val.trim();
    } catch {
      return null;
    }
  }

  /**
   * Browser preview serves subpackage files directly over local HTTP.
   * @param {string} _name
   * @returns {Promise<boolean>}
   */
  loadSubpackage(_name) {
    return Promise.resolve(true);
  }
}
