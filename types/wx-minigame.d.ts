declare namespace WechatMinigame {
  interface WindowInfo {
    windowWidth: number;
    windowHeight: number;
    screenWidth?: number;
    screenHeight?: number;
    pixelRatio: number;
    platform?: string;
    safeArea?: { top: number; bottom: number; left: number; right: number; width: number; height: number };
  }
  interface DeviceInfo {
    platform?: string;
    brand?: string;
    model?: string;
    system?: string;
  }
  interface WindowResizeRes {
    windowWidth?: number;
    windowHeight?: number;
    size?: { windowWidth?: number; windowHeight?: number };
  }
  interface MenuButtonRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  }
  interface Touch {
    identifier: number;
    clientX: number;
    clientY: number;
  }
  interface TouchEvent {
    changedTouches: Touch[];
    touches: Touch[];
  }
  interface Canvas {
    width: number;
    height: number;
    getContext(type: '2d'): CanvasRenderingContext2D | null;
    toTempFilePathSync?(opts: Record<string, unknown>): string;
  }
  interface FileSystemManager {
    readFileSync(filePath: string, encoding: 'utf8'): string;
  }
  interface RewardedVideoAd {
    load(): Promise<void>;
    show(): Promise<void>;
    onClose(cb: (res?: { isEnded?: boolean }) => void): void;
    offClose(cb: (res?: { isEnded?: boolean }) => void): void;
    onError(cb: (err: unknown) => void): void;
    offError(cb: (err: unknown) => void): void;
  }
  interface OpenDataContext {
    canvas: Canvas;
    postMessage(message: Record<string, unknown>): void;
  }
  interface KVData {
    key: string;
    value: string;
  }
  interface UserGameData {
    avatarUrl: string;
    nickname: string;
    openid?: string;
    KVDataList: KVData[];
  }
  interface InnerAudioContext {
    src: string;
    loop: boolean;
    volume: number;
    autoplay?: boolean;
    obeyMuteSwitch?: boolean;
    paused?: boolean;
    play(): void;
    pause(): void;
    stop(): void;
    destroy(): void;
    onError?(cb: (err: unknown) => void): void;
  }
  interface ShowResult {
    scene?: number;
    query?: Record<string, string>;
  }
  interface FeedbackButtonStyle {
    left: number;
    top: number;
    width: number;
    height: number;
    lineHeight?: number;
    backgroundColor?: string;
    borderColor?: string;
    borderWidth?: number;
    borderRadius?: number;
    color?: string;
    textAlign?: string;
    fontSize?: number;
  }
  interface FeedbackButton {
    style: FeedbackButtonStyle;
    show(): void;
    hide(): void;
    destroy(): void;
  }
  interface UserInfoRaw {
    nickName?: string;
    avatarUrl?: string;
  }
  interface UserInfoButton {
    style: FeedbackButtonStyle;
    show(): void;
    hide(): void;
    destroy(): void;
    onTap(cb: (res?: { userInfo?: UserInfoRaw; errMsg?: string }) => void): void;
    offTap?(cb: (res?: { userInfo?: UserInfoRaw; errMsg?: string }) => void): void;
  }
  interface CloudNamespace {
    init(opts?: { env?: string; traceUser?: boolean }): void;
    callFunction(opts: {
      name: string;
      data?: Record<string, unknown>;
    }): Promise<{ result?: Record<string, unknown>; errMsg?: string }>;
  }
  interface CallbackOpts {
    success?: (res?: unknown) => void;
    fail?: (err?: { errMsg?: string }) => void;
    complete?: () => void;
  }
  interface Wx {
    cloud?: CloudNamespace;
    createCanvas(): Canvas;
    requirePrivacyAuthorize?(opts: CallbackOpts): void;
    openPrivacyContract?(opts?: CallbackOpts): void;
    createFeedbackButton?(opts: { type: 'text' | 'image'; text?: string; image?: string; style: FeedbackButtonStyle }): FeedbackButton;
    createUserInfoButton?(opts: { type: 'text' | 'image'; text?: string; image?: string; withCredentials?: boolean; lang?: string; style: FeedbackButtonStyle }): UserInfoButton;
    getSetting?(opts: { success?: (res: { authSetting?: Record<string, boolean> }) => void; fail?: () => void }): void;
    getUserInfo?(opts: { lang?: string; success?: (res: { userInfo?: UserInfoRaw }) => void; fail?: () => void }): void;
    openSetting?(opts?: CallbackOpts): void;
    showModal?(opts: {
      title?: string;
      content?: string;
      editable?: boolean;
      placeholderText?: string;
      confirmText?: string;
      cancelText?: string;
      showCancel?: boolean;
      success?: (res: { confirm: boolean; cancel: boolean; content?: string }) => void;
      fail?: () => void;
    }): void;
    showKeyboard?(opts: {
      defaultValue?: string;
      maxLength?: number;
      multiple?: boolean;
      confirmHold?: boolean;
      confirmType?: 'done' | 'next' | 'search' | 'go' | 'send';
    }): void;
    hideKeyboard?(): void;
    onKeyboardConfirm?(cb: (res: { value: string }) => void): void;
    offKeyboardConfirm?(cb: (res: { value: string }) => void): void;
    onKeyboardComplete?(cb: (res: { value: string }) => void): void;
    offKeyboardComplete?(cb: (res: { value: string }) => void): void;
    createImage?(): HTMLImageElement;
    loadFont?(path: string): string;
    getWindowInfo?(): WindowInfo;
    getDeviceInfo?(): DeviceInfo;
    getSystemInfoSync(): WindowInfo;
    getMenuButtonBoundingClientRect?(): MenuButtonRect;
    onTouchStart(cb: (e: TouchEvent) => void): void;
    onTouchMove(cb: (e: TouchEvent) => void): void;
    onTouchEnd(cb: (e: TouchEvent) => void): void;
    onTouchCancel(cb: (e: TouchEvent) => void): void;
    onWindowResize?(cb: (res?: WindowResizeRes) => void): void;
    onHide(cb: () => void): void;
    onShow(cb: (res?: ShowResult) => void): void;
    onAudioInterruptionBegin?(cb: () => void): void;
    onAudioInterruptionEnd?(cb: () => void): void;
    createWebAudioContext?(): AudioContext;
    createInnerAudioContext?(opts?: { useWebAudioImplement?: boolean }): InnerAudioContext;
    setInnerAudioOption?(opts: { mixWithOther?: boolean; obeyMuteSwitch?: boolean }): void;
    vibrateShort?(opts: { type: 'light' | 'medium' | 'heavy' }): void;
    getFileSystemManager(): FileSystemManager;
    getStorageSync(key: string): string;
    setStorageSync(key: string, data: string): void;
    createRewardedVideoAd?(opts: { adUnitId: string }): RewardedVideoAd;
    shareAppMessage?(opts: { title: string; query?: string; imageUrl?: string }): void;
    showShareMenu?(opts: { withShareTicket?: boolean; menus?: string[] }): void;
    onShareAppMessage?(cb: () => { title: string; query?: string; imageUrl?: string }): void;
    onShareTimeline?(cb: () => { title: string; query?: string; imageUrl?: string }): void;
    getLaunchOptionsSync?(): { query?: Record<string, string> };
    saveImageToPhotosAlbum?(opts: { filePath: string; success?: () => void; fail?: (err?: { errMsg?: string }) => void }): void;
    reportEvent?(eventId: string, data?: Record<string, string | number | boolean>): void;
    setUserCloudStorage?(opts: { KVDataList: KVData[]; success?: () => void; fail?: (err: unknown) => void }): void;
    getOpenDataContext?(): OpenDataContext;
    getSharedCanvas?(): Canvas;
    onMessage?(cb: (data: Record<string, unknown>) => void): void;
    getFriendCloudStorage?(opts: {
      keyList: string[];
      success?: (res: { data: UserGameData[] }) => void;
      fail?: (err: unknown) => void;
    }): void;
    loadSubpackage?(opts: {
      name: string;
      success?: (res?: unknown) => void;
      fail?: (err?: unknown) => void;
    }): { onProgressUpdate?: (cb: (res: { progress: number }) => void) => void } | void;
  }
}

declare const wx: WechatMinigame.Wx;

