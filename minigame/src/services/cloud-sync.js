// @ts-check
import { CLOUD_ENV_ID, CLOUD_FUNCTION_NAME } from '../core/constants.js';
import { getBeijingDateKey } from '../core/save.js';

/** @typedef {import('../../../types/domain.d.ts').CloudUserRecord} CloudUserRecord */
/** @typedef {import('../../../types/domain.d.ts').LeaderboardEntry} LeaderboardEntry */
/** @typedef {import('../../../types/domain.d.ts').UserProfile} UserProfile */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */
/** @typedef {import('../core/save.js').SaveManager} SaveManager */
/** @typedef {{ entries: LeaderboardEntry[]; myEntry: LeaderboardEntry | null; fetchedAt: number }} CachedCloudLeaderboard */

const AVATAR_RETRY_COOLDOWN_MS = 60000;

/**
 * WeChat CloudBase (`wx.cloud`) synchronization service: silent openId login, monotonic
 * cross-device save sync, server-authoritative Beijing-time check-in, global leaderboards,
 * avatar caching with retry cooldown, and server-only redeem code verification.
 */
export class CloudSyncService {
  /**
   * @param {IPlatformAdapter} platform
   * @param {GameEngine} engine
   * @param {SaveManager} save
   */
  constructor(platform, engine, save) {
    this.platform = platform;
    this.engine = engine;
    this.save = save;

    this.cloudAvailable = false;
    this.ready = false;
    this.syncing = false;
    this.hasPendingSync = false;
    this.openId = save.data.cloudOpenId || '';
    this.serverDateKey = '';

    /** @type {ReturnType<typeof setTimeout> | null} */
    this.syncTimer = null;
    this.lastRefreshMs = 0;

    /** @type {{ progress: CachedCloudLeaderboard | null; chain: CachedCloudLeaderboard | null }} */
    this.leaderboards = { progress: null, chain: null };
    /** @type {{ progress: boolean; chain: boolean }} */
    this.leaderboardLoading = { progress: false, chain: false };
    /** @type {{ progress: boolean; chain: boolean }} */
    this.leaderboardFailed = { progress: false, chain: false };
    /** @type {{ progress: Promise<CachedCloudLeaderboard | null> | null; chain: Promise<CachedCloudLeaderboard | null> | null }} */
    this.leaderboardInFlight = { progress: null, chain: null };

    /** @type {Map<string, CanvasImageSource>} */
    this.avatarCache = new Map();
    /** @type {Set<string>} */
    this.avatarLoading = new Set();
    /** @type {Map<string, number>} */
    this.avatarFailedAt = new Map();
  }

  /** @returns {string} */
  getStatusLabel() {
    if (this.ready) return '微信云端已同步';
    if (this.syncing) return '云端同步中...';
    if (this.cloudAvailable) return '云端未部署 · 本地存档';
    return '本地存档模式';
  }

  /** Authoritative calendar date key (Beijing UTC+8 from CloudBase or offline fallback). @returns {string} */
  getTodayDateKey() {
    return this.serverDateKey || getBeijingDateKey();
  }

  _clearSyncTimer() {
    if (this.syncTimer !== null) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
  }

  _markLeaderboardsStale() {
    if (this.leaderboards.progress) this.leaderboards.progress.fetchedAt = 0;
    if (this.leaderboards.chain) this.leaderboards.chain.fetchedAt = 0;
  }

  /**
   * @param {Record<string, unknown>} res
   * @param {boolean} silent
   */
  _applyResponse(res, silent) {
    if (typeof res.openId === 'string' && res.openId) this.openId = res.openId;
    if (typeof res.serverDateKey === 'string' && res.serverDateKey) this.serverDateKey = res.serverDateKey;
    if (res.user && typeof res.user === 'object') {
      this.engine.applyCloudUser(/** @type {CloudUserRecord} */ (res.user), this.openId, { silent });
    }
  }

  /** Initialize `wx.cloud` and sign in via `gameApi(login)` (cross-device save merge). @returns {Promise<boolean>} */
  async initAndLogin() {
    const ok = this.platform.initCloud ? this.platform.initCloud(CLOUD_ENV_ID) : false;
    this.cloudAvailable = Boolean(ok && this.platform.callCloudFunction);
    if (this.save.data.profile.avatarUrl) this.getAvatarImage(this.save.data.profile.avatarUrl);
    if (!this.cloudAvailable || !this.platform.callCloudFunction) return false;

    this._clearSyncTimer();
    this.syncing = true;
    try {
      const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, {
        action: 'login',
        localSave: this.save.toCloudSavePayload()
      });
      if (res && res.ok) {
        this.ready = true;
        this.hasPendingSync = this.syncTimer !== null;
        this.leaderboardFailed.progress = false;
        this.leaderboardFailed.chain = false;
        this._applyResponse(res, false);
        if (this.save.data.profile.avatarUrl) this.getAvatarImage(this.save.data.profile.avatarUrl);
        return true;
      }
      this.leaderboardFailed.progress = true;
      this.leaderboardFailed.chain = true;
      return false;
    } catch {
      this.leaderboardFailed.progress = true;
      this.leaderboardFailed.chain = true;
      return false;
    } finally {
      this.syncing = false;
    }
  }

  /**
   * Debounced background sync of local save state to CloudBase.
   * @param {number} [delayMs=400]
   */
  scheduleSyncSave(delayMs = 400) {
    this.hasPendingSync = true;
    if (!this.cloudAvailable || !this.platform.callCloudFunction) return;
    this._clearSyncTimer();
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      void this.syncSaveNow();
    }, delayMs);
  }

  /** Push current save state to CloudBase and merge back any remote progress. @returns {Promise<boolean>} */
  async syncSaveNow() {
    this._clearSyncTimer();
    if (!this.cloudAvailable || !this.platform.callCloudFunction) {
      this.hasPendingSync = true;
      return false;
    }
    try {
      const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, {
        action: 'syncSave',
        save: this.save.toCloudSavePayload()
      });
      if (res && res.ok) {
        this.ready = true;
        this.hasPendingSync = this.syncTimer !== null;
        this._applyResponse(res, true);
        this._markLeaderboardsStale();
        return true;
      }
      this.hasPendingSync = true;
      return false;
    } catch {
      this.hasPendingSync = true;
      return false;
    }
  }

  /** Flush queued or previously failed local save updates to CloudBase. @returns {Promise<boolean>} */
  async flushPendingSync() {
    if (!this.hasPendingSync && this.syncTimer === null) return true;
    if (!this.cloudAvailable || !this.platform.callCloudFunction) return false;
    if (!this.ready) return this.syncing ? false : this.initAndLogin();
    return this.syncSaveNow();
  }

  /**
   * Pull latest cloud user state, retrying login or flushing pending local clears first.
   * @param {boolean} [force=false]
   * @returns {Promise<boolean>}
   */
  async refreshProfile(force = false) {
    if (!this.cloudAvailable || !this.platform.callCloudFunction) return false;
    const now = Date.now();
    if (!force && !this.hasPendingSync && now - this.lastRefreshMs < 4000) return false;
    this.lastRefreshMs = now;
    if (!this.ready) return this.syncing ? false : this.initAndLogin();
    if (this.hasPendingSync) return this.flushPendingSync();
    try {
      const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, { action: 'refreshProfile' });
      if (res && res.ok) {
        this.ready = true;
        this._applyResponse(res, false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Claim the free-gift skin (星海小鲸鱼) immediately and persist to CloudBase.
   * @param {string} skinId
   * @returns {Promise<boolean>}
   */
  async claimFreeSkin(skinId) {
    const ok = this.engine.claimFreeSkin(skinId);
    if (!ok) return false;
    if (this.cloudAvailable && this.platform.callCloudFunction) {
      try {
        const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, { action: 'claimFreeSkin', skinId });
        if (res && res.ok && res.user && typeof res.user === 'object') {
          this.ready = true;
          this._applyResponse(res, true);
        }
      } catch {
        // local unlock already persisted
      }
    }
    return true;
  }

  /**
   * Perform server-authoritative Beijing-time daily check-in toward the 3-day skin (粉樱猫猫屋).
   * Offline check-in is disabled to prevent clock tampering.
   * @returns {Promise<{ ok: boolean; unlocked: boolean; reason?: string; count: number; target: number }>}
   */
  async checkIn() {
    const fallbackTarget = 3;
    if (this.cloudAvailable && this.platform.callCloudFunction) {
      try {
        const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, { action: 'checkIn' });
        if (res && typeof res === 'object') {
          this.ready = true;
          const count = Number(res.count) || this.save.getCheckInCount();
          const target = Number(res.target) || fallbackTarget;
          const unlocked = Boolean(res.unlocked);
          this._applyResponse(res, true);

          if (res.ok) {
            if (unlocked) {
              this.engine.equipSkin('sakura_cat');
              this.engine.emit({ type: 'TOAST', message: `签到满 ${target} 天！已解锁并换上「粉樱猫猫屋」` });
            } else {
              this.engine.emit({ type: 'TOAST', message: `今日签到成功（${count}/${target}天），再签 ${target - count} 天解锁` });
            }
            return { ok: true, unlocked, count, target };
          }
          if (res.reason === 'ALREADY_CHECKED_TODAY') {
            this.engine.emit({ type: 'TOAST', message: `今日已签到（${count}/${target}天），明天再来吧` });
            return { ok: false, unlocked, reason: 'ALREADY_CHECKED_TODAY', count, target };
          }
          if (res.reason === 'ALREADY_UNLOCKED') {
            return { ok: false, unlocked: true, reason: 'ALREADY_UNLOCKED', count, target };
          }
        }
      } catch {
        // fall through to offline rejection message
      }
    }
    this.engine.emit({ type: 'TOAST', message: '签到需要联网，请稍后重试' });
    return { ok: false, unlocked: this.save.isSkinUnlocked('sakura_cat'), reason: 'OFFLINE', count: this.save.getCheckInCount(), target: fallbackTarget };
  }

  /**
   * Verify and redeem a code strictly via CloudBase (`redeem_codes` collection, no offline fallback).
   * @param {string} rawCode
   * @returns {Promise<{ ok: boolean; message: string }>}
   */
  async redeemCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      this.engine.emit({ type: 'TOAST', message: '请输入兑换码' });
      return { ok: false, message: '请输入兑换码' };
    }

    if (this.cloudAvailable && this.platform.callCloudFunction) {
      try {
        const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, { action: 'redeemCode', code });
        if (res && typeof res === 'object') {
          this.ready = true;
          if (typeof res.serverDateKey === 'string' && res.serverDateKey) this.serverDateKey = res.serverDateKey;
          if (res.ok) {
            this._applyResponse(res, true);
            const desc = typeof res.rewardDesc === 'string' && res.rewardDesc ? res.rewardDesc : '已解锁全部皮肤';
            const msg = `兑换成功！${desc}，快去皮肤页换上吧`;
            this.engine.emit({ type: 'TOAST', message: msg });
            return { ok: true, message: msg };
          }
          const errMsg = typeof res.message === 'string' && res.message ? res.message : '兑换码无效，请检查后重试';
          this.engine.emit({ type: 'TOAST', message: errMsg });
          return { ok: false, message: errMsg };
        }
      } catch {
        // fall through to network error message
      }
    }

    const offlineMsg = '兑换需要联网，请稍后重试';
    this.engine.emit({ type: 'TOAST', message: offlineMsg });
    return { ok: false, message: offlineMsg };
  }

  /**
   * Persist WeChat nickname & avatar locally and push to CloudBase.
   * @param {Partial<UserProfile>} profile
   * @returns {Promise<UserProfile>}
   */
  async updateProfile(profile) {
    const updated = this.engine.updateProfile(profile);
    if (updated.avatarUrl) this.getAvatarImage(updated.avatarUrl);
    this.engine.emit({ type: 'TOAST', message: updated.nickname ? `欢迎画师「${updated.nickname}」` : '已更新微信头像信息' });

    if (this.cloudAvailable && this.platform.callCloudFunction) {
      try {
        const res = await this.platform.callCloudFunction(CLOUD_FUNCTION_NAME, {
          action: 'updateProfile',
          nickname: updated.nickname,
          avatarUrl: updated.avatarUrl
        });
        if (res && res.ok) {
          this.ready = true;
          this._markLeaderboardsStale();
        }
      } catch {
        // local profile already saved
      }
    }
    return updated;
  }

  /**
   * Whether the UI should show a calm cloud-loading state instead of falling back to local bots.
   * @param {'progress' | 'chain'} tab
   * @returns {boolean}
   */
  isLeaderboardLoading(tab) {
    const key = tab === 'chain' ? 'chain' : 'progress';
    if (this.leaderboards[key]) return false;
    if (this.leaderboardLoading[key] || this.syncing) return true;
    return this.cloudAvailable && !this.leaderboardFailed[key];
  }

  /**
   * Fetch real global CloudBase leaderboard (`progress` or `chain`) and preload top avatars.
   * @param {'progress' | 'chain'} tab
   * @param {boolean} [force=false]
   * @returns {Promise<CachedCloudLeaderboard | null>}
   */
  async fetchLeaderboard(tab, force = false) {
    const key = tab === 'chain' ? 'chain' : 'progress';
    const existing = this.leaderboards[key];
    if (!force && existing && Date.now() - existing.fetchedAt < 15000) return existing;
    if (!this.cloudAvailable || !this.platform.callCloudFunction) {
      this.leaderboardFailed[key] = true;
      return existing;
    }
    if (!force && this.leaderboardInFlight[key]) return this.leaderboardInFlight[key];

    this.leaderboardLoading[key] = true;
    this.leaderboardFailed[key] = false;

    const req = (async () => {
      try {
        const res = await this.platform.callCloudFunction?.(CLOUD_FUNCTION_NAME, {
          action: 'getLeaderboard',
          tab: key,
          limit: 50
        });
        if (res && res.ok && Array.isArray(res.entries)) {
          this.ready = true;
          /** @type {CachedCloudLeaderboard} */
          const cached = {
            entries: /** @type {LeaderboardEntry[]} */ (res.entries),
            myEntry: /** @type {LeaderboardEntry | null} */ (res.myEntry || null),
            fetchedAt: Date.now()
          };
          this.leaderboards[key] = cached;
          for (let i = 0; i < Math.min(15, cached.entries.length); i++) {
            const url = cached.entries[i].avatarUrl;
            if (url) this.getAvatarImage(url);
          }
          return cached;
        }
        this.leaderboardFailed[key] = !this.leaderboards[key];
        return this.leaderboards[key];
      } catch {
        this.leaderboardFailed[key] = !this.leaderboards[key];
        return this.leaderboards[key];
      }
    })();

    this.leaderboardInFlight[key] = req;
    return req.finally(() => {
      this.leaderboardLoading[key] = false;
      if (this.leaderboardInFlight[key] === req) this.leaderboardInFlight[key] = null;
    });
  }

  /**
   * Synchronously read the last fetched cloud leaderboard for rendering.
   * @param {'progress' | 'chain'} tab
   * @returns {CachedCloudLeaderboard | null}
   */
  getLeaderboardData(tab) {
    return this.leaderboards[tab === 'chain' ? 'chain' : 'progress'];
  }

  /**
   * Synchronously get a cached remote avatar image, triggering async load on first access.
   * Failed loads enter a 60 s cooldown instead of permanently poisoning the cache.
   * @param {string | undefined} url
   * @returns {CanvasImageSource | null}
   */
  getAvatarImage(url) {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    const cached = this.avatarCache.get(url);
    if (cached) return cached;
    if (this.avatarLoading.has(url) || !this.platform.loadImage) return null;
    const failedAt = this.avatarFailedAt.get(url);
    if (failedAt !== undefined && Date.now() - failedAt < AVATAR_RETRY_COOLDOWN_MS) return null;

    this.avatarFailedAt.delete(url);
    this.avatarLoading.add(url);
    this.platform.loadImage(url)
      .then(img => {
        this.avatarLoading.delete(url);
        if (img) {
          this.avatarCache.set(url, img);
          this.avatarFailedAt.delete(url);
        } else {
          this.avatarFailedAt.set(url, Date.now());
        }
      })
      .catch(() => {
        this.avatarLoading.delete(url);
        this.avatarFailedAt.set(url, Date.now());
      });
    return null;
  }
}
