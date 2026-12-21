// @ts-check
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */

/** @param {GameEngine} engine */
export function victoryTier(engine) {
  if (!engine.usedHelpInRun) return 'perfect';
  return engine.bestChainInLevel >= engine.currentLevel().total * 0.6 ? 'great' : 'normal';
}

/** @param {GameEngine} engine */
export function victoryTag(engine) {
  const tier = victoryTier(engine);
  if (tier !== 'perfect') return tier === 'great' ? ' · 精彩连锁' : ' · 画作完成';
  return !engine.dailyDateKey && engine.perfectStreak >= 2
    ? ` · ★ 连续完美 ${engine.perfectStreak} 关`
    : ' · ★ 完美金框';
}

export const VICTORY_PANEL_HEIGHT = 122;

/** @param {import('./canvas-renderer.js').CanvasRenderer} r */
export function victoryPanelTop(r) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const boardBottom = r.board.frameY + r.board.frameH;
  const maxTop = Math.max(86, r.logicalH - safeBot - 22 - VICTORY_PANEL_HEIGHT);
  const gap = Math.max(8, Math.min(46, Math.round((maxTop - boardBottom) * 0.44)));
  return Math.min(maxTop, boardBottom + gap);
}
