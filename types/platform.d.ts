export interface ViewportMetrics {
  width: number;
  height: number;
  dpr: number;
  safeTop: number;
  safeBottom: number;
  capsuleRect: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null;
}

export interface PointerPayload {
  x: number;
  y: number;
  id: number;
}

export interface AdResult {
  completed: boolean;
  fallback?: boolean;
  error?: string;
}

export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}

export interface CloudKVItem {
  key: string;
  value: string;
}

export interface BgmPlayer {
  play(): void;
  pause(): void;
  setVolume(vol: number): void;
  destroy(): void;
}

export interface IPlatformAdapter {
  readonly name: 'wx' | 'web' | 'xhs' | 'tt' | 'desktop';
  createMainCanvas(): CanvasLike;
  createOffscreenCanvas(w: number, h: number): CanvasLike;
  getViewportMetrics(): ViewportMetrics;
  requestAnimationFrame(cb: (ts: number) => void): number;
  loadJson<T = unknown>(relPath: string): Promise<T>;
  onPointerDown(cb: (p: PointerPayload) => void): void;
  onPointerMove(cb: (p: PointerPayload) => void): void;
  onPointerUp(cb: (p: PointerPayload) => void): void;
  onWheel?(cb: (deltaY: number) => void): void;
  onResize(cb: (m: ViewportMetrics) => void): void;
  onLifecycle(cb: (state: 'hide' | 'show') => void): void;
  createAudioContext(): AudioContext | null;
  createBgmPlayer?(src: string): BgmPlayer | null;
  vibrateShort(type?: 'light' | 'medium' | 'heavy'): void;
  readStorage(key: string): string | null;
  writeStorage(key: string, value: string): void;
  showRewardedAd(slotId: 'A1' | 'A2' | 'A3'): Promise<AdResult>;
  shareMessage(opts: { title: string; query?: string; imageUrl?: string }): void;
  reportEvent(eventId: string, data?: Record<string, string | number | boolean>): void;
  submitLeaderboardScore?(kvList: CloudKVItem[]): void;
  getOpenDataCanvas?(): CanvasLike | null;
  postOpenDataMessage?(msg: Record<string, unknown>): void;
  loadImage?(relPath: string): Promise<CanvasImageSource | null>;
  /** Load a bundled TrueType/OpenType subset font and return the registered Canvas font-family name. */
  loadFont?(relPath: string): Promise<string | null>;
  getLaunchLevelId?(): number | null;
  saveCanvasToAlbum?(canvas: CanvasLike): Promise<boolean>;
  /** Ensure the user agreed to the privacy guide before calling privacy-sensitive APIs. Resolves false on refusal. */
  requestPrivacy?(): Promise<boolean>;
  /** Open the official privacy guide page (WeChat `openPrivacyContract`). Returns false if unsupported. */
  openPrivacyContract?(): boolean;
  /**
   * Position (CSS px, viewport coords) the native feedback button over a drawn row, or hide it with `null`.
   * Called every frame; implementations must be cheap when unchanged.
   */
  syncFeedbackButton?(rect: { left: number; top: number; width: number; height: number } | null): void;
  /** Fallback when the drawn feedback row is tapped. Returns true if the platform handled it natively. */
  openFeedback?(): boolean;
  /** Hot-start share-card query: fires when the game returns to foreground with a new `level` query. */
  onLaunchQuery?(cb: (levelId: number) => void): void;
}

