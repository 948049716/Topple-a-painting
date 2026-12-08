// @ts-check
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').ViewportMetrics} ViewportMetrics */
/** @typedef {import('../../../types/platform.d.ts').PointerPayload} PointerPayload */
/** @typedef {import('../../../types/platform.d.ts').AdResult} AdResult */
/** @typedef {import('../../../types/platform.d.ts').CanvasLike} CanvasLike */

/** Optional WeChat ad unit IDs configured after opening Traffic Master (1000 UV). */
const AD_UNIT_IDS = {
  A1: '',
  A2: '',
  A3: ''
};

/**
 * Compute optimal canvas backing DPR for crisp rendering across PC WeChat, Mac, iOS Retina, and Android.
 * - On desktop (`windows` / `mac` / `devtools`), PC WeChat frequently reports `pixelRatio = 1` (or 1.25/1.5)
 *   even on HiDPI / scaled desktop windows, causing soft upscaled graphics. Supersampling `< 2` by 2x
 *   (1.0->2.0, 1.25->2.5, 1.5->3.0) aligns at an exact integer 2x ratio and eliminates desktop blur.
 * - On mobile (`ios` / `android`), preserves native pixelRatio up to 3x for razor-sharp Retina visuals.
 * @param {number} rawPixelRatio
 * @param {string} [platform='']
 * @param {number} [initialCanvasRatio=0]
 * @returns {number}
 */
export function resolveOptimalDpr(rawPixelRatio, platform = '', initialCanvasRatio = 0) {
  const ratio = Math.max(1, Number(rawPixelRatio) || 1, Number(initialCanvasRatio) || 0);
  const plat = String(platform || '').toLowerCase();
  const isDesktop = plat === 'windows' || plat === 'mac' || plat === 'devtools';
  if (isDesktop) {
    const target = ratio < 2 ? ratio * 2 : ratio;
    return Math.min(3, Math.max(2, Math.round(target * 100) / 100));
  }
  return Math.min(3, Math.max(1, Math.round(ratio * 100) / 100));
}

/**
 * Parse WeChat launch/show query parameters (`level`, `daily`).
 * @param {Record<string, string> | undefined} q
 * @returns {{ levelId: number | null; dailyDateKey: string | null }}
 */
function parseLaunchQuery(q) {
  const n = q && q.level ? Number(q.level) : NaN;
  const levelId = Number.isInteger(n) && n >= 1 ? n : null;
  const rawDaily = q && typeof q.daily === 'string' ? q.daily.trim() : '';
  const dailyDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDaily) ? rawDaily : null;
  return { levelId, dailyDateKey };
}

/**
 * Shared transparent native overlay button style for FeedbackButton & UserInfoButton.
 * @param {number} left
 * @param {number} top
 * @param {number} width
 * @param {number} height
 * @returns {WechatMinigame.FeedbackButtonStyle}
 */
function transparentBtnStyle(left, top, width, height) {
  return {
    left, top, width, height, lineHeight: height,
    backgroundColor: 'rgba(0,0,0,0)', borderColor: 'rgba(0,0,0,0)',
    borderWidth: 0, borderRadius: 0, color: 'rgba(0,0,0,0)',
    textAlign: 'center', fontSize: 12
  };
}

/**
 * WeChat Mini-Game native IPlatformAdapter implementation (zero DOM/window references).
 * @implements {IPlatformAdapter}
 */
export class WxMiniGameAdapter {
  constructor() {
    /** @type {'wx'} */
    this.name = 'wx';
    /** @type {WechatMinigame.FeedbackButton | null} */
    this.feedbackBtn = null;
    this.feedbackKey = '';
    this.feedbackVisible = false;
    /** @type {WechatMinigame.UserInfoButton | null} */
    this.userInfoBtn = null;
    this.userInfoKey = '';
    this.userInfoVisible = false;
    /** @type {((p: { nickname: string; avatarUrl: string }) => void) | null} */
    this.userInfoCb = null;
    /** @type {WechatMinigame.InnerAudioContext | null} */
    this.clipAudio = null;
    this.cloudInited = false;
    /** @type {Map<string, Promise<boolean>>} */
    this.subpackagePromises = new Map();
    // CRITICAL (WeChat Mini-Game iOS/Android):
    // The VERY FIRST wx.createCanvas() call MUST happen synchronously at boot and be cached
    // as the sole on-screen canvas. Every subsequent wx.createCanvas() call returns an offscreen canvas.
    this.mainCanvas = wx.createCanvas();
    this.initialCanvasW = Number(this.mainCanvas.width) || 0;
    this.initialCanvasConsumed = false;
    try {
      const ctx = this.mainCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#262b4f';
        ctx.fillRect(0, 0, this.mainCanvas.width || 375, this.mainCanvas.height || 667);
      }
    } catch { /* ignore pre-paint failures */ }

    try {
      if (wx.showShareMenu) {
        wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
      }
    } catch { /* ignore unsupported share menu */ }
    try {
      if (wx.onShareAppMessage) {
        wx.onShareAppMessage(() => ({
          title: '《推出一幅画》单指一推连倒百块骨牌，你能几推点亮像素画？',
          imageUrl: 'assets/share_cover.jpg'
        }));
      }
      if (wx.onShareTimeline) {
        wx.onShareTimeline(() => ({
          title: '《推出一幅画》超解压多米诺连锁像素画',
          imageUrl: 'assets/share_cover.jpg'
        }));
      }
    } catch { /* ignore share registration errors */ }
  }

  /** @returns {CanvasLike} */
  createMainCanvas() {
    return this.mainCanvas;
  }

  /**
   * WeChat Mini-Game offscreen canvas: subsequent calls to wx.createCanvas() return 2D offscreen canvases.
   * (wx.createOffscreenCanvas is a Mini-Program API and does NOT exist in Mini-Game runtime!)
   * @param {number} w
   * @param {number} h
   * @returns {CanvasLike}
   */
  createOffscreenCanvas(w, h) {
    const c = wx.createCanvas();
    c.width = Math.max(1, Math.floor(w));
    c.height = Math.max(1, Math.floor(h));
    return c;
  }

  /**
   * @param {WechatMinigame.WindowResizeRes} [overrideSize]
   * @returns {ViewportMetrics}
   */
  getViewportMetrics(overrideSize) {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    let platform = '';
    try {
      if (wx.getDeviceInfo) {
        const dev = wx.getDeviceInfo();
        if (dev && typeof dev.platform === 'string') platform = dev.platform;
      } else if (typeof info.platform === 'string') {
        platform = info.platform;
      } else if (wx.getSystemInfoSync) {
        const sys = wx.getSystemInfoSync();
        if (sys && typeof sys.platform === 'string') platform = sys.platform;
      }
    } catch {
      platform = '';
    }
    /** @type {WechatMinigame.MenuButtonRect | null} */
    let capsule = null;
    try {
      if (wx.getMenuButtonBoundingClientRect) {
        const rect = wx.getMenuButtonBoundingClientRect();
        if (rect && rect.width > 0 && rect.left > 0) {
          capsule = rect;
        }
      }
    } catch {
      capsule = null;
    }
    const ovW = Number(overrideSize?.size?.windowWidth ?? overrideSize?.windowWidth) || 0;
    const ovH = Number(overrideSize?.size?.windowHeight ?? overrideSize?.windowHeight) || 0;
    const width = ovW > 0 ? ovW : (info.windowWidth || info.screenWidth || 375);
    const height = ovH > 0 ? ovH : (info.windowHeight || info.screenHeight || 667);
    const safeTop = capsule ? capsule.top : (info.safeArea ? info.safeArea.top : 20);
    const safeBottom = info.safeArea ? Math.max(0, height - info.safeArea.bottom) : 0;

    let initialRatio = 0;
    if (!this.initialCanvasConsumed && this.initialCanvasW > width && width > 0) {
      initialRatio = Math.min(3, this.initialCanvasW / width);
    }
    this.initialCanvasConsumed = true;

    return {
      width,
      height,
      dpr: resolveOptimalDpr(info.pixelRatio || 1, platform, initialRatio),
      safeTop,
      safeBottom,
      capsuleRect: capsule
    };
  }

  /**
   * @param {(ts: number) => void} cb
   * @returns {number}
   */
  requestAnimationFrame(cb) {
    return requestAnimationFrame(cb);
  }

  /**
   * @template T
   * @param {string} relPath
   * @returns {Promise<T>}
   */
  async loadJson(relPath) {
    const fs = wx.getFileSystemManager();
    const candidates = relPath.startsWith('./') || relPath.startsWith('/')
      ? [relPath]
      : [relPath, `./${relPath}`, `/${relPath}`];
    /** @type {unknown} */
    let lastErr = null;
    for (const p of candidates) {
      try {
        const txt = fs.readFileSync(p, 'utf8');
        if (typeof txt === 'string' && txt.length > 0) {
          return JSON.parse(txt);
        }
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error(`Failed to load JSON: ${relPath}`);
  }

  /**
   * Paint a visible diagnostic message on the main canvas if bootstrap ever encounters a fatal error.
   * @param {unknown} err
   */
  showFatalError(err) {
    try {
      const ctx = this.mainCanvas.getContext('2d');
      if (!ctx) return;
      const w = this.mainCanvas.width || 375;
      const h = this.mainCanvas.height || 667;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#262b4f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff5e2';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('《推出一幅画》启动异常', w / 2, h * 0.42);
      ctx.fillStyle = '#ffd08a';
      ctx.font = '13px sans-serif';
      const msg = err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err);
      ctx.fillText(msg.slice(0, 48), w / 2, h * 0.48);
    } catch {
      // ignore fallback draw errors
    }
  }

  /** @param {(p: PointerPayload) => void} cb */
  onPointerDown(cb) {
    wx.onTouchStart(e => {
      for (const t of e.changedTouches || []) cb({ x: t.clientX, y: t.clientY, id: t.identifier });
    });
  }

  /** @param {(p: PointerPayload) => void} cb */
  onPointerMove(cb) {
    wx.onTouchMove(e => {
      for (const t of e.changedTouches || []) cb({ x: t.clientX, y: t.clientY, id: t.identifier });
    });
  }

  /** @param {(p: PointerPayload) => void} cb */
  onPointerUp(cb) {
    /** @param {WechatMinigame.TouchEvent} e */
    const end = e => {
      for (const t of e.changedTouches || []) cb({ x: t.clientX, y: t.clientY, id: t.identifier });
    };
    wx.onTouchEnd(end);
    wx.onTouchCancel(end);
  }

  /** @param {(m: ViewportMetrics) => void} cb */
  onResize(cb) {
    if (wx.onWindowResize) {
      wx.onWindowResize(res => cb(this.getViewportMetrics(res)));
    }
  }

  /** @param {(state: 'hide' | 'show') => void} cb */
  onLifecycle(cb) {
    wx.onHide(() => cb('hide'));
    wx.onShow(() => cb('show'));
    if (wx.onAudioInterruptionBegin) wx.onAudioInterruptionBegin(() => cb('hide'));
    if (wx.onAudioInterruptionEnd) wx.onAudioInterruptionEnd(() => cb('show'));
  }

  /** @returns {AudioContext | null} */
  createAudioContext() {
    return wx.createWebAudioContext ? wx.createWebAudioContext() : null;
  }

  /**
   * Native WeChat Mini-Game looping BGM player backed by hardware InnerAudioContext.
   * Keeps audio behavior consistent with WebAudio SFX on iOS (obeyMuteSwitch: false, mixWithOther: true).
   * @param {string} relPath
   * @returns {import('../../../types/platform.d.ts').BgmPlayer | null}
   */
  createBgmPlayer(relPath) {
    if (!wx.createInnerAudioContext) return null;
    try {
      if (wx.setInnerAudioOption) {
        wx.setInnerAudioOption({ mixWithOther: true, obeyMuteSwitch: false });
      }
      const audio = wx.createInnerAudioContext({ useWebAudioImplement: false });
      audio.loop = true;
      audio.volume = 0.24;
      audio.obeyMuteSwitch = false;
      audio.src = relPath;
      if (audio.onError) audio.onError(() => {});
      let playing = false;
      return {
        play() {
          try { if (!playing || audio.paused) { playing = true; audio.play(); } } catch { /* ignore */ }
        },
        pause() {
          try { playing = false; audio.pause(); } catch { /* ignore */ }
        },
        setVolume(vol) {
          try { audio.volume = Math.max(0, Math.min(1, vol)); } catch { /* ignore */ }
        },
        destroy() {
          try { playing = false; audio.stop(); audio.destroy(); } catch { /* ignore */ }
        }
      };
    } catch {
      return null;
    }
  }

  /**
   * Play a one-shot non-looping audio clip reusing a single lazily-created InnerAudioContext.
   * @param {string} relPath
   * @param {number} [volume=0.36]
   */
  playAudioClip(relPath, volume = 0.36) {
    if (!relPath || !wx.createInnerAudioContext) return;
    try {
      if (!this.clipAudio) {
        if (wx.setInnerAudioOption) {
          wx.setInnerAudioOption({ mixWithOther: true, obeyMuteSwitch: false });
        }
        const a = wx.createInnerAudioContext({ useWebAudioImplement: false });
        a.loop = false;
        a.obeyMuteSwitch = false;
        if (a.onError) a.onError(() => {});
        this.clipAudio = a;
      }
      try { this.clipAudio.stop(); } catch { /* ignore */ }
      this.clipAudio.volume = Math.max(0, Math.min(1, volume));
      this.clipAudio.src = relPath;
      this.clipAudio.play();
    } catch { /* ignore transient audio clip errors */ }
  }

  /** @param {'light' | 'medium' | 'heavy'} [type='light'] */
  vibrateShort(type = 'light') {
    if (wx.vibrateShort) {
      try {
        wx.vibrateShort({ type });
      } catch {
        // ignore unsupported devices
      }
    }
  }

  /**
   * @param {string} key
   * @returns {string | null}
   */
  readStorage(key) {
    try {
      const v = wx.getStorageSync(key);
      return typeof v === 'string' && v.length ? v : null;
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
      wx.setStorageSync(key, value);
    } catch {
      // ignore quota failures
    }
  }

  /**
   * @param {'A1' | 'A2' | 'A3'} slotId
   * @returns {Promise<AdResult>}
   */
  async showRewardedAd(slotId) {
    const adUnitId = AD_UNIT_IDS[slotId];
    if (!wx.createRewardedVideoAd || !adUnitId) {
      return { completed: true, fallback: true };
    }
    return new Promise(resolve => {
      if (!wx.createRewardedVideoAd) return resolve({ completed: false, error: 'unsupported' });
      const ad = wx.createRewardedVideoAd({ adUnitId });
      /** @param {{ isEnded?: boolean } | undefined} res */
      const onClose = res => {
        ad.offClose(onClose);
        ad.offError(onErr);
        resolve({ completed: Boolean(res && res.isEnded) });
      };
      /** @param {unknown} err */
      const onErr = err => {
        ad.offClose(onClose);
        ad.offError(onErr);
        resolve({ completed: false, error: String(err) });
      };
      ad.onClose(onClose);
      ad.onError(onErr);
      ad.show().catch(() => ad.load().then(() => ad.show()).catch(onErr));
    });
  }

  /** @param {{ title: string; query?: string; imageUrl?: string }} opts */
  shareMessage(opts) {
    if (wx.shareAppMessage) {
      wx.shareAppMessage({
        title: opts.title,
        query: opts.query,
        imageUrl: opts.imageUrl || 'assets/share_cover.jpg'
      });
    }
  }

  /**
   * @param {string} eventId
   * @param {Record<string, string | number | boolean>} [data]
   */
  reportEvent(eventId, data) {
    if (wx.reportEvent) {
      try {
        wx.reportEvent(eventId, data || {});
      } catch {
        // ignore analytics failures
      }
    }
  }

  /**
   * Upload player progress/chain metrics to WeChat cloud storage for friend leaderboards.
   * @param {{ key: string; value: string }[]} kvList
   */
  submitLeaderboardScore(kvList) {
    if (wx.setUserCloudStorage) {
      try {
        wx.setUserCloudStorage({ KVDataList: kvList });
      } catch {
        // ignore cloud storage failures
      }
    }
  }

  /** @returns {CanvasLike | null} */
  getOpenDataCanvas() {
    if (!wx.getOpenDataContext) return null;
    try {
      return wx.getOpenDataContext().canvas || null;
    } catch {
      return null;
    }
  }

  /** @param {Record<string, unknown>} msg */
  postOpenDataMessage(msg) {
    if (!wx.getOpenDataContext) return;
    try {
      wx.getOpenDataContext().postMessage(msg);
    } catch {
      // ignore sandbox message errors
    }
  }

  /**
   * Load local package image via WeChat native wx.createImage().
   * @param {string} relPath
   * @returns {Promise<CanvasImageSource | null>}
   */
  loadImage(relPath) {
    return new Promise(resolve => {
      if (!wx.createImage) return resolve(null);
      let settled = false;
      /** @param {CanvasImageSource | null} val */
      const done = val => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 3000);
      try {
        const img = wx.createImage();
        img.onload = () => done(img);
        img.onerror = () => done(null);
        img.src = relPath;
      } catch {
        done(null);
      }
    });
  }

  /**
   * Load local package subset font via native WeChat `wx.loadFont()`.
   * @param {string} relPath
   * @returns {Promise<string | null>}
   */
  async loadFont(relPath) {
    if (!wx.loadFont) return null;
    try {
      const family = wx.loadFont(relPath);
      return typeof family === 'string' && family.length ? family : null;
    } catch {
      return null;
    }
  }

  /**
   * Export canvas to WeChat photo album.
   * @param {CanvasLike} canvas
   * @returns {Promise<boolean>}
   */
  saveCanvasToAlbum(canvas) {
    return new Promise(resolve => {
      const c = /** @type {WechatMinigame.Canvas} */ (/** @type {unknown} */ (canvas));
      if (!c.toTempFilePathSync || !wx.saveImageToPhotosAlbum) return resolve(false);
      try {
        const filePath = c.toTempFilePathSync({ fileType: 'png', quality: 1 });
        wx.saveImageToPhotosAlbum({
          filePath,
          success: () => resolve(true),
          fail: err => {
            const msg = String((err && err.errMsg) || '');
            // Album permission previously denied → guide the user to the settings page (tap-triggered via modal confirm)
            if (/auth|authorize|deny|denied/i.test(msg) && !/cancel/i.test(msg) && wx.showModal && wx.openSetting) {
              wx.showModal({
                title: '需要相册权限',
                content: '保存海报需要“添加到相册”权限，是否前往设置开启？',
                confirmText: '去设置',
                success: res => {
                  if (res.confirm && wx.openSetting) wx.openSetting({});
                }
              });
            }
            resolve(false);
          }
        });
      } catch {
        resolve(false);
      }
    });
  }

  /**
   * Privacy guide gate (WeChat 隐私保护指引). When no custom handler is registered,
   * WeChat shows its official privacy popup. Older base libraries without the API resolve true.
   * @returns {Promise<boolean>}
   */
  requestPrivacy() {
    return new Promise(resolve => {
      if (!wx.requirePrivacyAuthorize) return resolve(true);
      try {
        wx.requirePrivacyAuthorize({
          success: () => resolve(true),
          fail: () => resolve(false)
        });
      } catch {
        resolve(true);
      }
    });
  }

  /** @returns {boolean} */
  openPrivacyContract() {
    if (!wx.openPrivacyContract) return false;
    try {
      wx.openPrivacyContract({});
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Keep a transparent native feedback button aligned to the drawn "意见反馈" button.
   * @param {{ left: number; top: number; width: number; height: number } | null} rect
   */
  syncFeedbackButton(rect) {
    if (!rect) {
      if (this.feedbackBtn && this.feedbackVisible) {
        try { this.feedbackBtn.hide(); } catch { /* ignore */ }
        this.feedbackVisible = false;
      }
      return;
    }
    if (!wx.createFeedbackButton) return;
    const left = Math.round(rect.left);
    const top = Math.round(rect.top);
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const key = `${left},${top},${width},${height}`;
    try {
      if (!this.feedbackBtn) {
        this.feedbackBtn = wx.createFeedbackButton({
          type: 'text',
          text: '',
          style: transparentBtnStyle(left, top, width, height)
        });
        this.feedbackKey = key;
        this.feedbackVisible = true;
        this.feedbackBtn.show();
        return;
      }
      if (this.feedbackKey !== key) {
        const st = this.feedbackBtn.style;
        st.left = left;
        st.top = top;
        st.width = width;
        st.height = height;
        st.lineHeight = height;
        this.feedbackKey = key;
      }
      if (!this.feedbackVisible) {
        this.feedbackBtn.show();
        this.feedbackVisible = true;
      }
    } catch { /* ignore native button failures */ }
  }

  /** @returns {boolean} */
  openFeedback() {
    // The transparent native button above the canvas opens the official feedback page itself.
    return Boolean(this.feedbackBtn);
  }

  /**
   * Initialize WeChat CloudBase (`wx.cloud.init`).
   * @param {string} [envId='']
   * @returns {boolean}
   */
  initCloud(envId = '') {
    if (this.cloudInited) return true;
    if (!wx.cloud || typeof wx.cloud.init !== 'function') return false;
    try {
      wx.cloud.init(envId ? { env: envId, traceUser: true } : { traceUser: true });
      this.cloudInited = true;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Invoke a deployed WeChat Cloud Function (`wx.cloud.callFunction`) with safe timeout & graceful null fallback.
   * @template [T=Record<string, unknown>]
   * @param {string} name
   * @param {Record<string, unknown>} data
   * @returns {Promise<T | null>}
   */
  async callCloudFunction(name, data) {
    if (!wx.cloud || typeof wx.cloud.callFunction !== 'function') return null;
    if (!this.cloudInited && !this.initCloud()) return null;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;
    try {
      const timeoutPromise = new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 9000);
      });
      const res = await Promise.race([
        wx.cloud.callFunction({ name, data }),
        timeoutPromise
      ]);
      if (timer !== null) clearTimeout(timer);
      if (res && typeof res === 'object' && 'result' in res && res.result && typeof res.result === 'object') {
        return /** @type {T} */ (/** @type {unknown} */ (res.result));
      }
      return null;
    } catch {
      if (timer !== null) clearTimeout(timer);
      return null;
    }
  }

  /**
   * Cold-start launch query parameters (`level`, `daily`).
   * @returns {{ levelId: number | null; dailyDateKey: string | null }}
   */
  getLaunchParams() {
    try {
      return parseLaunchQuery(wx.getLaunchOptionsSync ? wx.getLaunchOptionsSync().query : undefined);
    } catch {
      return { levelId: null, dailyDateKey: null };
    }
  }

  /**
   * Hot-start launch query listener (`level`, `daily`).
   * @param {(params: { levelId: number | null; dailyDateKey?: string | null }) => void} cb
   */
  onLaunchParams(cb) {
    let lastSig = '';
    try {
      const p = this.getLaunchParams();
      lastSig = `${p.levelId || ''}|${p.dailyDateKey || ''}`;
    } catch {
      lastSig = '';
    }
    wx.onShow(res => {
      const p = parseLaunchQuery(res && res.query ? res.query : undefined);
      const sig = `${p.levelId || ''}|${p.dailyDateKey || ''}`;
      if ((!p.levelId && !p.dailyDateKey) || sig === lastSig) return;
      lastSig = sig;
      cb(p);
    });
  }

  /**
   * Keep a transparent native WeChat UserInfoButton aligned over the drawn avatar-auth button.
   * @param {{ left: number; top: number; width: number; height: number } | null} rect
   * @param {(profile: { nickname: string; avatarUrl: string }) => void} onProfile
   */
  syncUserInfoButton(rect, onProfile) {
    this.userInfoCb = onProfile;
    if (!rect) {
      if (this.userInfoBtn && this.userInfoVisible) {
        try { this.userInfoBtn.hide(); } catch { /* ignore */ }
        this.userInfoVisible = false;
      }
      return;
    }
    if (!wx.createUserInfoButton) return;
    const left = Math.round(rect.left);
    const top = Math.round(rect.top);
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const key = `${left},${top},${width},${height}`;
    try {
      if (!this.userInfoBtn) {
        this.userInfoBtn = wx.createUserInfoButton({
          type: 'text',
          text: '',
          withCredentials: false,
          lang: 'zh_CN',
          style: transparentBtnStyle(left, top, width, height)
        });
        this.userInfoBtn.onTap(res => {
          const info = res && res.userInfo;
          if (info && this.userInfoCb) {
            const nickname = typeof info.nickName === 'string' ? info.nickName.trim() : '';
            const avatarUrl = typeof info.avatarUrl === 'string' ? info.avatarUrl.trim() : '';
            if (nickname || avatarUrl) {
              this.userInfoCb({ nickname, avatarUrl });
            }
          }
        });
        this.userInfoKey = key;
        this.userInfoVisible = true;
        this.userInfoBtn.show();
        return;
      }
      if (this.userInfoKey !== key) {
        const st = this.userInfoBtn.style;
        st.left = left;
        st.top = top;
        st.width = width;
        st.height = height;
        st.lineHeight = height;
        this.userInfoKey = key;
      }
      if (!this.userInfoVisible) {
        this.userInfoBtn.show();
        this.userInfoVisible = true;
      }
    } catch { /* ignore native button errors */ }
  }

  /**
   * Fallback profile read when `scope.userInfo` is already authorized on WeChat.
   * @returns {Promise<{ nickname: string; avatarUrl: string } | null>}
   */
  requestUserProfile() {
    return new Promise(resolve => {
      if (!wx.getSetting || !wx.getUserInfo) return resolve(null);
      try {
        wx.getSetting({
          success: res => {
            const granted = Boolean(res && res.authSetting && res.authSetting['scope.userInfo']);
            if (!granted || !wx.getUserInfo) return resolve(null);
            wx.getUserInfo({
              lang: 'zh_CN',
              success: u => {
                const info = u && u.userInfo;
                if (info && (info.nickName || info.avatarUrl)) {
                  resolve({
                    nickname: String(info.nickName || '').trim(),
                    avatarUrl: String(info.avatarUrl || '').trim()
                  });
                } else {
                  resolve(null);
                }
              },
              fail: () => resolve(null)
            });
          },
          fail: () => resolve(null)
        });
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * Native WeChat text input prompt for redeem codes.
   * Uses `wx.showModal({ editable: true })` and gracefully falls back to `wx.showKeyboard`.
   * @param {{ title: string; placeholder?: string; confirmText?: string }} opts
   * @returns {Promise<string | null>}
   */
  promptTextInput(opts) {
    /** @returns {Promise<string | null>} */
    const promptWithKeyboard = () => new Promise(resolve => {
      if (!wx.showKeyboard || !wx.onKeyboardConfirm) return resolve(null);
      let settled = false;
      /** @param {{ value: string }} res */
      const onConfirm = res => {
        if (settled) return;
        settled = true;
        cleanup();
        const v = res && typeof res.value === 'string' ? res.value.trim() : '';
        resolve(v || null);
      };
      const onComplete = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(null);
      };
      const cleanup = () => {
        try {
          if (wx.offKeyboardConfirm) wx.offKeyboardConfirm(onConfirm);
          if (wx.offKeyboardComplete) wx.offKeyboardComplete(onComplete);
          if (wx.hideKeyboard) wx.hideKeyboard();
        } catch {
          // ignore
        }
      };
      try {
        wx.onKeyboardConfirm(onConfirm);
        if (wx.onKeyboardComplete) wx.onKeyboardComplete(onComplete);
        wx.showKeyboard({
          defaultValue: '',
          maxLength: 32,
          multiple: false,
          confirmHold: false,
          confirmType: 'done'
        });
      } catch {
        cleanup();
        resolve(null);
      }
    });

    if (!wx.showModal) return promptWithKeyboard();

    return new Promise(resolve => {
      try {
        if (!wx.showModal) return resolve(null);
        wx.showModal({
          title: opts.title,
          content: '',
          editable: true,
          placeholderText: opts.placeholder || '请输入兑换码',
          confirmText: opts.confirmText || '立即兑换',
          cancelText: '取消',
          success: res => {
            if (!res || !res.confirm) return resolve(null);
            if (typeof res.content === 'string') {
              return resolve(res.content.trim());
            }
            // Older WeChat client ignored editable:true -> fall back to keyboard input
            promptWithKeyboard().then(resolve);
          },
          fail: () => {
            promptWithKeyboard().then(resolve);
          }
        });
      } catch {
        promptWithKeyboard().then(resolve);
      }
    });
  }

  /**
   * Lazily load a declared WeChat Mini-Game subpackage (e.g. `audio_bgm`).
   * Deduplicates concurrent calls, caches successes, and resolves `false` on failure without throwing.
   * @param {string} name
   * @returns {Promise<boolean>}
   */
  loadSubpackage(name) {
    const cached = this.subpackagePromises.get(name);
    if (cached) return cached;
    const loader = wx.loadSubpackage;
    if (!loader) {
      const fallback = Promise.resolve(true);
      this.subpackagePromises.set(name, fallback);
      return fallback;
    }
    const p = new Promise(resolve => {
      try {
        loader({
          name,
          success: () => resolve(true),
          fail: () => {
            this.subpackagePromises.delete(name);
            resolve(false);
          }
        });
      } catch {
        this.subpackagePromises.delete(name);
        resolve(false);
      }
    });
    this.subpackagePromises.set(name, p);
    return p;
  }
}
