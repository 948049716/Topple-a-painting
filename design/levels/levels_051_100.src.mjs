// @ts-check
/**
 * 《推出一幅画》第 51～100 关像素画手绘源稿（51～100 关扩关包）。
 *
 * - 仅手绘 `art`（低清 1×1 骨牌网格，严格遵守 2～5 种基础色、零孤岛、
 *   高辨识剪影与题材 3 关窗口 / 相邻主色轮换规范）与关卡元信息；
 * - `types`（牌型）/ `sol`（标准解）/ `hdArt`（2×2 高清子像素立体明暗画）全部由
 *   `node tools/generate-levels.mjs` 离线产出，并经 `tools/verify-levels.mjs`（L3 门禁：
 *   紧界证明 + 全 100 关跨关去重 + 轮换校验）硬性验收；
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
  // ───────────── 第 11 波（51～55）─────────────
  {
    levelId: 51, tier: '易', name: '牛油果', theme: '美食', emoji: '🥑', limit: 2, seed: 3151242966,
    art: [
      '.....BGG..',
      '....BBGGG.',
      '...GGG....',
      '..GGYYG...',
      '..GYYYYG..',
      '.GGYBBYGG.',
      'GGYBBBBYGG',
      'GGYBWWBYGG',
      'GGYBBBBYGG',
      '.GGYYYYGG.',
      '..GGGGGG..'
    ]
  },
  {
    levelId: 52, tier: '易', name: '小鲸鱼', theme: '动物', emoji: '🐳', limit: 2, seed: 2746475975,
    art: [
      '.WW..WW....',
      '..WWWWW....',
      '...SSS.....',
      '.SSSSSS..SS',
      'SSSSSSSS.SS',
      'SSKSSSSSSS.',
      'SSSSSSSSSS.',
      'SWWWSSSSS..',
      '.WWWWWWW...'
    ]
  },
  {
    levelId: 53, tier: '中', name: '茶壶', theme: '日常', emoji: '🫖', limit: 3, seed: 534306750,
    art: [
      '.....YY....',
      '....RRRR...',
      'R..RRRRRR..',
      'RR.RRRRRRRR',
      '.RRRWRRRR.R',
      '..RRRRRRR.R',
      '..RRRRRRRRR',
      '..RRRRRRR..',
      '...YYYYY...'
    ]
  },
  {
    levelId: 54, tier: '难', name: '城堡', theme: '建筑', emoji: '🏰', limit: 3, seed: 1470992160,
    art: [
      '.R...RR...R',
      '.NN..NN..NN',
      'NNN.NNNN.NN',
      'NNNNNNNNNNN',
      '.NKN.NN.NKN',
      '.NNNNNNNNN.',
      '.NNNBKKBNN.',
      '.NNNBKKBNN.',
      'NNNNBKKBNNN',
      'GGGGGGGGGGG'
    ]
  },
  {
    levelId: 55, tier: '爽', name: '紫葡萄', theme: '植物', emoji: '🍇', limit: 2, seed: 3529065164,
    art: [
      '....BBGG..',
      '...GGGBGG.',
      '..GGG.BB..',
      '.VVVVVVVV.',
      'VVWVVVVWVV',
      'VVVVVVVVVV',
      '.VVVVWVVV.',
      '..VVVVVV..',
      '..VVWVVV..',
      '...VVVV...',
      '....VV....'
    ]
  },
  // ───────────── 第 12 波（56～60）─────────────
  {
    levelId: 56, tier: '易', name: '荷包蛋', theme: '美食', emoji: '🍳', limit: 2, seed: 2220597056,
    art: [
      '...WWWW...',
      '.WWWWWWWW.',
      'WWWWWYYWWW',
      'WWWWYYYYWW',
      'WWWYYOYYWW',
      'WWWWYYYYWW',
      '.WWWWYYWWW',
      '..WWWWWWWW',
      '...WWWWW..'
    ]
  },
  {
    levelId: 57, tier: '易', name: '小恐龙', theme: '动物', emoji: '🦕', limit: 2, seed: 856391578,
    art: [
      '.......GGG.',
      '......GGKG.',
      '......GGGG.',
      '......GG...',
      '....YGGG...',
      '..YYGGGGG..',
      '.GGGGGGGG..',
      'GGGGGCCCC..',
      'GG.GG..GG..',
      '...GG..GG..'
    ]
  },
  {
    levelId: 58, tier: '中', name: '调色盘', theme: '日常', emoji: '🎨', limit: 3, seed: 3610592898,
    art: [
      '...TTTTTT..',
      '.TTRRTTYYT.',
      'TTTRRTTYTTT',
      'TTGGGGTTTTT',
      'TTTGGTTTTTT',
      'TTSSTTT..TT',
      'TTSSSTTTTT.',
      '.TTPPTTTT..',
      '..TTTTTT...'
    ]
  },
  {
    levelId: 59, tier: '难', name: '飞机', theme: '交通', emoji: '✈️', limit: 3, seed: 1262377251,
    art: [
      '.....S.....',
      '....SSS....',
      '....SWS....',
      '....SSS....',
      '..SSSSSSS..',
      'SSSSSSSSSSS',
      'SS..SSS..SS',
      '....SSS....',
      '....SSS....',
      '..SSSSSSS..',
      '..SS.S.SS..'
    ]
  },
  {
    levelId: 60, tier: '爽', name: '流星', theme: '天象', emoji: '🌠', limit: 1, seed: 3238810200,
    art: [
      '.......YY...',
      '.......YY...',
      '....YYYYYYYY',
      '...OOYYWWYY.',
      '..OOOYYYYY..',
      '.SSOOOYYYY..',
      'SSSOOY..YY..',
      'SS.SS.......',
      'S...........'
    ]
  },
  // ───────────── 第 13 波（61～65）─────────────
  {
    levelId: 61, tier: '易', name: '饭团', theme: '美食', emoji: '🍙', limit: 2, seed: 2214809835,
    art: [
      '....WW......',
      '...WWWW.....',
      '..WWPWWP....',
      '.WWKWWWWK...',
      '.WWWWWWWW...',
      'WWKKKKKKWWGG',
      'WWKKKKKKWGGG',
      '.WKKKKKKGGG.'
    ]
  },
  {
    levelId: 62, tier: '易', name: '小海龟', theme: '动物', emoji: '🐢', limit: 2, seed: 2272684127,
    art: [
      '...GGGG.....',
      '..GBBBBG....',
      '.GBGGBGBG...',
      '.GBBBBBBG.GG',
      'GGGGGGGGGGKG',
      '.GGGGGGGGGGG',
      '..GGGGGGGG..',
      '..GG...GG...',
      '.GGG...GGG..'
    ]
  },
  {
    levelId: 63, tier: '中', name: '金钥匙', theme: '符号', emoji: '🔑', limit: 3, seed: 3221861543,
    art: [
      '...YYYY....',
      '..YYWWYY...',
      '.YY....YY..',
      '.YY....YY..',
      '..YYYYYY...',
      '....YY.....',
      '....YYYYY..',
      '....YY..Y..',
      '....YYYY...',
      '....YY.....',
      '....YYYYY..'
    ]
  },
  {
    levelId: 64, tier: '难', name: '小汽车', theme: '交通', emoji: '🚗', limit: 3, seed: 3719182627,
    art: [
      '...RRRRR...',
      '..RSSSSSR..',
      '.RSSWSSSSR.',
      'RRRRRRRRRRR',
      'YRRRRRRRRRY',
      'RRRRRRRRRRR',
      '.KKRRRRRKK.',
      '.KNK...KNK.',
      '..K.....K..'
    ]
  },
  {
    levelId: 65, tier: '爽', name: '莲花', theme: '植物', emoji: '🪷', limit: 2, seed: 3714525970,
    art: [
      '.....PP.....',
      '.P..PPPP..P.',
      'PP.PPWWPP.PP',
      'PPPPPPPPPPPP',
      '.PPPPYYPPPP.',
      '..PPPPPPPP..',
      '.GGGGGGGGGG.',
      'GGGGGGGGGGGG',
      '..GGGGGGGG..'
    ]
  },
  // ───────────── 第 14 波（66～70）─────────────
  {
    levelId: 66, tier: '易', name: '闹钟', theme: '日常', emoji: '⏰', limit: 2, seed: 4227647610,
    art: [
      '.YY......YY.',
      'YYYY.SS.YYYY',
      '.YYSSSSSSYY.',
      '..SSWWWWSS..',
      '.SSWWKKWWSS.',
      '.SSWWWKWWSS.',
      '.SSWWWWWWSS.',
      '..SSWWWWSS..',
      '...SSSSSS...',
      '..YY....YY..'
    ]
  },
  {
    levelId: 67, tier: '易', name: '小青蛙', theme: '动物', emoji: '🐸', limit: 2, seed: 3422781832,
    art: [
      '.GGG....GGG.',
      'GWWG....GWWG',
      'GWKG....GWKG',
      '.GGGGGGGGGG.',
      'GGGGGGGGGGGG',
      'GPPGGGGGGPPG',
      'GGGKGGGGKGGG',
      '.GGGKKKKGGG.',
      '..GGCCCCGG..',
      '...GGGGGG...'
    ]
  },
  {
    levelId: 68, tier: '中', name: '大蛋糕', theme: '美食', emoji: '🎂', limit: 3, seed: 2174383877,
    art: [
      '...Y..Y..Y..',
      '...R..R..R..',
      '..PPPPPPPP..',
      '..CCCCCCCC..',
      '.PPPPPPPPPP.',
      '.PPCCPPCCPP.',
      'CCCCCCCCCCCC',
      'CRCCRCCRCCRC',
      'CCCCCCCCCCCC',
      '.TTTTTTTTTT.'
    ]
  },
  {
    levelId: 69, tier: '难', name: '摩天轮', theme: '建筑', emoji: '🎡', limit: 4, seed: 1713008668,
    art: [
      '....RRR....',
      '..SSSSSSS..',
      '.YSSSSSSSY.',
      '.SS..S..SS.',
      'PSSSYRYSSSP',
      '.SS..S..SS.',
      '.GSSSSSSSG.',
      '..SSSSSSS..',
      '...SS.SS...',
      '...SS.SS...',
      '..BBBBBBB..'
    ]
  },
  {
    levelId: 70, tier: '爽', name: '雪花', theme: '天象', emoji: '❄️', limit: 2, seed: 2862976853,
    art: [
      '.....WW.....',
      '....WWWW....',
      '.WW..WW..WW.',
      '.WWWSSSSWWW.',
      '..WSSWWSSW..',
      'WWWWWWWWWWWW',
      '..WSSWWSSW..',
      '.WWWSSSSWWW.',
      '.WW..WW..WW.',
      '....WWWW....',
      '.....WW.....'
    ]
  },
  // ───────────── 第 15 波（71～75）─────────────
  {
    levelId: 71, tier: '易', name: '胡萝卜', theme: '植物', emoji: '🥕', limit: 2, seed: 764495766,
    art: [
      '..GG..GG..',
      '.GGGGGGGG.',
      '...GGGG...',
      '..OOOOOO..',
      '.OOWOOOOO.',
      '.OOOOYOOO.',
      '..OOOOOO..',
      '..OOWOOO..',
      '...OOOO...',
      '...OOOO...',
      '....OO....'
    ]
  },
  {
    levelId: 72, tier: '易', name: '小蜜蜂', theme: '动物', emoji: '🐝', limit: 2, seed: 434928209,
    art: [
      '...WW..WW..',
      '..WWWWWWWW.',
      '..WWSSSSWW.',
      '..YYKKYYKK.',
      '.YYYKKYYKK.',
      'YKKYKKYYKKY',
      '.YYYKKYYKK.',
      '..YYKKYYKK.',
      '...YYYYYY..'
    ]
  },
  {
    levelId: 73, tier: '中', name: '宝石', theme: '符号', emoji: '💎', limit: 3, seed: 155399595,
    art: [
      '..SSSSSSSS..',
      '.SWWSSSSSSS.',
      'SWWWSSSSSSSS',
      'SSWSSSSSSSSS',
      '.SSSSSSSSSS.',
      '..SSSWSSSS..',
      '...SSSSSS...',
      '....SSSS....',
      '.....SS.....'
    ]
  },
  {
    levelId: 74, tier: '难', name: '沙漏', theme: '日常', emoji: '⏳', limit: 4, seed: 5112277,
    art: [
      'BBBBBBBBBB',
      '.TTTTTTTT.',
      '.TTYYYYTT.',
      '..TYYYYT..',
      '...TYYT...',
      '....TY....',
      '...TTYT...',
      '..TTYYTT..',
      '.TTYYYYTT.',
      '.TYYYYYYT.',
      'BBBBBBBBBB'
    ]
  },
  {
    levelId: 75, tier: '爽', name: '汉堡', theme: '美食', emoji: '🍔', limit: 1, seed: 451287719,
    art: [
      '...OOOOOO...',
      '.OOWOOWOOWO.',
      'OOOOOOOOOOOO',
      'OOOOOOOOOOOO',
      'GGGGGGGGGGGG',
      '.RRRRRRRRRR.',
      'YYYYYYYYYYYY',
      'BBBBBBBBBBBB',
      '.OOOOOOOOOO.',
      '..OOOOOOOO..'
    ]
  },
  // ───────────── 第 16 波（76～80）─────────────
  {
    levelId: 76, tier: '易', name: '蝴蝶结', theme: '符号', emoji: '🎀', limit: 2, seed: 2441378745,
    art: [
      '.RRR....RRR.',
      'RRRRR..RRRRR',
      'RWRRRRRRRRWR',
      'RRRRRYYRRRRR',
      'RRRRRYYRRRRR',
      '.RRRRRRRRRR.',
      '...RR..RR...',
      '..RRR..RRR..',
      '..RR....RR..'
    ]
  },
  {
    levelId: 77, tier: '易', name: '猫头鹰', theme: '动物', emoji: '🦉', limit: 2, seed: 1256288574,
    art: [
      '.BB......BB.',
      '.BBBBBBBBBB.',
      'BBWWBBBBWWBB',
      'BWWKBBBBKWWB',
      'BBWWBYYBWWBB',
      'BBBBBBBBBBBB',
      'BBTTBTTBTTBB',
      '.BTTBBBBTTB.',
      '..BBTTTTBB..',
      '..YY....YY..'
    ]
  },
  {
    levelId: 78, tier: '中', name: '红枫叶', theme: '植物', emoji: '🍁', limit: 3, seed: 247994752,
    art: [
      '.....RR.....',
      '....RRRR....',
      '.R..RRRR..R.',
      'RRR.RRRR.RRR',
      'RRRRROORRRRR',
      '.RRRRORRRRR.',
      '..RRRROORR..',
      '.RRRRRRRRRR.',
      '..RRRBBrrr..',
      '.....BB.....',
      '.....BB.....'
    ]
  },
  {
    levelId: 79, tier: '难', name: '潜水艇', theme: '交通', emoji: '🚤', limit: 3, seed: 3088109538,
    art: [
      '.....YYO....',
      '.....YY.....',
      '....YYYY....',
      '.R.YYYYYYY..',
      'RRYYYYYYYYY.',
      'RRYSYYSYYSYY',
      '.RYYYYYYYYY.',
      '...YYYYYYY..'
    ]
  },
  {
    levelId: 80, tier: '爽', name: '土星', theme: '天象', emoji: '🪐', limit: 2, seed: 2028422676,
    art: [
      '....VVVV....',
      '...VVVVVV.YY',
      '..VVWVVVVYY.',
      '..VVVVVVYY..',
      '.VVVVVVYY...',
      '.VVVVVYYV...',
      'YYVVVYYVV...',
      'YYVVYYVV....',
      '.YYYYVV.....',
      '..YY........'
    ]
  },
  // ───────────── 第 17 波（81～85）─────────────
  {
    levelId: 81, tier: '易', name: '奶茶杯', theme: '美食', emoji: '🧋', limit: 2, seed: 2723803241,
    art: [
      '......PP..',
      '.....PP...',
      '..WWWWWW..',
      '.WWWWWWWW.',
      'CCCCCCCCCC',
      '.CWCCCCCC.',
      '.CCCCCCCC.',
      '.CKCCKCCK.',
      '..CCKCCK..',
      '..CKCCKC..'
    ]
  },
  {
    levelId: 82, tier: '易', name: '小刺猬', theme: '动物', emoji: '🦔', limit: 2, seed: 1176326152,
    art: [
      '..BB.BB.....',
      '.BBBBBBB....',
      'BBBBBBBBB...',
      'BBBBBBBBCC..',
      'BBBBBBBBCCK.',
      'BBBBBBBCCCKP',
      '.BBBBBBCCCC.',
      '..BB....BB..'
    ]
  },
  {
    levelId: 83, tier: '中', name: '魔法帽', theme: '日常', emoji: '🧙', limit: 3, seed: 3645294441,
    art: [
      '......VVV...',
      '.....VVVVV..',
      '....VVVV.VV.',
      '....VVVV....',
      '...VVVVVV...',
      '...VVVVVV...',
      '..VVVYYVVV..',
      '..YYYYYYYY..',
      'VVVVVVVVVVVV',
      '.VVVVVVVVVV.'
    ]
  },
  {
    levelId: 84, tier: '难', name: '鸟居', theme: '建筑', emoji: '⛩️', limit: 4, seed: 4237524421,
    art: [
      'KRRRRRRRRRRK',
      'RRRRRRRRRRRR',
      '..RR.KK.RR..',
      '.RRRRRRRRRR.',
      '..RR....RR..',
      '..RR....RR..',
      '..RR....RR..',
      '..RR....RR..',
      '..KK....KK..',
      '.KKKK..KKKK.'
    ]
  },
  {
    levelId: 85, tier: '爽', name: '音符', theme: '符号', emoji: '🎵', limit: 2, seed: 3354315591,
    art: [
      '....SSSSSSSS',
      '...SSSSSSSSS',
      '...SS.....SS',
      '...SS.....SS',
      '...SS.....SS',
      '..SSS....SSS',
      'SSSSS...SSSS',
      'SWSSS..SWSSS',
      '.SSS....SSS.'
    ]
  },
  // ───────────── 第 18 波（86～90）─────────────
  {
    levelId: 86, tier: '易', name: '玉米', theme: '植物', emoji: '🌽', limit: 2, seed: 3848834468,
    art: [
      '...YYY....',
      '..YYYYY...',
      '..YWOYY...',
      '..YYYYY...',
      '.GYYYYYG..',
      'GGYYYYYGG.',
      'GGGYYYGGG.',
      '.GGGGGGG..',
      '..GGGGG...',
      '...GGG....'
    ]
  },
  {
    levelId: 87, tier: '易', name: '小螃蟹', theme: '动物', emoji: '🦀', limit: 2, seed: 1401388689,
    art: [
      'RR........RR',
      'RRR......RRR',
      'RRR..RR..RRR',
      '.RRRRKRRKRR.',
      '..RRRRRRRR..',
      '.RRRRRRRRRR.',
      'RRRRRRRRRRRR',
      'RR.RRRRRR.RR',
      'RR..RR.RR.RR'
    ]
  },
  {
    levelId: 88, tier: '中', name: '绘本', theme: '日常', emoji: '📖', limit: 3, seed: 1097817830,
    art: [
      '.WWWW..WWWW.',
      'WWNNWWWWNNWW',
      'WWWWWWWWWWWW',
      'WWNNWWWRRWWW',
      'WWWWWWWRWWWW',
      'WWNNWWWWWWWW',
      'WWWWWWWWWWWW',
      'BBBBBBBBBBBB',
      '.BBBB..BBBB.'
    ]
  },
  {
    levelId: 89, tier: '难', name: '直升机', theme: '交通', emoji: '🚁', limit: 4, seed: 721519880,
    art: [
      '.NNNNNNNNNN.',
      '.....NN.....',
      '....GGGG....',
      'G..GGSSGG...',
      'GGGGGGSSGG..',
      'GGGGGGGGGGG.',
      '....GGGGGG..',
      '....G...G...',
      '..NNNNNNNN..'
    ]
  },
  {
    levelId: 90, tier: '爽', name: '松饼塔', theme: '美食', emoji: '🥞', limit: 1, seed: 2184743166,
    art: [
      '...RRYYRR...',
      '..OYYYYYYO..',
      '.OTTTTTTTTO.',
      '.BBTTBBTTBB.',
      '.TTTTTTOTTT.',
      '.BBBBBBBBBB.',
      '.TTOTTTTTTT.',
      '.BBBBBBBBBB.',
      '.TTTTTTTTTT.',
      'WWWWWWWWWWWW'
    ]
  },
  // ───────────── 第 19 波（91～95）─────────────
  {
    levelId: 91, tier: '易', name: '小雪人', theme: '天象', emoji: '⛄', limit: 2, seed: 3113610764,
    art: [
      '...KKKK...',
      '..KKKKKK..',
      '..WWWWWW..',
      '..WKWOKW..',
      '..WWWWWW..',
      '.RRRRRRRR.',
      'BWWWWWWWRB',
      '.WWWKWWWR.',
      '.WWWWWWWW.',
      '..WWWKWW..',
      '..WWWWWW..'
    ]
  },
  {
    levelId: 92, tier: '易', name: '小绵羊', theme: '动物', emoji: '🐑', limit: 2, seed: 162656668,
    art: [
      '...CCCCCC...',
      '..CCCCCCCC..',
      '.CCCCCCCCCC.',
      'KKCCCCCCCCCC',
      'KWKCCCCCCCC.',
      'KKKCCCCCCCCC',
      '.CCCCCCCCCC.',
      '..CC....CC..',
      '..KK....KK..'
    ]
  },
  {
    levelId: 93, tier: '中', name: '奖杯', theme: '符号', emoji: '🏆', limit: 3, seed: 2625326174,
    art: [
      '..YYYYYYYY..',
      'YYYYWWWWYYYY',
      'Y.YYYYYYYY.Y',
      'YY.YYYYYY.YY',
      '...YYYYYY...',
      '....YYYY....',
      '.....YY.....',
      '....YYYY....',
      '...BBBBBB...',
      '..BBBBBBBB..'
    ]
  },
  {
    levelId: 94, tier: '难', name: '玫瑰花', theme: '植物', emoji: '🌹', limit: 3, seed: 3282735925,
    art: [
      '...RR.RR...',
      '..RRRRRRR..',
      '..RWRRRWR..',
      '..RRRRRRR..',
      '...RRRRR...',
      '....GGG....',
      '....GG.....',
      '.GGGGG.....',
      '..GGGGGGG..',
      '....GG.....',
      '....GG.....'
    ]
  },
  {
    levelId: 95, tier: '爽', name: '小电车', theme: '交通', emoji: '🚊', limit: 2, seed: 4211097180,
    art: [
      '....NNNN....',
      '.....NN.....',
      '.SSSSSSSSSS.',
      'SSSSSSSSSSSS',
      'SSYYSSYYSSYY',
      'SSYYSSYYSSYY',
      'SSSSSSSSSSSS',
      'SSRRRRRRRRSS',
      '.KKSSSSSSKK.',
      'NNNNNNNNNNNN'
    ]
  },
  // ───────────── 第 20 波（96～100 · 百画收官）─────────────
  {
    levelId: 96, tier: '易', name: '奶酪块', theme: '美食', emoji: '🧀', limit: 2, seed: 4182563210,
    art: [
      '.......YY...',
      '.....YYYYY..',
      '...YYYY..YY.',
      '.YYYYYY..YYY',
      'YYOOYYYYYYYY',
      'YYYYYYYYY..Y',
      'YYYYYYOOY..Y',
      'YYY..YYYYYYY',
      'YYY..YYYYYYY'
    ]
  },
  {
    levelId: 97, tier: '易', name: '火烈鸟', theme: '动物', emoji: '🦩', limit: 2, seed: 1790007047,
    art: [
      '....PPP.....',
      '...PPKPP....',
      '...PP..KK...',
      '...PP.......',
      '....PP......',
      '....PPPPPPP.',
      '...PPPPPPPPP',
      '...PPWPPPPPP',
      '....PPPPPP..',
      '......PP....',
      '......PP....',
      '.....PPP....'
    ]
  },
  {
    levelId: 98, tier: '中', name: '地球仪', theme: '日常', emoji: '🌍', limit: 3, seed: 157393327,
    art: [
      '....SSSS....',
      '..SSGGSSSS..',
      '.SSGGGSSGGY.',
      '.SSSGGSSSSY.',
      '.SSSSSSGGSY.',
      '..SSGSSSSYY.',
      '...SSSSSSY..',
      '....YYYYY...',
      '.....YY.....',
      '..BBBBBBBB..'
    ]
  },
  {
    levelId: 99, tier: '难', name: '海上日出', theme: '天象', emoji: '🌅', limit: 4, seed: 4053374525,
    art: [
      '.....OO.....',
      '.OO..OO..OO.',
      '..OOOOOOOO..',
      '..OOYYYYOO..',
      'OOOOYYYYOOOO',
      'OOOOOOOOOOOO',
      'SSOOYYYYOOSS',
      '.SSSSYYSSSS.'
    ]
  },
  {
    levelId: 100, tier: '爽', name: '独角兽', theme: '动物', emoji: '🦄', limit: 1, seed: 3081544035,
    art: [
      'YY..........',
      '.YY..WW.....',
      '..YYWWPP....',
      '..WWWWPPP...',
      '.WWKWWWVV...',
      'WWWPWWWWSS..',
      'WWWWWWWWYY..',
      '..WWWWWWWWW.',
      '...WWWWWWWWP',
      '...WWWWWWWPP',
      '...WWW..WWW.',
      '...YYY..YYY.'
    ]
  }
];
