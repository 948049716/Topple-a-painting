// @ts-check
/**
 * Single source of truth for all UI design tokens (colors, palettes, typography, radii,
 * spacing, motion timings) across `minigame/src/renderer/**`.
 *
 * Governance rule (enforced by `tools/verify-minigame.mjs` L4 gate):
 * - No literal `#hex` or `rgba(...)` color strings may be hardcoded in `minigame/src/renderer/**`
 *   outside this file (and dynamic palette-derived seams in `art-contour.js`).
 * - See `docs/specs/ui-design-system.md` for full design system guidelines.
 */

/**
 * Format an RGB triple `[r, g, b]` with dynamic alpha into a Canvas 2D `rgba(...)` string.
 * @param {readonly [number, number, number]} rgb
 * @param {number} alpha
 * @param {number} [digits=3]
 * @returns {string}
 */
export function rgba(rgb, alpha, digits = 3) {
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(digits)})`;
}

/** Semantic RGB tuples used whenever opacity is animated or scaled at runtime. */
export const UI_RGB = Object.freeze({
  modalScrim: /** @type {const} */ ([14, 16, 36]),
  mascotShadow: /** @type {const} */ ([32, 18, 28]),
  scrollTrack: /** @type {const} */ ([72, 48, 24]),
  scrollThumbGallery: /** @type {const} */ ([128, 76, 36]),
  scrollThumbModal: /** @type {const} */ ([130, 92, 56]),
  scrollThumbCollage: /** @type {const} */ ([60, 46, 28]),
  auditionGold: /** @type {const} */ ([255, 206, 74]),
  undoPulseGold: /** @type {const} */ ([255, 214, 72]),
  hintPulseGold: /** @type {const} */ ([255, 218, 68]),
  bridgeFlashGold: /** @type {const} */ ([255, 240, 148]),
  winFlashCream: /** @type {const} */ ([255, 250, 214]),
  progressSheen: /** @type {const} */ ([255, 252, 224]),
  progressBead: /** @type {const} */ ([255, 248, 200]),
  tileBevelShadow: /** @type {const} */ ([38, 16, 12]),
  tileTopHighlight: /** @type {const} */ ([255, 255, 255]),
  tileOutline: /** @type {const} */ ([58, 30, 14])
});

/** Master UI color tokens aligned to `design/ui-screens/00_style_reference.jpeg`. */
export const UI_COLORS = Object.freeze({
  backdrop: Object.freeze({
    physical: '#262b4f',
    skyTop: '#2a2f57',
    skyMid: '#3d4476',
    skyBot: '#2b3059',
    modalScrim: 'rgba(14, 16, 36, 0.64)'
  }),

  surface: Object.freeze({
    parchment: '#faf0dc',
    parchmentCard: '#f5e8d0',
    parchmentRow: '#f4e6ce',
    parchmentRowInfo: '#f3e4c9',
    parchmentRowMe: '#fff0cf',
    parchmentSkinActive: '#fff2d4',
    collageFelt: '#92ab78',
    boardDropShadow: 'rgba(14, 16, 38, 0.36)',
    woodGrain: 'rgba(58, 28, 12, 0.11)'
  }),

  ink: Object.freeze({
    primary: '#4a2b17',
    primaryDark: '#422613',
    primaryDeep: '#3d2210',
    primarySoft: '#422714',
    myBarTitle: '#472610',
    secondary: '#8b6340',
    body: '#855c39',
    bodyWarm: '#855a37',
    muted: '#a07953',
    caption: '#7c5636',
    captionAlt: '#7a5230',
    captionLight: '#9c6b3b',
    captionMid: '#8a623c',
    captionRule: '#8d623b',
    captionRuleSub: '#7c5533',
    complianceSub: '#6c492d',
    complianceBody: '#5e3f27',
    helpBtnInk: '#5e3b1e',
    inverse: '#ffffff',
    inverseShort: '#fff',
    inverseCream: '#fffaf0',
    inverseWarm: '#fff7e6',
    inverseGold: '#ffe1a6',
    inverseTitle: '#fff8eb',
    inverseSub: '#ffe0a8',
    inverseBanner: '#fff6e6',
    inverseHighlight: '#ffe8b6',
    inverseTipMuted: '#d4d8f8',
    inverseButtonDisabled: '#ded1c4',
    inverseFooter: '#cfd4f2',
    inverseSubLabel: '#e8e2ff',
    woodStroke: '#3a1e0e',
    woodStrokeAlt: '#3b1f0e',
    woodStrokeDark: '#3e1d13',
    orangeStroke: '#4a1f06',
    greenStroke: '#183d1e',
    nightStroke: '#202446',
    nightStrokeHud: '#2b2042',
    nightStrokeTip: '#22264a',
    nightStrokePill: '#23264a',
    nightStrokeSub: '#25294c',
    legendNormal: '#5c3e24',
    legendTurn: '#1b5a96',
    legendSplit: '#9a4604',
    legendHeavy: '#6b3b1e',
    legendBridge: '#24587e'
  }),

  status: Object.freeze({
    success: '#43a858',
    successToggle: '#5ab868',
    successBadge: '#4fb866',
    successText: '#3f8f4d',
    successStamp: '#52b362',
    successStampBorder: '#2c6e37',
    warning: '#d6932b',
    warningMuted: '#b86c14',
    warningHighlight: '#d45a0a',
    dangerRedDot: '#e63329',
    accentOrange: '#e87c1e',
    accentOrangeText: '#c75e0c',
    accentOrangeDeep: '#9c4308',
    accentGold: '#f3c368',
    accentGoldBorder: '#995314',
    toggleOff: '#a8927a'
  }),

  wood: Object.freeze({
    fallbackFill: '#8b512c',
    fallbackStroke: '#3a1e0e',
    awningRed: '#c44237',
    awningCream: '#f4dec0',
    awningStroke: '#472414',
    brassShadow: 'rgba(42, 18, 10, 0.36)',
    brassTop: '#f5d280',
    brassMid: '#d69e46',
    brassBot: '#9d6822',
    brassStroke: '#472112',
    brassSheen: 'rgba(255, 250, 226, 0.72)',
    brassPinSmall: '#e5b864',
    bambooStub: '#7bb84d',
    bambooStroke: '#2d4217',
    bambooNodeDark: '#477328',
    bambooNodeLight: '#c2ec94',
    padlockShackle: '#5c422c',
    padlockBody: '#c48f52'
  }),

  toast: Object.freeze({
    bg: 'rgba(54, 30, 16, 0.94)',
    border: '#f2b75c',
    text: '#fff9f0'
  }),

  progress: Object.freeze({
    track: '#e2cfb0',
    trackBorder: 'rgba(130, 88, 44, 0.22)',
    fillTop: '#f9be55',
    fillMid: '#f08e29',
    fillBot: '#e07219',
    fillPulseBot: '#ffcf5c',
    gloss: 'rgba(255, 255, 255, 0.36)',
    sheenTransparent: 'rgba(255, 250, 210, 0)',
    helpBtnIdleBg: '#e6d3b3',
    helpBtnActiveBorder: '#6e3208',
    splashTrackFallback: '#4f2a13',
    splashFillFallback: '#ff9633'
  }),

  tokenPush: Object.freeze({
    readyFill: '#fcead2',
    readyStroke: '#734627',
    spentFill: '#89a1bf',
    spentStroke: '#445875'
  }),

  combo: Object.freeze({
    fillTier0: '#fffaf0',
    fillTier1: '#fff5cc',
    fillTier2: '#ffefb0',
    fillTier3: '#fff7ba',
    strokeTier0: '#c45208',
    strokeTier1: '#b84408',
    strokeTier2: '#a83406',
    strokeTier3: '#8c1c0c'
  }),

  goldFrame: Object.freeze({
    shadow: 'rgba(28, 14, 6, 0.26)',
    stop0: '#fbe6a2',
    stop1: '#e2b552',
    stop2: '#c99430',
    stop3: '#9c6a1c',
    outerStroke: 'rgba(92, 56, 14, 0.9)',
    innerHighlight: 'rgba(255, 244, 200, 0.78)',
    lip: '#7a4e16',
    innerShadow: 'rgba(90, 60, 30, 0.12)',
    stud: '#fff3c4'
  }),

  winBackdrop: Object.freeze({
    warmWoodTop: '#acc491',
    warmWoodMid: '#9ab680',
    warmWoodBot: '#87a36e',
    borderStarlight: 'rgba(244, 214, 138, 0.45)',
    borderSakura: 'rgba(255, 236, 240, 0.48)',
    borderDefault: 'rgba(255, 246, 214, 0.48)',
    glossEdge: 'rgba(255, 252, 230, 0)',
    glossPeak: 'rgba(255, 252, 230, 0.36)'
  }),

  guide: Object.freeze({
    swipeTurnStroke: '#3fa9ff',
    swipeNormalStroke: '#ff6b22',
    swipeTurnBeamNear: 'rgba(92, 192, 255, 0.42)',
    swipeTurnBeamFar: 'rgba(92, 192, 255, 0.22)',
    swipeNormalBeamNear: 'rgba(255, 217, 66, 0.44)',
    swipeNormalBeamFar: 'rgba(255, 217, 66, 0.22)',
    swipeTurnArrow: 'rgba(116, 208, 255, 0.98)',
    swipeNormalArrow: 'rgba(255, 198, 42, 0.98)',
    swipeTurnOutline: '#143c6b',
    swipeNormalOutline: '#4a240a',
    handLine: '#ffe052',
    handFill: '#ffd645',
    handStroke: '#4a2610'
  }),

  pixel: Object.freeze({
    fallbackOrange: '#f59d45',
    contourDark: '#3b2216',
    contourShadow: 'rgba(34, 20, 10, 0.24)',
    fusedTopHighlight: 'rgba(255, 248, 171, 0.40)',
    fusedLeftLight: 'rgba(255, 255, 237, 0.20)',
    fusedRightShade: 'rgba(73, 14, 68, 0.15)',
    fusedBotShadow: 'rgba(57, 25, 55, 0.31)',
    fusedGlint: '#fff9e5',
    miniShadow: 'rgba(83, 44, 18, 0.15)'
  }),

  splash: Object.freeze({
    auraOuter: 'rgba(255, 214, 150, 0.06)',
    auraMid: 'rgba(255, 178, 178, 0.10)',
    auraInner: 'rgba(255, 224, 168, 0.15)',
    flyerShadow: 'rgba(14, 14, 34, 0.30)',
    flyerFallback: '#fdf6ea',
    flyerInk: '#5c381c',
    heroShadow: 'rgba(20, 14, 38, 0.36)',
    heroGoldFallback: '#f5cc58',
    heroFeltFallback: '#92a878',
    heroInk: '#5c2d08',
    titleRibbon: 'rgba(255, 224, 152, 0.14)',
    titleExtrude: '#3a1a0a',
    titleContour: '#5c2b0e',
    titleGrad0: '#fffef6',
    titleGrad1: '#ffefc0',
    titleGrad2: '#ffb952',
    subBg: 'rgba(26, 30, 62, 0.56)',
    subBorder: 'rgba(255, 224, 162, 0.42)',
    subText: '#ffefd0',
    subStroke: '#24274c',
    loadingText: '#e8ebff',
    loadingStroke: '#23274a',
    adviceText: '#dce0f8'
  }),

  gallery: Object.freeze({
    goldPillBg: 'rgba(26, 30, 62, 0.56)',
    goldPillPressed: 'rgba(38, 42, 82, 0.72)',
    goldPillBorderActive: 'rgba(255, 208, 92, 0.74)',
    goldPillBorderIdle: 'rgba(255, 226, 174, 0.28)',
    goldTagText: '#fff9ee',
    ribbonUnlockedBg: 'rgba(232, 168, 28, 0.28)',
    ribbonLockedBg: 'rgba(64, 44, 24, 0.16)',
    ribbonUnlockedBorder: 'rgba(220, 150, 20, 0.65)',
    ribbonLockedBorder: 'rgba(84, 58, 32, 0.24)',
    ribbonUnlockedInk: '#592e06',
    ribbonLockedInk: '#4a311a',
    ribbonUnlockedSub: '#6b3808',
    ribbonLockedSub: '#634326',
    cardGoldBg: '#fff8df',
    cardClearedBg: '#fcf4e5',
    cardNextBg: '#fff3dc',
    cardLockedBg: '#eae0cd',
    cardGoldBorder: '#e0a214',
    cardClearedBorder: '#9d6f45',
    cardNextBorder: '#ff8e24',
    cardLockedBorder: '#85603e',
    cardGoldInk: '#522905',
    cardClearedInk: '#4a2c16',
    cardNextInk: '#6b3b18',
    cardLockedInk: '#6f553b',
    coinGold: /** @type {const} */ (['#f7ce56', '#c98816', '#6b3d07', '#4a2404']),
    coinCleared: /** @type {const} */ (['#c69a6d', '#986c44', '#5c381c', '#fffaf0']),
    coinNext: /** @type {const} */ (['#ffa642', '#e06c14', '#7a3506', '#fffaf0']),
    coinLocked: /** @type {const} */ (['#ded0b6', '#bfa888', '#6b533b', '#523b26']),
    silhouetteFill: '#d9b98a',
    silhouetteContour: '#6b3b18',
    giftBadgeBg: '#2f8f4e',
    giftBadgeBorder: '#dcffd6'
  }),

  collage: Object.freeze({
    cellGoldBg: 'rgba(255, 249, 224, 0.34)',
    cellClearedBg: 'rgba(255, 251, 240, 0.24)',
    cellGoldBorder: 'rgba(242, 186, 48, 0.72)',
    cellLabelFill: '#fff9ec',
    cellLabelStroke: '#3d4c2a',
    cellLockedBg: 'rgba(54, 42, 26, 0.16)',
    cellLockedDash: 'rgba(255, 244, 218, 0.28)',
    cellLockedText: 'rgba(255, 249, 236, 0.80)',
    frameBorder: '#e8a81c',
    dotActive: '#e87c1e',
    dotUnlocked: 'rgba(78, 146, 86, 0.72)',
    dotLocked: 'rgba(138, 102, 68, 0.38)',
    nudgeText: '#8d5b2d',
    exportCellBg: 'rgba(255,251,240,0.22)',
    sigInk: '#5a361d',
    sigSub: '#926944',
    sealBg: '#c83c28'
  }),

  skins: Object.freeze({
    auditionActiveBg: '#f08624',
    auditionIdleBg: 'rgba(42, 26, 16, 0.72)',
    auditionText: '#fff9ec',
    stampTodoBg: '#e6d4b5',
    stampTodoBorder: '#a8895e'
  }),

  leaderboard: Object.freeze({
    rowMeBorder: '#f08b22',
    rowNormalBorder: '#d6bc96',
    medalGoldFallback: '#f2b705',
    rankMeInk: '#cf5f0c',
    rankNormalInk: '#805b3a',
    nameMeInk: '#b54d05',
    goldStatInk: '#b87e0c',
    myBarBg: '#ffefd0',
    myBarBorder: '#e8a215',
    myBarValue: '#c45b0a',
    myBarHint: '#875b34'
  }),

  info: Object.freeze({
    avatarFallback: '#e67e22',
    divider: 'rgba(140, 100, 62, 0.25)'
  }),

  avatar: Object.freeze({
    border: '#5a351c'
  }),

  mascot: Object.freeze({
    fxOutline: '#472518',
    fxColors: Object.freeze({
      sakura_cat: /** @type {const} */ (['#ff7aa2', '#ffb6cc', '#ffd966']),
      starlight_whale: /** @type {const} */ (['#ffd966', '#7fd4ff', '#ff94b8']),
      bamboo_panda: /** @type {const} */ (['#74c958', '#ffd966', '#ff85a8'])
    })
  }),

  particles: Object.freeze({
    defaultDust: 'rgba(255,250,235,0.92)',
    splitBurst: /** @type {const} */ (['#ffe478', '#ffb738', '#fff8d4', '#ffd27a']),
    turnSpark: /** @type {const} */ (['#8fd6ff', '#5cb4ff', '#e4f6ff']),
    heavyCrack: /** @type {const} */ (['#ffd97d', '#c68b59', '#fff4d2', '#a86538']),
    bridgeShimmer: /** @type {const} */ (['#fff5b8', '#a6e3ff', '#ffe27a'])
  }),

  domino: Object.freeze({
    shadowStarlight: 'rgba(18, 24, 58, 0.24)',
    shadowSakura: 'rgba(66, 30, 42, 0.20)',
    shadowDefault: 'rgba(34, 48, 22, 0.18)',
    topSheen: 'rgba(255, 255, 255, 0.50)',
    bridgeShadow: 'rgba(20, 26, 44, 0.24)',
    miniBridgeShadow: 'rgba(20, 26, 44, 0.22)',
    bridgeArch: 'rgba(255, 255, 255, 0.20)',
    bridgePlank: 'rgba(58, 34, 16, 0.22)',
    crackedBadgeBorder: '#ffe082',
    splitStarCore: '#ffdf88'
  }),

  slotMotif: Object.freeze({
    defaultSlot: 'rgba(0, 0, 0, 0.08)',
    dotShadow: 'rgba(42, 66, 30, 0.24)',
    dotHighlight: 'rgba(255, 250, 224, 0.16)',
    paw: 'rgba(78, 32, 48, 0.14)',
    star: 'rgba(22, 32, 74, 0.18)',
    bambooStroke: 'rgba(24, 62, 52, 0.16)',
    bambooFill: 'rgba(24, 62, 52, 0.15)'
  })
});

/** Storybook 3D capsule pill palettes synced to `00_style_reference.jpeg`. */
export const PILL_PALETTES = Object.freeze({
  shadowNormal: 'rgba(18, 16, 40, 0.34)',
  shadowPressed: 'rgba(18, 16, 40, 0.22)',
  orange: Object.freeze({
    out: '#4a1e08',
    lipTop: '#b04e10',
    lipBot: '#863506',
    crease: '#752c04',
    top: '#f7a542',
    upper: '#ee8b28',
    mid: '#e2761a',
    bot: '#d16310',
    rimTop: '#ffd58c',
    rimBot: 'rgba(130, 48, 6, 0.34)',
    spec: 'rgba(255, 246, 214, 0.44)'
  }),
  green: Object.freeze({
    out: '#1b3d20',
    lipTop: '#2e6b37',
    lipBot: '#204e26',
    crease: '#1b4220',
    top: '#6cbd71',
    upper: '#55a95c',
    mid: '#47964e',
    bot: '#3a8241',
    rimTop: '#a9e8ad',
    rimBot: 'rgba(24, 68, 30, 0.34)',
    spec: 'rgba(234, 255, 236, 0.38)'
  }),
  disabled: Object.freeze({
    out: '#352922',
    lipTop: '#52443b',
    lipBot: '#3f342d',
    crease: '#382d27',
    top: '#8a786b',
    upper: '#7d6b5f',
    mid: '#716054',
    bot: '#645449',
    rimTop: '#afa094',
    rimBot: 'rgba(48, 36, 30, 0.32)',
    spec: 'rgba(242, 234, 224, 0.20)'
  }),
  wood: Object.freeze({
    out: '#3e1d13',
    lipTop: '#713a2a',
    lipBot: '#5c2c1e',
    crease: '#5e291a',
    top: '#a56748',
    upper: '#a06243',
    mid: '#975b40',
    bot: '#8a503a',
    rimTop: '#c28a68',
    rimBot: 'rgba(72, 30, 18, 0.34)',
    spec: 'rgba(255, 224, 196, 0.36)'
  })
});

/** Per-skin parchment paper tints for in-game HUD progress/win/fail panels. */
/** @type {Record<string, string>} */
export const SKIN_PANEL_PAPER = Object.freeze({
  warm_wood: '#faf0dc',
  starlight_whale: '#f3f7ff',
  sakura_cat: '#fff3f5',
  bamboo_panda: '#f3faef'
});

/** Per-skin gallery mat tints behind the framed finished masterpiece. */
/** @type {Record<string, string>} */
export const WIN_MAT_COLORS = Object.freeze({
  warm_wood: '#fbf3e1',
  starlight_whale: '#eef1fa',
  sakura_cat: '#fff1f4',
  bamboo_panda: '#f2f6e6'
});

/** Per-skin Heavy ('2'/'2c') & Bridge ('=') special mechanic tile palettes. */
export const SPECIAL_TILE_PALETTES = Object.freeze({
  starlight_whale: Object.freeze({
    heavyTop: '#8b98cf',
    heavyBot: '#616ea6',
    heavyEdge: '#2e3866',
    heavyRim: '#e4d6ff',
    crackTop: '#b7a9df',
    crackBot: '#8b7db8',
    crackLine: '#2d2352',
    badgeBg: '#27305c',
    badgeText: '#ffe994',
    crackBadgeBg: '#d96b1f',
    crackBadgeText: '#fff9e6',
    bridgeRail: '#32528e',
    bridgeDeckTop: '#a9d7ff',
    bridgeDeckBot: '#73b0ec',
    bridgePost: '#f0e2b4'
  }),
  sakura_cat: Object.freeze({
    heavyTop: '#d7969e',
    heavyBot: '#b36b76',
    heavyEdge: '#662b38',
    heavyRim: '#ffe4e9',
    crackTop: '#eab8be',
    crackBot: '#c98892',
    crackLine: '#5c2230',
    badgeBg: '#5e2431',
    badgeText: '#fff2b6',
    crackBadgeBg: '#de6a20',
    crackBadgeText: '#fff9e6',
    bridgeRail: '#7a2c44',
    bridgeDeckTop: '#fff0cf',
    bridgeDeckBot: '#e8c186',
    bridgePost: '#fff7e2'
  }),
  bamboo_panda: Object.freeze({
    heavyTop: '#80ac95',
    heavyBot: '#58826e',
    heavyEdge: '#264938',
    heavyRim: '#dbf6e5',
    crackTop: '#a8ceb8',
    crackBot: '#7aa58f',
    crackLine: '#1f3e2f',
    badgeBg: '#204031',
    badgeText: '#fff2b4',
    crackBadgeBg: '#dc6d1e',
    crackBadgeText: '#fff9e6',
    bridgeRail: '#35663a',
    bridgeDeckTop: '#cce8b4',
    bridgeDeckBot: '#98c77f',
    bridgePost: '#f5e8c2'
  }),
  warm_wood: Object.freeze({
    heavyTop: '#be9574',
    heavyBot: '#906749',
    heavyEdge: '#482b18',
    heavyRim: '#fbe2be',
    crackTop: '#d8b493',
    crackBot: '#b08664',
    crackLine: '#442412',
    badgeBg: '#462612',
    badgeText: '#ffea98',
    crackBadgeBg: '#df6c1c',
    crackBadgeText: '#fff9e6',
    bridgeRail: '#75421f',
    bridgeDeckTop: '#efd09b',
    bridgeDeckBot: '#cfa467',
    bridgePost: '#fff1d0'
  })
});

/** Per-skin vector board/modal frame material palettes (used by `drawBoardFrame`). */
export const SKIN_FRAME_PALETTES = Object.freeze({
  sakura_cat: Object.freeze({
    lip: '#995e25',
    stroke: '#472410',
    grad0: '#f4ca84',
    grad1: '#dea358',
    grad2: '#be7e39',
    innerHighlight: 'rgba(255, 244, 212, 0.56)',
    recess: '#965b28',
    feltFallbackTop: '#ba8f96',
    feltFallbackBot: '#a37881',
    innerStroke: 'rgba(72, 34, 46, 0.32)'
  }),
  starlight_whale: Object.freeze({
    lip: '#152245',
    stroke: '#0e1730',
    grad0: '#3e5a96',
    grad1: '#273f73',
    grad2: '#1b2d57',
    innerHighlight: 'rgba(176, 204, 255, 0.32)',
    gold0: '#f5d98e',
    gold1: '#d4a652',
    gold2: '#b58435',
    goldStroke: '#1b274a',
    feltFallbackTop: '#7080b0',
    feltFallbackBot: '#5b6a99',
    innerStroke: 'rgba(18, 26, 62, 0.36)'
  }),
  bamboo_panda: Object.freeze({
    lip: '#3f6b24',
    stroke: '#2d4217',
    grad0: '#a6db74',
    grad1: '#78b84c',
    grad2: '#558c34',
    innerHighlight: 'rgba(232, 255, 194, 0.50)',
    recess: '#47732b',
    feltFallbackTop: '#89b3a7',
    feltFallbackBot: '#749e92',
    innerStroke: 'rgba(26, 58, 50, 0.30)'
  }),
  warm_wood: Object.freeze({
    lip: '#5c2c1e',
    stroke: '#3e1d13',
    grad0: '#a86949',
    grad1: '#91553b',
    grad2: '#75412b',
    innerHighlight: 'rgba(218, 164, 126, 0.48)',
    inlayGroove: 'rgba(64, 30, 18, 0.28)',
    recess: '#5e2f1d',
    feltFallbackTop: '#a6b788',
    feltFallbackBot: '#8ea370',
    innerStroke: 'rgba(42, 26, 12, 0.28)'
  })
});

/** Per-skin ambient backdrop tint stops & seasonal mote colors. */
export const SKIN_AMBIENT_PALETTES = Object.freeze({
  sakura_cat: Object.freeze({
    veil: /** @type {const} */ ([
      { stop: 0.0, rgb: /** @type {const} */ ([255, 178, 204]), alpha: 0.16 },
      { stop: 0.55, rgb: /** @type {const} */ ([196, 114, 152]), alpha: 0.10 },
      { stop: 1.0, rgb: /** @type {const} */ ([74, 34, 66]), alpha: 0.14 }
    ]),
    motes: /** @type {const} */ (['#ffd0e0', '#ffb2ca'])
  }),
  starlight_whale: Object.freeze({
    veil: /** @type {const} */ ([
      { stop: 0.0, rgb: /** @type {const} */ ([22, 48, 124]), alpha: 0.22 },
      { stop: 0.5, rgb: /** @type {const} */ ([42, 86, 168]), alpha: 0.12 },
      { stop: 1.0, rgb: /** @type {const} */ ([12, 22, 58]), alpha: 0.20 }
    ]),
    motes: /** @type {const} */ (['#9ce6ff', '#fff4c4', '#d8e8ff'])
  }),
  bamboo_panda: Object.freeze({
    veil: /** @type {const} */ ([
      { stop: 0.0, rgb: /** @type {const} */ ([78, 164, 122]), alpha: 0.16 },
      { stop: 0.55, rgb: /** @type {const} */ ([44, 118, 94]), alpha: 0.10 },
      { stop: 1.0, rgb: /** @type {const} */ ([20, 56, 48]), alpha: 0.16 }
    ]),
    firefly: '#e8ffba',
    leaves: /** @type {const} */ (['#a8e27d', '#7ec868'])
  }),
  warm_wood: Object.freeze({
    veil: /** @type {const} */ ([
      { stop: 0.0, rgb: /** @type {const} */ ([255, 204, 134]), alpha: 0.08 },
      { stop: 0.55, rgb: /** @type {const} */ ([232, 164, 92]), alpha: 0.04 },
      { stop: 1.0, rgb: /** @type {const} */ ([28, 20, 42]), alpha: 0.06 }
    ]),
    motes: /** @type {const} */ (['#ffe59c', '#ffd27a'])
  })
});

/** Canonical typography scale (paired with ChillRoundGothic Bold via `fontSpec`). */
export const UI_TYPOGRAPHY = Object.freeze({
  heroTitle: 38,
  comboHigh: 25,
  comboBase: 23,
  winName: 19,
  modalTitle: 17,
  signTitle: 14,
  buttonLg: 13,
  buttonMd: 12,
  buttonSm: 11,
  body: 12,
  sub: 10.5,
  caption: 10,
  micro: 9,
  badge: 8.5,
  footer: 9.5
});

/** Canonical rounded-corner radii in logical px. */
export const UI_RADII = Object.freeze({
  card: 12,
  row: 10,
  galleryCard: 10,
  badge: 8,
  frame: 6,
  pill: 14,
  scrollbar: 2
});

/** Canonical spacing & WeChat safe-area guardrails in logical px. */
export const UI_SPACING = Object.freeze({
  screenPadX: 12,
  modalPadX: 14,
  modalInnerPadX: 16,
  row1SafeRightMax: 198, // Strict left-half boundary avoiding WeChat capsule + 82px "更多游戏" pill
  row2CapsuleGap: 10,
  toolbarGap: 8,
  cardGap: 6
});

/** Canonical UI animation durations in milliseconds. */
export const UI_MOTION = Object.freeze({
  splashDurationMs: 1850,
  modalPopMs: 195,
  endPanelPopMs: 190,
  toastDurationMs: 1650,
  boardIntroMs: 340,
  undoBounceMs: 260,
  undoGuideMs: 2400,
  skinPreviewMs: 650,
  winSettleMs: 460
});
