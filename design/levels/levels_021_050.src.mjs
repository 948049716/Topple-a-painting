// @ts-check
/**
 * 《推出一幅画》第 21～50 关像素画手绘源稿（v1.1 扩关包）。
 *
 * - 仅手绘 `art`（低清 1×1 骨牌网格，严格遵守 docs/02 §5.2 2～5 种基础色、零孤岛、
 *   45%～85% 有效填充率与题材/主色轮换规范）与关卡元信息；
 * - `types`（牌型）/ `sol`（标准解）/ `hdArt`（2×2 高清子像素立体明暗画）全部由
 *   `node tools/generate-levels.mjs` 离线产出，并经 `tools/verify-levels.mjs`（L3 门禁：
 *   紧界证明 + 跨关去重 + 轮换校验）硬性验收；
 * - `seed` 为生成器命中的确定性随机种子，重跑生成器可逐字节复现同一份 JSON。
 *
 * 调色板字符见 `minigame/src/core/constants.js` 的 ART_PALETTE（`.` 为空格）。
 *
 * @type {{
 *   levelId: number;
 *   tier: '易' | '中' | '难' | '爽';
 *   name: string;
 *   theme: string;
 *   emoji: string;
 *   limit: number;
 *   seed?: number;
 *   art: string[];
 * }[]}
 */
export const LEVEL_SOURCES = [
  // ───────────── 第 5 波（21～25）─────────────
  {
    levelId: 21, tier: '易', name: '樱桃', theme: '植物', emoji: '🍒', limit: 2, seed: 1659970649,
    art: [
      '......BGG.',
      '.....BBGGG',
      '....BB.B..',
      '...BB..BB.',
      '.RRR..RRR.',
      'RWRRRRWRRR',
      'RRRRRRRRRR',
      'RRRRRRRRRR',
      '.RRR..RRR.'
    ]
  },
  {
    levelId: 22, tier: '易', name: '咖啡杯', theme: '日常', emoji: '☕', limit: 2, seed: 1763221237,
    art: [
      '....NN....',
      '.....NN...',
      '....NN....',
      '.CCCCCCC..',
      '.CBBBBBCCC',
      '.CCCCCCC.C',
      '.WCCCCCC.C',
      '.CCCCCCCCC',
      '..CCCCC...',
      'NNNNNNNNN.'
    ]
  },
  {
    levelId: 23, tier: '中', name: '小狐狸', theme: '动物', emoji: '🦊', limit: 3, seed: 1301103834,
    art: [
      'O........O',
      'OO......OO',
      'OPO....OPO',
      'OOOOOOOOOO',
      'OOKOOOOKOO',
      'WOOOOOOOOW',
      'WWWOOOOWWW',
      '.WWWKKWWW.',
      '...WWWW...'
    ]
  },
  {
    levelId: 24, tier: '难', name: '灯塔', theme: '建筑', emoji: '🗼', limit: 3, seed: 3426299515,
    art: [
      '...KKK...',
      '..KYYYK..',
      '.YKYYYKY.',
      '..KKKKK..',
      '...RRR...',
      '...WWW...',
      '..RRRRR..',
      '..WWWWW..',
      '.RRRRRRR.',
      'SSSSSSSSS',
      'SSSSSSSSS'
    ]
  },
  {
    levelId: 25, tier: '爽', name: '西瓜', theme: '美食', emoji: '🍉', limit: 2, seed: 648762299,
    art: [
      'RRRRRRRRRRRR',
      'RRKRRRRRRKRR',
      'GRRRRKKRRRRG',
      'GWRRRRRRRRWG',
      '.GWRKRRKRWG.',
      '..GWWRRWWG..',
      '...GGWWGG...',
      '.....GG.....'
    ]
  },
  // ───────────── 第 6 波（26～30）─────────────
  {
    levelId: 26, tier: '易', name: '仙人掌', theme: '植物', emoji: '🌵', limit: 2, seed: 3828305363,
    art: [
      '...PPP...',
      '...PYP...',
      '...GGG...',
      'G..GGG..G',
      'GG.GGG.GG',
      'GGGGGGGGG',
      '..GGGGG..',
      '...GGG...',
      '.OOOOOOO.',
      '.OOOOOOO.',
      '..OOOOO..'
    ]
  },
  {
    levelId: 27, tier: '易', name: '雨伞', theme: '日常', emoji: '☂️', limit: 2, seed: 3855508763,
    art: [
      '....SSS....',
      '..PPSSSPP..',
      '.PPPSSSPPP.',
      'PPPPSSSPPPP',
      'PPPPSSSPPPP',
      'PP...K...PP',
      '.....K.....',
      '.....K.....',
      '..K..K.....',
      '..KKKK.....'
    ]
  },
  {
    levelId: 28, tier: '中', name: '熊猫', theme: '动物', emoji: '🐼', limit: 3, seed: 1650898405,
    art: [
      'KK......KK',
      'KKKWWWWKKK',
      '.KWWWWWWK.',
      'WWKKWWKKWW',
      'WKWKWWKWKW',
      'WWKKWWKKWW',
      'WWWWKKWWWW',
      '.WWWWWWWW.',
      '..WWWWWW..'
    ]
  },
  {
    levelId: 29, tier: '难', name: '火箭', theme: '交通', emoji: '🚀', limit: 3, seed: 3951465419,
    art: [
      '....R....',
      '...RRR...',
      '..RRRRR..',
      '..RWWWR..',
      '..RWSWR..',
      '..RWWWR..',
      '..RRRRR..',
      '.WRRWRRW.',
      'WWRRWRRWW',
      'WW.KKK.WW',
      '...OOO...',
      '....O....'
    ]
  },
  {
    levelId: 30, tier: '爽', name: '太阳', theme: '天象', emoji: '☀️', limit: 1, seed: 2356492649,
    art: [
      '.....Y.....',
      '.....Y.....',
      '.YY.OOO.YY.',
      '.YYOOOOOYY.',
      '..OOYYYOO..',
      'YYOOYWYOOYY',
      '..OOYYYOO..',
      '.YYOOOOOYY.',
      '.YY.OOO.YY.',
      '.....Y.....',
      '.....Y.....'
    ]
  },
  // ───────────── 第 7 波（31～35）─────────────
  {
    levelId: 31, tier: '易', name: '纸杯蛋糕', theme: '美食', emoji: '🧁', limit: 2, seed: 1313713042,
    art: [
      '....RR....',
      '....RR....',
      '..PPPPPP..',
      '.PPWPPPYP.',
      'PPPPPPPPPP',
      'PYPPPWPPPP',
      'PPPPPPPPPP',
      '..TTTTTT..',
      '..TYTYTY..',
      '...TTTT...',
      '...TTTT...'
    ]
  },
  {
    levelId: 32, tier: '易', name: '四叶草', theme: '植物', emoji: '🍀', limit: 2, seed: 2975066728,
    art: [
      '.GG...GG.',
      'GGGG.GGGG',
      'GGGGGGGGG',
      '.GGGGGGG.',
      '..GGYGG..',
      '.GGGGGGG.',
      'GGGGGGGGG',
      'GGGGGGGGG',
      '.GG.G.GG.',
      '....GG...'
    ]
  },
  {
    levelId: 33, tier: '中', name: '考拉', theme: '动物', emoji: '🐨', limit: 3, seed: 303917728,
    art: [
      '.NN.....NN.',
      'NWWN...NWWN',
      'NWWNNNNNWWN',
      '.NNNNNNNNN.',
      '.NNKNNNKNN.',
      '.NNNKKKNNN.',
      '.NNNKKKNNN.',
      '..NNNNNNN..',
      '...NWWWN...'
    ]
  },
  {
    levelId: 34, tier: '难', name: '风车', theme: '建筑', emoji: '🌬️', limit: 4, seed: 2037927586,
    art: [
      '.....WW.....',
      '.....WW.....',
      '.....WW.....',
      '.....WW.....',
      'WWWWWKKWWWWW',
      'WWWWWKKWWWWW',
      '....TTTT....',
      '....TKKT....',
      '...TTTTTT...',
      '...TTBBTT...',
      '..TTTBBTTT..',
      'GGGGGBBGGGGG'
    ]
  },
  {
    levelId: 35, tier: '爽', name: '星星', theme: '符号', emoji: '⭐', limit: 2, seed: 356452541,
    art: [
      '.....Y.....',
      '....YYY....',
      '....YYY....',
      'YYYYYYYYYYY',
      '.YYYYWYYYY.',
      '..YYYYYYY..',
      '...YYYYY...',
      '..YYYYYYY..',
      '..YYY.YYY..',
      '.YYY...YYY.',
      '.YY.....YY.'
    ]
  },
  // ───────────── 第 8 波（36～40）─────────────
  {
    levelId: 36, tier: '易', name: '寿司', theme: '美食', emoji: '🍣', limit: 2, seed: 2574861610,
    art: [
      '....OOOOO..',
      '.OOWOOOWOO.',
      'OOWOOOWOOOO',
      'OOOOOOOOOOO',
      '.WWWKKKWWW.',
      'WWWWKKKWWWW',
      'WWWWKKKWWWW',
      '..WWWWWWW..'
    ]
  },
  {
    levelId: 37, tier: '易', name: '弯月', theme: '天象', emoji: '🌙', limit: 2, seed: 3071334940,
    art: [
      '....YYYY..',
      '..YYYYY...',
      '.YYYY.....',
      '.YYY..W...',
      '.YYY.WWW..',
      '.YYYY.W...',
      '..YYYYYY..',
      '.VVYYYYYY.',
      'VVVVVVVVVV',
      '.VVVVVVVV.'
    ]
  },
  {
    levelId: 38, tier: '中', name: '小章鱼', theme: '动物', emoji: '🐙', limit: 3, seed: 266435382,
    art: [
      '...PPPP...',
      '..PPPPPP..',
      '.PPPPPPPP.',
      '.PWKPPWKP.',
      '.PPPPPPPP.',
      '.PPPPPPPP.',
      'PPPPPPPPPP',
      'PP.PPPP.PP',
      'PP.PP.PPPP',
      'PP......PP'
    ]
  },
  {
    levelId: 39, tier: '难', name: '吉他', theme: '日常', emoji: '🎸', limit: 4, seed: 3966994374,
    art: [
      '..NKKN..',
      '...KK...',
      '...BB...',
      '...BB...',
      '...BB...',
      '.OOBBOO.',
      '.OOBBOO.',
      '..OOOO..',
      'OOOKKOOO',
      'OOKKKKOO',
      'OOOWWOOO',
      '.OOOOOO.'
    ]
  },
  {
    levelId: 40, tier: '爽', name: '气球束', theme: '符号', emoji: '🎈', limit: 2, seed: 2466589089,
    art: [
      '....PPP....',
      '.RRPPPPPSS.',
      'RRRPWPPSSSS',
      'RWRPPPPSWSS',
      'RRRRPPPSSSS',
      'RRRRPPPSSSS',
      '.RRRPPPSSS.',
      '..RR.P.SS..',
      '...KKPKK...',
      '....KKK....',
      '.....K.....',
      '....KKK....'
    ]
  },
  // ───────────── 第 9 波（41～45）─────────────
  {
    levelId: 41, tier: '易', name: '披萨', theme: '美食', emoji: '🍕', limit: 2, seed: 1666221026,
    art: [
      '.TTTTTTTTT.',
      'TTTTTTTTTTT',
      '.YRRYYYGYY.',
      '.YRRYYRRYY.',
      '..YYYYRRY..',
      '..YGYYYYY..',
      '...YYRRY...',
      '...YYRRY...',
      '....YYY....',
      '.....Y.....'
    ]
  },
  {
    levelId: 42, tier: '易', name: '郁金香', theme: '植物', emoji: '🌷', limit: 2, seed: 4206644775,
    art: [
      '.RR.R.RR.',
      '.RRRRRRR.',
      '.RRRRRRR.',
      '.RWRRRRR.',
      '.RRRRRRR.',
      '..RRRRR..',
      '....G....',
      '.GG.G.GG.',
      '.GGGGGGG.',
      '..GGGGG..',
      '...GGG...'
    ]
  },
  {
    levelId: 43, tier: '中', name: '小兔子', theme: '动物', emoji: '🐰', limit: 3, seed: 582074032,
    art: [
      '..WW..WW..',
      '..WP..PW..',
      '..WP..PW..',
      '..WW..WW..',
      '.WWWWWWWW.',
      'WWKWWWWKWW',
      'WWWWWWWWWW',
      'WPWWPPWWPW',
      'WWWWWWWWWW',
      '.WWWWWWWW.',
      '..WW..WW..'
    ]
  },
  {
    levelId: 44, tier: '难', name: '耳机', theme: '日常', emoji: '🎧', limit: 4, seed: 969286020,
    art: [
      '...KKKKK...',
      '..KKNNNKK..',
      '.KK.....KK.',
      '.KK.....KK.',
      'KKK.....KKK',
      'KRRK...KRRK',
      'KRRK...KRRK',
      'KRRK...KRRK',
      'KKKK...KKKK',
      '.KK.....KK.'
    ]
  },
  {
    levelId: 45, tier: '爽', name: '雪山', theme: '天象', emoji: '🏔️', limit: 1, seed: 1314265330,
    art: [
      '....WW......',
      '...WWWW.....',
      '..WWNWWW.W..',
      '..NWNNWN.WW.',
      '.NNNNNNNWWW.',
      '.NNSNNNNNWNN',
      'NNNSSNNNSNNN',
      'NNSSNNNNNSNN',
      'GGGGGGGGGGGG',
      'GGGGGGGGGGGG'
    ]
  },
  // ───────────── 第 10 波（46～50）─────────────
  {
    levelId: 46, tier: '易', name: '礼物盒', theme: '符号', emoji: '🎁', limit: 2, seed: 1245712080,
    art: [
      '.YYY..YYY.',
      'YY.YYYY.YY',
      '.YYYYYYYY.',
      '.RRRYYRRR.',
      '.RWRYYRRR.',
      '.YYYYYYYY.',
      '.RRRYYRRR.',
      '.RRRYYRRR.',
      '.RRRYYRRR.',
      '.RRRYYRRR.'
    ]
  },
  {
    levelId: 47, tier: '易', name: '小金鱼', theme: '动物', emoji: '🐠', limit: 2, seed: 3283133855,
    art: [
      '....OO.....',
      '...OOOO....',
      '.OOOOOOO..O',
      'OWKOOOOOOOO',
      'OOOOOOOOOO.',
      '.OOOOOOOOOO',
      '...OOOO...O',
      '....OO.....'
    ]
  },
  {
    levelId: 48, tier: '中', name: '台灯', theme: '日常', emoji: '💡', limit: 3, seed: 1282787748,
    art: [
      '...YYY...',
      '..YYYYY..',
      '.YYWYYYY.',
      'YYYYYYYYY',
      'YYYYYYYYY',
      '....N....',
      '....N....',
      '....NN...',
      '.....N...',
      '..NNNNNN.',
      '.NNNNNNN.'
    ]
  },
  {
    levelId: 49, tier: '难', name: '椰树岛', theme: '天象', emoji: '🏝️', limit: 4, seed: 3476272177,
    art: [
      '..GG....GG..',
      '.GGGG..GGGG.',
      'GGGGGGGGGGGG',
      'G..GGBBGG..G',
      '.....BBB....',
      '.....BB.....',
      '.....BB.....',
      '....BBY.....',
      '..YYYYYYYY..',
      'SSYYYYYYYYSS',
      'SSSSSSSSSSSS'
    ]
  },
  {
    levelId: 50, tier: '爽', name: '泰迪熊', theme: '符号', emoji: '🧸', limit: 2, seed: 79607147,
    art: [
      '.BB......BB.',
      'BTTB....BTTB',
      'BTTBBBBBBTTB',
      '.BBBBBBBBBB.',
      '.BBKBBBBKBB.',
      '.BBBBTTBBBB.',
      '.BBBTKKTBBB.',
      '..BBTTTTBB..',
      '.BBBBRRBBBB.',
      'BBBBBBBBBBBB',
      'BBTTBBBBTTBB',
      '.BBB....BBB.'
    ]
  }
];
