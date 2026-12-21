// @ts-check
/**
 * 《推出一幅画》第 51～100 关像素画源稿（1×1 纯色亮面像素画源稿，5×6～16×16 阶梯画幅）。
 *
 * - 每块骨牌严格对应 1 颗纯色亮面像素（零 AI 缩图糊感、零 2×2 拆块），
 *   调色板字符见 `minigame/src/core/constants.js` 的 `ART_PALETTE`（`.` 为空格）。
 * - `types` 与 `sol` 由离线轨道生成器产出，并经 L3 `npm run verify:levels` 紧界证明与跨关去重验收。
 *
 * @type {{ levelId: number; tier: '易' | '中' | '难' | '爽'; name: string; theme: string; emoji: string; limit: number; seed?: number; art: string[] }[]}
 */
export const LEVEL_SOURCES = [
  {
    levelId: 51, tier: '易', name: '牛油果', theme: '美食', emoji: '🥑', limit: 2, seed: 2740419156,
    art: [
      '.....ggggg.....',
      '....gllllgg....',
      '...gllzzllgg...',
      '...glzzzzlgg...',
      '..gllzzzzllgg..',
      '..glzzzzzzlgg..',
      '.gllzzzzzzllgg.',
      '.glzzBBBBzzlgg.',
      'gllzBBBBBBzllgg',
      'glzzBtBBBBzzlgg',
      'glzBtBBBBBBzlgg',
      'glzBBBBBBBBzlgg',
      'glzzBBBBBBzzlgg',
      '.glzzBBBBzzlgg.',
      '.gllzzzzzzllgg.',
      '..ggllllllggg..'
    ]
  },
  {
    levelId: 52, tier: '易', name: '小鲸鱼', theme: '动物', emoji: '🐳', limit: 2, seed: 20429348,
    art: [
      '..aW....Wa......',
      '..WWW..WWa......',
      '...aWWWa........',
      '.....aWa........',
      '..aaSSSSa....aa.',
      '.aWWSSSSSS...aSs',
      'aSSSSSSSSSS..SSs',
      'aSWKSSSSSSSSSSs.',
      'SSKSSSSSSSSSSSs.',
      'SSSSsSSSSSSSSss.',
      'SWWnWWSSSSSSs...',
      'WnWWWWWSSSSss...',
      '..nnnnnnnnn.....'
    ]
  },
  {
    levelId: 53, tier: '中', name: '茶壶', theme: '日常', emoji: '🫖', limit: 2, seed: 9170321,
    art: [
      '.......YYY......',
      '......hRRRR.....',
      '......rrrrrr....',
      'hh...hRRRRRRR...',
      'hR..hWWRRRRRRrRR',
      '.RR.hWRRRRRRRrRr',
      '..RRWYRRRRRRr.Rr',
      '...hRRRRRRRRr.Rr',
      '...RRRRRRRRRR.Rr',
      '...RRRRRRRRRRrrr',
      '....RRRRRRRRr...',
      '.....rrrrrrrr...',
      '.....YYYYYY.....'
    ]
  },
  {
    levelId: 54, tier: '难', name: '城堡', theme: '建筑', emoji: '🏰', limit: 3, seed: 860459,
    art: [
      '.......BR.......',
      '.......BRR......',
      '..BR..SSSS..BR..',
      '..SS.SSSSSS.SS..',
      '.SSSSSSSSSSSSSS.',
      'SSSSSTTTTTTSSSSS',
      'TTTTCCCCCCCCTTTT',
      '.CCCTCCYYCCTCCC.',
      '.CYCTCCYYCCTCYC.',
      '.CCCTCCCCCCTCCC.',
      '.CCCTCBBBBCTCCC.',
      '.CCCTCBBBBCTCCC.',
      '.CTCTCBBYBCTCTC.',
      '.CCCTCBBBBCTCCC.',
      'GGGGTCBBBBCTGGGG',
      '.GGGTTTTTTTTGGG.'
    ]
  },
  {
    levelId: 55, tier: '爽', name: '紫葡萄', theme: '植物', emoji: '🍇', limit: 1, seed: 38902425, heavies: 2,
    art: [
      '......BBGGG....',
      '......GBBGGG...',
      '....GGGGBGGGG..',
      '...GGGG..BBG...',
      '..vVmvV.vVmvV..',
      '.vWVuWVuWVuWVu.',
      'vVmVVVumVVuVVum',
      'VVumVVumVVuVVVm',
      '.umvVumWVumWVu.',
      '..muVvWVVvVVum.',
      '...mmVVumVVu...',
      '....mVVuVVVm...',
      '....mVVuVVVm...',
      '....muuvWVu....',
      '......mVVV.....',
      '......mmV......'
    ]
  },
  {
    levelId: 56, tier: '易', name: '荷包蛋', theme: '美食', emoji: '🍳', limit: 2, seed: 484107549,
    art: [
      '...kkkkkk.......',
      '.kkKKKKKKkk.....',
      '.kKKWWWKKKk.....',
      'kKKWWWWWWKKk....',
      'kKWWWWYYWWKk....',
      'kKWWWYWYYWKkbbbb',
      'kKWWWYYYYWKkbbbb',
      'kKKWWYYYWWKk....',
      'kKKWWWWWWKKk....',
      '.kKKWWKKKKk.....',
      '.kkKKKKKKkk.....',
      '...kkkkkk.......'
    ]
  },
  {
    levelId: 57, tier: '易', name: '小恐龙', theme: '动物', emoji: '🦕', limit: 2, seed: 762487212,
    art: [
      '..........lllGG.',
      '.........llGGGGG',
      '.........lGGKGGG',
      '.........GGGKGGG',
      '.........GPPGCCC',
      '..........GGCC..',
      '.......OO.GGC...',
      '.....OOllGGGC...',
      '...OOllGGGGGCC..',
      '..lllGGGGGGGCC..',
      '.lGGGGGGGGCCCC..',
      'lGGggGGGCCCCCC..',
      'GG..gGGGCCCGGG..',
      '....gGG...gGG...',
      '....gGG...gGG...',
      '....CCC...CCC...'
    ]
  },
  {
    levelId: 58, tier: '中', name: '调色盘', theme: '日常', emoji: '🎨', limit: 2, seed: 2364974129, heavies: 2,
    art: [
      '.............bb.',
      '............bb..',
      '....TTTTTTTbb...',
      '..TTTRRTTTbbTT..',
      '.TTTTRRTTNNYYTT.',
      '.TTTTTTTTNTYYTT.',
      'TTGGTTTTTRTTTTTT',
      'TTGGTTTTTTTSSSTT',
      'TTTTTTTTTTTSSSTT',
      '.TTTTTTTT..TTTT.',
      '..TTTTTT....TTT.',
      '...TTTTTT..TTT..',
      '.....TTTTTTTT...'
    ]
  },
  {
    levelId: 59, tier: '难', name: '飞机', theme: '交通', emoji: '✈️', limit: 3, seed: 35399606,
    art: [
      '.......aW.......',
      '.......WW.......',
      '......akka......',
      '......WWWW......',
      '......WSSW......',
      '......WSSW......',
      '...aaSWSSWSaa...',
      '.RaSSSWSSWSSSaR.',
      'RRSSSSWSSWSSSSRR',
      'RS....WSSW....SR',
      '......WSSW......',
      '......WSSW......',
      '......WSSW......',
      '...aaSWSSWSaa...',
      '...SSSWSSWSSS...',
      '...ee..RR..ee...'
    ]
  },
  {
    levelId: 60, tier: '爽', name: '流星', theme: '天象', emoji: '🌠', limit: 1, seed: 39570394,
    art: [
      '..........YY....',
      '..........YY....',
      '.........YzzY...',
      '.......YYYYzYYYY',
      '.....OYYzzWWzYYy',
      '....aOYYYzWWYYy.',
      '...aaOYYYYYYYy..',
      '..aYOOYYYzYYY...',
      '.aYOO.YYY..YYY..',
      '.aYO..YY....YY..',
      'aaO.............',
      'OO..............'
    ]
  },
  {
    levelId: 61, tier: '易', name: '饭团', theme: '美食', emoji: '🍙', limit: 2, seed: 134863732, heavies: 2,
    art: [
      '......WWWW......',
      '.....WWWWWW.....',
      '....WWWWWWWW....',
      '...WWWWWWWWWn...',
      '..WWWWWWWWWWWn..',
      '..WWWWWWWWWWWn..',
      '.WWWWWWWWWWWWWn.',
      '.WWWWKKKKKKWWWn.',
      'WWWWKKKKKKKKWWWn',
      'WWWWKKKKKKKKWWWn',
      'WWWWKKKKKKKKWWnn',
      '.WWWKKKKKKKKWnn.'
    ]
  },
  {
    levelId: 62, tier: '易', name: '小海龟', theme: '动物', emoji: '🐢', limit: 2, seed: 1550291344,
    art: [
      '.....lllll.....',
      '....lGGGGGl....',
      '....GKGGGKG....',
      '.....GGGGG.....',
      '...ggggggggg...',
      '.lGgTTTgTTTgGl.',
      'lGGgTTgggTTgGGl',
      'lGggggBBBggggGl',
      'Gg.gTBBBBBTg.gG',
      'G..gTgBBBgTg..G',
      '...gGGgggGGg...',
      '....gTTgTTg....',
      '...GGgggggGG...',
      '..GGG..g..GGG..',
      '..GG.......GG..'
    ]
  },
  {
    levelId: 63, tier: '中', name: '金钥匙', theme: '符号', emoji: '🔑', limit: 2, seed: 9434765,
    art: [
      '...YYYYYY...',
      '..YzzYYYYY..',
      '.YzWWYYYYYy.',
      'YYzWyyyyYYyy',
      'YYy......yyy',
      'YYy......yyy',
      'YYyy....yyyy',
      '.YYYYyyyyyy.',
      '..yyyyyyyy..',
      '....YYyy....',
      '....YYyyYY..',
      '....YYyyYYY.',
      '....YYyyyy..',
      '....YYyyYY..',
      '....YYyyyyy.',
      '.....yyyy...'
    ]
  },
  {
    levelId: 64, tier: '难', name: '小汽车', theme: '交通', emoji: '🚗', limit: 3, seed: 1911347, heavies: 2,
    art: [
      '....RRRRRRR.....',
      '...RRRRRRRRR....',
      '..RRaaWaaWaRR...',
      '..RaaaWaaaWaRR..',
      '.RRRRRRRRRRRRRR.',
      'YYRRRRRRRRRRRRRR',
      'YYRRRRRRRRRRRRrr',
      'kRRkkKrrrrkkKRRk',
      '..kKkKk..kKkKk..',
      '..kKKKk..kKKKk..',
      '...kkk....kkk...'
    ]
  },
  {
    levelId: 65, tier: '爽', name: '莲花', theme: '植物', emoji: '🪷', limit: 1, seed: 925894365,
    art: [
      '.......pp.......',
      '......pPPp......',
      '.pp..PPPPPP..pp.',
      '.pPP.PPhhPP.PPp.',
      '..PPPhhhhhhPPP..',
      '...PPhhhhhhPP...',
      'pP..PhhhhhhP..Pp',
      'Phhh.PhhhhP.hhhP',
      '.hhhhhPYYPhhhhh.',
      '..gGGGGGGGGGGg..',
      '.gGGGGGGGGGGGGg.',
      'gGGGGGGGGGGGGGGg',
      '.gggggggggggggg.'
    ]
  },
  {
    levelId: 66, tier: '易', name: '闹钟', theme: '日常', emoji: '⏰', limit: 2, seed: 3894171982,
    art: [
      '.YYY........YYY.',
      'YYYYy..kk..yYYYY',
      'YYYyy.kkkk.yyYYY',
      '.yyRRRRRRRRRRyy.',
      '..RRRWWKWWWWRR..',
      '.RRWWWWKWWWWWRR.',
      '.RWWWWWKWWWWWWR.',
      '.RWKWWWKWWWWKWR.',
      '.RWWWWWKKKKWWWR.',
      '.RWWWWWWWWWWWWR.',
      '.RWWWWWWWWWWWWR.',
      '.RRWWWWWKWWWWRR.',
      '..RRRWWWKWWWRR..',
      '...RRRRRRRRRR...',
      '..kk........kk..'
    ]
  },
  {
    levelId: 67, tier: '易', name: '小青蛙', theme: '动物', emoji: '🐸', limit: 2, seed: 1099377,
    art: [
      '..lGG......GGl..',
      '.GWWW......WWWG.',
      'lWWKW......WWKWl',
      'lWWWW......WWWWl',
      '.lGGGGlGGlGGGGg.',
      '.GGGGGGGGGGGGGG.',
      'lGGGGGGGGGGGGGGg',
      'lGPPGGGGGGGGPPGg',
      'GGGGGKGGGGKGGGGg',
      '.GGGGGGKKGGGGGg.',
      '..gGGGCCCCGGGg..',
      '...gGCCCCCCGg...',
      '....gggggggg....'
    ]
  },
  {
    levelId: 68, tier: '中', name: '大蛋糕', theme: '美食', emoji: '🎂', limit: 2, seed: 3148460770, heavies: 2,
    art: [
      '....Y..Y..Y....',
      '....Y..Y..Y....',
      '....R..R..R....',
      '....W..W..W....',
      '...PPPPPPPPP...',
      '...PPPPPPPPP...',
      '...PPCPPPCPP...',
      '...CCCCCCCCC...',
      '.PPPPPPPPPPPPP.',
      '.PPPPPPPPPPPPP.',
      '.PPCCPPCPPCCPP.',
      '.CCCCCCCCCCCCC.',
      '.RRRRRRRRRRRRR.',
      '.CCCCCCCCCCCCC.',
      'nnnnnnnnnnnnnnn'
    ]
  },
  {
    levelId: 69, tier: '难', name: '摩天轮', theme: '建筑', emoji: '🎡', limit: 2, seed: 1147047745,
    art: [
      '......RRR......',
      '....nnRRRnn....',
      '..YYn..n..nYY..',
      '.nYYn..n..nYYn.',
      '.n..nn.n.nn..n.',
      '.n...nnnnn...n.',
      'SSS...nYn...SSS',
      'SSSnnnYYYnnnSSS',
      '.n...kkYkk...n.',
      '.n..nk.n.kn..n.',
      '.n.nkk.n.kkn.n.',
      '..YYk..n..kYY..',
      '..YYnnRRRnnYY..',
      '...kk.RRR.kk...',
      '..kk.......kk..',
      '.kkkkkkkkkkkkk.'
    ]
  },
  {
    levelId: 70, tier: '爽', name: '雪花', theme: '天象', emoji: '❄️', limit: 1, seed: 41534706,
    art: [
      '.......aa.......',
      '.....aaWWaa.....',
      '......aWWa......',
      '..Wa...WW...aW..',
      '.aWSSaSWWSaSSWa.',
      '..aaSSWWWWSSaa..',
      '...aSWWWWWWSa...',
      'aWWaWWWWWWWWaWWa',
      '...aSWWWWWWSa...',
      '..aaSSWWWWSSaa..',
      '.aWSSSSWWSSSSWa.',
      '..Wa...WW...aW..',
      '......aWWa......',
      '.....aaWWaa.....',
      '.......aa.......'
    ]
  },
  {
    levelId: 71, tier: '易', name: '胡萝卜', theme: '植物', emoji: '🥕', limit: 2, seed: 2968080854,
    art: [
      '..ll..gG....',
      '.lllG.lGG.ll',
      '.GGGG.GGlllG',
      '...gGGGGgg..',
      '....gGGg....',
      '..OOOOOOOo..',
      '.OYYOOOOOOo.',
      '.OYOOOOOooo.',
      '.OOOooOOOOo.',
      '..OOOOOOoo..',
      '..OOOOOooo..',
      '...OooOOo...',
      '...OOOOoo...',
      '....OOoo....',
      '....OOo.....',
      '.....o......'
    ]
  },
  {
    levelId: 72, tier: '易', name: '小蜜蜂', theme: '动物', emoji: '🐝', limit: 2, seed: 3431743485, heavies: 1,
    art: [
      '......aaa.......',
      '.....aWWWa.aaa..',
      '.....aWWWaaWWWa.',
      '.b....aWWaaWWWa.',
      '.bb....aWa.aWa..',
      '..b....aa..aa...',
      '.YYY.YYYbbYYbb..',
      'YYWbYYYbbYYbbYY.',
      'YYbbYYYbbYYbbYYb',
      'YYbbYYYbbYYbbYY.',
      '.PPYYYYbbYYbbY..',
      '......ybbYYb....',
      '......b...b.....'
    ]
  },
  {
    levelId: 73, tier: '中', name: '宝石', theme: '符号', emoji: '💎', limit: 2, seed: 1179399,
    art: [
      '...aWWWWWWaaa...',
      '..aWaaaaaaaaSs..',
      '.aWWaSSaaSSaSSs.',
      'aWWWWWWaaaaaaSse',
      'aSaaWaaSSaaSaSSe',
      '.sSaWaaSSaaSaSe.',
      '..sSaaSSSSaSse..',
      '...sSaSWWSaSe...',
      '....sSaSSaSe....',
      '.....sSaaSe.....',
      '......sSSse.....',
      '.......ee.......'
    ]
  },
  {
    levelId: 74, tier: '难', name: '沙漏', theme: '日常', emoji: '⏳', limit: 2, seed: 1127199,
    art: [
      'TBBBBBBBBBBBBBT',
      'bBBaWWWWWWWaBBb',
      '.TBaWaaaaaWaBT.',
      '..BaWWYYYWWaB..',
      '...TaYYYYYaT...',
      '....TaYYYaT....',
      '.....TaYaT.....',
      '......aYa......',
      '......aYa......',
      '....TBaYaT.....',
      '...TBWWYWaT....',
      '...TWWYYYWaT...',
      '.TBaWYYYYYWBT..',
      '.TBaWYYYYYWaBT.',
      'TTBBYYYYYYYYBTT',
      'bBBBBBBBBBBBBBb'
    ]
  },
  {
    levelId: 75, tier: '爽', name: '汉堡', theme: '美食', emoji: '🍔', limit: 1, seed: 625262, bridges: 1,
    art: [
      '....YYOOOOYo....',
      '..YOOOOOOOOOOo..',
      '.YOOOOOOOOOOOOo.',
      'YOOOOOOOOOOOOOOo',
      'YOOOOOOOOOOOOOOo',
      'GGGGGGGGGGGGGGGG',
      'GGRGGRGGGRGGGRGG',
      '.RRRRRRRRRRRRRR.',
      'YYYYYYYYYYYYYYYo',
      'BBBBBYBBBBBYYBBB',
      '.YOOOOOOOOOOOOo.',
      '.OOOOOOOOOOOOOo.',
      '...oooooooooo...'
    ]
  },
  {
    levelId: 76, tier: '易', name: '蝴蝶结', theme: '符号', emoji: '🎀', limit: 2, seed: 2989383178,
    art: [
      '.RRRR......RRRR.',
      'RhhRRRR..RRRRhhR',
      'RhRRRRrccrRRRRhR',
      'RRRRrrrccrrrRRRR',
      'RRRRRRccccRRRRRR',
      'RRRrrrrccrrrrRRR',
      'RRRRRRrccrRRRRRR',
      '.RRRR.rccr.RRRR.',
      '.....RRrrRR.....',
      '....RRr..rRR....',
      '...RRr....rRR...',
      '...R.R....R.R...'
    ]
  },
  {
    levelId: 77, tier: '易', name: '猫头鹰', theme: '动物', emoji: '🦉', limit: 2, seed: 484544302,
    art: [
      '.BB..........BB.',
      '.BBB........BBB.',
      '.BBBBBBBBBBBBBB.',
      'BBYYYYBBBBYYYYBB',
      'BYYKKYYBBYYKKYYB',
      'BYKKWKYBBYKWKKYB',
      'BYKKKKYOOYKKKKYB',
      'BYYKKYYOOYYKKYYB',
      'bBBYYYYBBYYYYBBb',
      '.bbBBBBTTBBBBbb.',
      '.bbBTTTTTTTTBbb.',
      '..bbBTTTTTTBbb..',
      '...bBBTTTTBBb...',
      '....BOOBBOOB....',
      '.bbbbbbbbbbbbbb.'
    ]
  },
  {
    levelId: 78, tier: '中', name: '红枫叶', theme: '植物', emoji: '🍁', limit: 2, seed: 29820216, bridges: 1,
    art: [
      '.......hR.......',
      '......hRRR......',
      '.....hRYYRR.....',
      '..R..hROORR..R..',
      'hRRR.RROORR.RRRh',
      'RROORRROOORRRORr',
      '.RROORRYYOROOOR.',
      '..RROOOOOORORR..',
      '..RRRROYYORRRr..',
      '..RRRRROORRRRR..',
      '..RRRRROORRRRR..',
      '...rrrrBBrrrr...',
      '......BBB.......',
      '.......BB.......',
      '.......BB.......'
    ]
  },
  {
    levelId: 79, tier: '难', name: '潜水艇', theme: '交通', emoji: '🚤', limit: 3, seed: 2308013, bridges: 1,
    art: [
      '.......YYYaa....',
      '.......YY.......',
      '......YYYY......',
      '.....YzzzzY.....',
      '.RR..YYYYYY.....',
      '.RRoYYYYzzzzYY..',
      'oRRYsaaYsaaYsYY.',
      'oRRYsaWYsaWYsaWY',
      '.RRoYYYYYYYYYYYY',
      '.RR..YYYYYYYYoo.',
      '......oooooo....'
    ]
  },
  {
    levelId: 80, tier: '爽', name: '土星', theme: '天象', emoji: '🪐', limit: 1, seed: 3139175111, bridges: 1,
    art: [
      '......OOOO......',
      '....OYYYYYO.....',
      '...OYYYYYYOo..aa',
      '...zzOOOOOOoaaaS',
      '..OOOOOOOOOoo..S',
      '..OOYYYYYYOoo.aS',
      '.aOYYYYYYOOoaaS.',
      'aaOOOOOOOaaaSS..',
      'a..OOooaaaSSo...',
      'SaaaaaaaSSoo....',
      '.SSSSSSSOOo.....',
      '.....oooooo.....'
    ]
  },
  {
    levelId: 81, tier: '易', name: '奶茶杯', theme: '美食', emoji: '🧋', limit: 2, seed: 344181612,
    art: [
      '.......RR.....',
      '.......RR.....',
      '.......RR.....',
      '.....WWRRWW...',
      '...WWWWWWWWWW.',
      '.WWWWWWWWWWWW.',
      '.atttttttttta.',
      '.atttttttttta.',
      '.atttttttttta.',
      '.attKKtttttta.',
      '..atKKttKKta..',
      '..atttttKKta..',
      '..atttKKttta..',
      '..aKKtKKtKKa..',
      '..aKKttttKKa..',
      '..aaaaaaaaaa..'
    ]
  },
  {
    levelId: 82, tier: '易', name: '小刺猬', theme: '动物', emoji: '🦔', limit: 2, seed: 1509719642,
    art: [
      '....T..T..T.....',
      '...TB.TB.TB.T...',
      '..BTBBTBBTBBT...',
      '.BBBTBBTBBTBbb..',
      'BBBBTBBTBBTbCCC.',
      'bBTBBTBBTBbCCKCC',
      'bBTBBTBBTBbCCCCK',
      'bBBBBBBBBbCCCCC.',
      'bbBBBBBBbbCCCP..',
      '.bbbbbbbbbbCC...',
      '..tt......tt....'
    ]
  },
  {
    levelId: 83, tier: '中', name: '魔法帽', theme: '日常', emoji: '🧙', limit: 2, seed: 3606564,
    art: [
      '.........vVV....',
      '........vVVVVu..',
      '.......vVVuuVV..',
      '......vVVV..VV..',
      '......VVVV......',
      '.....vVVVVu.....',
      '.....vVVVVVu....',
      '....vVVVVVVVu...',
      '....VVVVYVVVu...',
      '...vVVYWmWVVV...',
      '...YYYYWmWYYY...',
      '.vvVVVVVVVVVVuu.',
      'vVVVVVVVVVVVVVuu',
      '..mmmmmmmmmmmmm.'
    ]
  },
  {
    levelId: 84, tier: '难', name: '鸟居', theme: '建筑', emoji: '⛩️', limit: 3, seed: 33897995,
    art: [
      'kKKKKKKKKKKKKKKk',
      'hRRRRRRRRRRRRRRR',
      '.rrrrrrrrrrrrrr.',
      '...RR..KK..RR...',
      '.hRRRRRRRRRRRRR.',
      '..hRRr....hRRr..',
      '...RR......RR...',
      '...RR......RR...',
      '...RR......RR...',
      '...RR......RR...',
      '...NN......NN...',
      '..kKKk....kKKk..',
      '.kkkkk....kkkkk.'
    ]
  },
  {
    levelId: 85, tier: '爽', name: '音符', theme: '符号', emoji: '🎵', limit: 1, seed: 40187285,
    art: [
      '.....aaSSSSSSSSa',
      '....aSSsssssssss',
      '....aSaSSSSSSSSs',
      '...aSS.......aSs',
      '...aSS.......aSs',
      '...aSS.......aSs',
      '...aSS.......aSs',
      '...aSS.......SSs',
      '..WWSS......WWSS',
      'aWSSSS.....WWSSS',
      'aSSSSS....WWSSSe',
      'aSSSSs....SSSSse',
      '.eee.......eee..'
    ]
  },
  {
    levelId: 86, tier: '易', name: '玉米', theme: '植物', emoji: '🌽', limit: 2, seed: 1397308103, bridges: 1,
    art: [
      '......yYy......',
      '.....YzYzY.....',
      '.....yYzYy.....',
      '.....YzYzY.....',
      '.....yYzYy.....',
      '.....YzYzY.....',
      '.....yYzYy.....',
      '.....YzYzY.....',
      '.....yYzYy.....',
      '....gYzYzYg....',
      '...gGyYzYyGg...',
      '..gGGgYzYgGGg..',
      '.gGGgGgggGgGGg.',
      'gGGg.gGbGg.gGGg',
      'gGg..gGbGg..gGg',
      'gg....gbg....gg'
    ]
  },
  {
    levelId: 87, tier: '易', name: '小螃蟹', theme: '动物', emoji: '🦀', limit: 2, seed: 35838579,
    art: [
      '.RRR........RRR.',
      'RRWRR......RRWRR',
      'RRRWR......RWRRR',
      '.RRRrr....rrRRR.',
      '..RRR......RRR..',
      '...RRRRRRRRRR...',
      '..RRWWRRRRWWRR..',
      '.RRRKWRRRRKWRRR.',
      'RRRRRRRRRRRRRRRR',
      'ccRRRRWWWWWRRRcc',
      'rrRrrrrrrrrrrRrr',
      'rr.rr.rrrr.rr.rr',
      'rr.rr......rr.rr'
    ]
  },
  {
    levelId: 88, tier: '中', name: '绘本', theme: '日常', emoji: '📖', limit: 2, seed: 2858768048, bridges: 1,
    art: [
      '..WWWW....WWWW..',
      '.WWWWWW..WWWWWW.',
      'sWWWWWWnnWWWWWWs',
      'sWRRWRRnnWkkkkWs',
      'sWRRRRRnnWWWWWWs',
      'sWRRRRRnnWkkkkWs',
      'sWWRRRWnnWWWWWWs',
      'sWWWRWWnnWkkkWWs',
      'sWWWWWWnnWWWWWWs',
      'ssssssssssssssss',
      '..sssssRRsssss..',
      '.......RR.......',
      '.......RR.......'
    ]
  },
  {
    levelId: 89, tier: '难', name: '直升机', theme: '交通', emoji: '🚁', limit: 3, seed: 1523865,
    art: [
      '.NNNNNNkkkNNNNNN',
      '..kkkkkkNkkkkkkk',
      '.......kkk......',
      '......GGGGgg....',
      'N...GGGSWSSSg...',
      'Y...GGGSWSSSG...',
      'NGGGGGGSSSSSGG..',
      'gYYYGGGGGGGGGGg.',
      '.GGGGGGGGGGGGGGg',
      '......gggggggg..',
      '......k....Nk...',
      '...NNNNNNNNNNN..',
      '...kkkkkkkkkkkk.'
    ]
  },
  {
    levelId: 90, tier: '爽', name: '松饼塔', theme: '美食', emoji: '🥞', limit: 1, seed: 3282810128,
    art: [
      '.....TTTTTT.....',
      '...TTTooTTTTT...',
      '..TToozzzzooTT..',
      '.TToooYYYYoooTT.',
      '.CCooooooooooCC.',
      '.TTooTooTooTTTT.',
      '..BoBBBoBooBBB..',
      '.CCoCCCCCooCCCC.',
      '.TTTTTTTToTTTTT.',
      '..BBBBBBBBBBBB..',
      '.CCCCCCCCCCCCCC.',
      '.TTTTTTTTTTTTTT.',
      '..BBBBBBBBBBBB..',
      'WWWWWWWWWWWWWWWW',
      '.WWWWWWWWWWWWWW.'
    ]
  },
  {
    levelId: 91, tier: '易', name: '小雪人', theme: '天象', emoji: '⛄', limit: 2, seed: 1419465, heavies: 2, bridges: 1,
    art: [
      '.....WWW.....',
      '....RRRRR....',
      '...RRRRRRR...',
      '...WWWWWWW...',
      '..WWWWWWWWW..',
      '..WWKWWWKWW..',
      '..WWPWOOPWW..',
      '...WWWWWaa...',
      '..RRRRRRRRR..',
      '..ROORRORRR..',
      'BBWWWWWWRWWBB',
      'B.WWWBWWRW..B',
      '..WWWWWWWa...',
      '..WWWBWWWaa..',
      '...WWWWWaa...',
      '....aaaaa....'
    ]
  },
  {
    levelId: 92, tier: '易', name: '小绵羊', theme: '动物', emoji: '🐑', limit: 2, seed: 2812926655, heavies: 2, bridges: 1,
    art: [
      '.....WWWW.....',
      '...WWWWWWWW...',
      '..WWCCWWCCWW..',
      '.BBKKCCCCKKBB.',
      'BPBKKKCCKKKBPB',
      '.BKKWKKKKWKKB.',
      '.WKKWKKKKWKKW.',
      '.WKPPKKKKPPKW.',
      '..WKKKhhKKKW..',
      '.WCCKKKKKKCCW.',
      '.WCCCCCCCCCCW.',
      '..CCWWCCWWCC..',
      '...KK....KK...',
      '...BB....BB...'
    ]
  },
  {
    levelId: 93, tier: '中', name: '奖杯', theme: '符号', emoji: '🏆', limit: 2, seed: 28906142,
    art: [
      '...zzzYYYYYYo...',
      '.YYWWYYWWYYYYYY.',
      'zo.WWYYzzYYYY.oz',
      'o..zWYYzzYYYo..o',
      '....zYYYYYYo....',
      '.....YYYYYY.....',
      '......YYYY......',
      '......oYYo......',
      '.......YY.......',
      '......YYYY......',
      '....BBBBBBBB....',
      '....BbzYYzbB....',
      '...bbbbbbbbbb...'
    ]
  },
  {
    levelId: 94, tier: '难', name: '玫瑰花', theme: '植物', emoji: '🌹', limit: 3, seed: 31147737,
    art: [
      '...hRR.RRh..',
      '...WRrRRRRR.',
      '..WRrhWRrrRR',
      '.hRRrWRRrrRr',
      '..RRrRRRRrRr',
      '..RRRrrrrRR.',
      '...RRRRRRR..',
      '....lGggl...',
      '.....gGG....',
      '.....gG.....',
      '.GG..gG.....',
      'lGGGggG.....',
      '...gggGgGGg.',
      '.....gG.....',
      '.....gG.....',
      '.....gg.....'
    ]
  },
  {
    levelId: 95, tier: '爽', name: '小电车', theme: '交通', emoji: '🚊', limit: 1, seed: 237817376, heavies: 2, bridges: 1,
    art: [
      '.....kkkkkk.....',
      '......kk........',
      '.......kk.......',
      '......kk........',
      '.RRRRRRRRRRRRRR.',
      '.KaaaKaaKaaKaaaK',
      '.KSSSKSSKSSKSSSK',
      '.KSSSKSSKSSKSSSK',
      '.GGGGGkkGGGGGGYG',
      '.YYYYYkkYYYYYYYY',
      '.GGGGGkkGGGGGGGG',
      '..KKKK....KKKK..',
      '..KkkK....KkkK..',
      '...KK......KK...',
      'kkkkkkkkkkkkkkkk',
      '..K...K...K...K.'
    ]
  },
  {
    levelId: 96, tier: '易', name: '奶酪块', theme: '美食', emoji: '🧀', limit: 2, seed: 1303948795,
    art: [
      '...........zzz..',
      '........zzzzzzzz',
      '.....zzzzzzzzzzy',
      '..zzzzzzzzzzzzyy',
      'YYYYYYYYYYYYYyyy',
      'YooYYYYYYYYYYyyy',
      'YyyYYYYYooYYYyoy',
      'YYYYYYYooooYYyyy',
      'YYYYYYYYyyYYYyyy',
      'YYYYooYYYYYYYyy.',
      'YYYYyyYYYYYYYyyy',
      'YYYYYYY..YYYYyy.'
    ]
  },
  {
    levelId: 97, tier: '易', name: '火烈鸟', theme: '动物', emoji: '🦩', limit: 2, seed: 3933975752,
    art: [
      '...hPPh......',
      '..hPPKPP.....',
      '.WWPPPPPh....',
      '.KW..hPPP....',
      '.K....hPPh...',
      '......hPP....',
      '.....hPP.....',
      '....hPP......',
      '...hPPPPPPPPh',
      '...PPPPppppPp',
      '....PPPPPPPP.',
      '......p.p....',
      '......p.pp...',
      '......pppp...',
      '......p......',
      '.....pp......'
    ]
  },
  {
    levelId: 98, tier: '中', name: '地球仪', theme: '日常', emoji: '🌍', limit: 2, seed: 1316213, heavies: 2, bridges: 1,
    art: [
      '......YY......',
      '....SSGGSSY...',
      '...SSGGllSSY..',
      '..SSSGGlSSSSY.',
      '..SSSSSSSGGSY.',
      '..SSSSSSGllSY.',
      '..SSGGSSGGSSY.',
      '..SGllSSSSSSY.',
      '...SSGSSSSsY..',
      '....SSssSsY...',
      '.....ssYYY....',
      '......YYY.....',
      '......BBB.....',
      '.....BBBBB....',
      '...BBBBBBBBB..',
      '...bbbbbbbbb..'
    ]
  },
  {
    levelId: 99, tier: '难', name: '海上日出', theme: '天象', emoji: '🌅', limit: 2, seed: 1329550,
    art: [
      '..PPPPPPPPPPPP..',
      '.PPPPPPPPPPPPPP.',
      'OOWWOOOOOOOOOOOO',
      'OWWWWOOOOOOWWOOO',
      'OOOOOOOOOOWWWWOO',
      'OOOOOOOOOOOOOOOO',
      'OOOOOOYYYYOOOOOO',
      'OOOOOYYYYYYOOOOO',
      'OOOOYYzzzzYYOOOO',
      'OOOOYYzzzzYYOOOO',
      'sssssYYYYYYsssss',
      'eeesssssssssseee',
      'ssssssYYYYssssss',
      'eeesssssssssseee',
      '.ssssssYYssssss.',
      '..eeeeeeeeeeee..'
    ]
  },
  {
    levelId: 100, tier: '爽', name: '独角兽', theme: '动物', emoji: '🦄', limit: 1, seed: 61670786,
    art: [
      '.YY.............',
      'YYYY....WW......',
      '.YYYW..WWWW.....',
      '..YYWWWWWWWW....',
      '...WWWWWWWWPP...',
      '..WWWWWWWWPPPP..',
      '.WWKWWWWWPPVVVV.',
      'WWPWWWWWPPVVSSSS',
      'WWWWWWWWPVVSSSS.',
      '.nnWWWWWWVVSSYY.',
      '....WWWWWWWWWW..',
      '....WWWWWWWWWWPP',
      '....WWWWWWWWWWVP',
      '....WWnnnnWW..VV',
      '....WW....WW....',
      '....YY....YY....'
    ]
  }
];
