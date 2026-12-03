// @ts-check
/**
 * 《推出一幅画》第 21～50 关像素画源稿（1×1 纯色亮面像素画源稿，5×6～16×16 阶梯画幅）。
 *
 * - 每块骨牌严格对应 1 颗纯色亮面像素（零 AI 缩图糊感、零 2×2 拆块），
 *   调色板字符见 `minigame/src/core/constants.js` 的 `ART_PALETTE`（`.` 为空格）。
 * - `types` 与 `sol` 由离线轨道生成器产出，并经 L3 `npm run verify:levels` 紧界证明与跨关去重验收。
 *
 * @type {{ levelId: number; tier: '易' | '中' | '难' | '爽'; name: string; theme: string; emoji: string; limit: number; seed?: number; art: string[] }[]}
 */
export const LEVEL_SOURCES = [
  {
    levelId: 21, tier: '易', name: '樱桃', theme: '植物', emoji: '🍒', limit: 2, seed: 4024873,
    art: [
      '..........BllG..',
      '.........BblGGgG',
      '........TBbgGGgG',
      '.......TBb.bB...',
      '......TBb..Bb...',
      '.....TBb....Bb..',
      '..hRRc.....hRR..',
      '.hRRRRc...hRRRc.',
      'hWWRRRcr.hWWRRRc',
      'hRRRRRcrdRRRRRRr',
      'RRRRRRcrdRRRRRRr',
      'RRRRRccrdRRRRRcr',
      '.ccRRcrddRcRRcr.',
      '..rrrr....rrrr..'
    ]
  },
  {
    levelId: 22, tier: '易', name: '咖啡杯', theme: '日常', emoji: '☕', limit: 2, seed: 1416730,
    art: [
      '......fW.......',
      '......WW.......',
      '.......WW......',
      '......Wf.......',
      '.....Wf........',
      '.ffffffffff....',
      '.fWbBWWWbWWfT..',
      '.fbBBWWfBbCfTT.',
      '.fWCCCCCCCCt.Tt',
      '.fWCCCCCCCCt.Tt',
      '.fWCCCCCCCCt.Tt',
      '.fCCCCCCCCCttt.',
      '..CCCCCCCCCtt..',
      '...CCCCCCt.....',
      'nWWWWWWWWWWW...',
      '.kNNNNNNNNNk...'
    ]
  },
  {
    levelId: 23, tier: '中', name: '小狐狸', theme: '动物', emoji: '🦊', limit: 2, seed: 578086,
    art: [
      '.b............b.',
      'bO............Ob',
      'OOO..........OOO',
      'OOPO........OPOO',
      'OOPhO......OhPOO',
      'OOOOOOOOOOOYOOOO',
      'OOOWKOOOOOOOWKOO',
      'OOOKKOOOOOOOKKOO',
      'WWOOOOOOOOOOOOWW',
      'fWWWWOOOOOOWWWWT',
      '.fWWWWOOOOWWWWf.',
      '..WWWWWKKWWWWW..',
      '...WWWWkkWWWW...',
      '.....CCCCCC.....'
    ]
  },
  {
    levelId: 24, tier: '难', name: '灯塔', theme: '建筑', emoji: '🗼', limit: 2, seed: 1050182,
    art: [
      '.....kkk.....',
      '....kKKKk....',
      '...kzWWWzk...',
      '.zzkzWWWzkzz.',
      '..YkKKKKKkY..',
      '....NNNNN....',
      '....hRRRr....',
      '....Wfffn....',
      '....Wfkfn....',
      '....RRRRc....',
      '....fffff....',
      '...RffkffR...',
      '..RRRBBBRRR..',
      'aWSSsBBBsSSWa',
      'SSaSsSSSsSaSS',
      'eeeSSSSSSSeee'
    ]
  },
  {
    levelId: 25, tier: '爽', name: '西瓜', theme: '美食', emoji: '🍉', limit: 1, seed: 229312,
    art: [
      'hhRRRRRRRRRRRRcc',
      'RRRRRRRRRRRRRRRc',
      'RRRKRRRRRRRRKRRc',
      'GWRRRRRKKRRRRRWG',
      '.WWRRRRRRRRRRWW.',
      '.gWWRKRRRRKRWWg.',
      '..lgWWRKKRWWGl..',
      '...GGWWWWWWGG...',
      '....gGWWWWGg....',
      '.....GGGGGG.....',
      '.......Gg.......'
    ]
  },
  {
    levelId: 26, tier: '易', name: '仙人掌', theme: '植物', emoji: '🌵', limit: 2, seed: 24866787,
    art: [
      '.....hPh.....',
      '....hPYPp....',
      '.....pPp.....',
      '....lGGgg....',
      '....lGGgg....',
      'lG..lGGgg..Gg',
      'lg..lGGgg..Gg',
      'lGg.lGGgg.gGg',
      '.GGllGGGggGG.',
      '...glGGgGg...',
      '....lGGgg....',
      '....gGOgg....',
      '.OOOOOOOOOOo.',
      '..oOOOOOOOo..',
      '..oOOOOOOOo..',
      '...bbbbbbb...'
    ]
  },
  {
    levelId: 27, tier: '易', name: '雨伞', theme: '日常', emoji: '☂️', limit: 2, seed: 1548952,
    art: [
      '.......YY.......',
      '....hPaSSSaPh...',
      '...hPPaSSSaPPh..',
      '..hPPPaWSSaPPPp.',
      '.hWPPPaSSSaPPPp.',
      'hPPPPPpSSSsPPPPp',
      'hPPPPPpSSSsPPPPp',
      '.pPPPppSSSsPPPPp',
      '.pP.....k.....pp',
      '........k.......',
      '........k.......',
      '........k.......',
      '....B...B.......',
      '...TB...B.......',
      '....bbbbb.......'
    ]
  },
  {
    levelId: 28, tier: '中', name: '熊猫', theme: '动物', emoji: '🐼', limit: 2, seed: 448160,
    art: [
      '.KK..........KK.',
      'KKKWWWWWWWWWWKKK',
      'KKWWWWWWWWWWWWKK',
      '.kWWWWWWWWWWWWk.',
      '.WWWWWWWWWWWWWW.',
      'WWWWKKWWWWKKWWWW',
      'WWWKWKWWWWKWKWWW',
      'WWWKKKWWWWKKKWWW',
      'WWhPKKWWWWKKhPWW',
      'WWWWWWWKKWWWWWWW',
      '.WWWWWWKKWWWWWW.',
      '..WWWWWkkWWWWW..',
      '...WWWWWWWWWW...',
      '.....nffffn.....'
    ]
  },
  {
    levelId: 29, tier: '难', name: '火箭', theme: '交通', emoji: '🚀', limit: 2, seed: 37031143,
    art: [
      '.....hR.....',
      '.....Rc.....',
      '....RRRc....',
      '...cRRRrr...',
      '...Wffffn...',
      '...WkaSkn...',
      '...WkSSkn...',
      '...Wffffn...',
      '...hRRRcr...',
      '..hWWffWWr..',
      '.hRWWffWWRr.',
      'hRRWWnnWWRRr',
      'cR..kKKk..Rr',
      '.....YY.....',
      '....OzzO....',
      '.....Ro.....'
    ]
  },
  {
    levelId: 30, tier: '爽', name: '太阳', theme: '天象', emoji: '☀️', limit: 1, seed: 51376659,
    art: [
      '.......zz.......',
      '.......YY.......',
      '.......OY.......',
      '..zY..zYYz..Yz..',
      '..zY.zYYYYz.Yz..',
      '...OzYYYYYYzO...',
      '...zYYKYYKYYz...',
      'zYYzYhPYYPhYzYYz',
      'oYOOYYYooYYYOOYo',
      '...OYYYYYYYYO...',
      '...YOOYYYYOOY...',
      '..YY..oOOo..YY..',
      '..oo...oo...oo..',
      '.......YY.......',
      '.......YO.......',
      '.......oo.......'
    ]
  },
  {
    levelId: 31, tier: '易', name: '纸杯蛋糕', theme: '美食', emoji: '🧁', limit: 2, seed: 1078004,
    art: [
      '......hBG......',
      '......WRc......',
      '......cRr......',
      '...hhPPPPPpp...',
      '..hWWPPPPPPPp..',
      '.hPPPPPPPPPPPp.',
      'hPPPPPPPPPPPPP.',
      'hPYPPWPPPPPPPp.',
      'hPPPPPPPPPPPPpf',
      'fWPWWPWWPWWPWWf',
      '...CTTCTTCTT...',
      '...CtTCtTCtT...',
      '...CtTCtTCtT...',
      '....CTtTTtT....',
      '....CTtTTtT....',
      '.....tBttB.....'
    ]
  },
  {
    levelId: 32, tier: '易', name: '四叶草', theme: '植物', emoji: '🍀', limit: 2, seed: 37267765,
    art: [
      '..llG....llG..',
      '.lWGG....GGWg.',
      'lGGGGG..GGGGGg',
      'lGGlGGggGGlGGg',
      '.GGGGGggGGGGg.',
      '..GGGGggGGGg..',
      '...ggGYYGgg...',
      '....gGyyGg....',
      '..gggGggGggg..',
      '.lWGGGgglGGGg.',
      'lGGGGGggGGGGGg',
      'lGGGGGGGGGGGGg',
      '.GGGG.Gg.GGGg.',
      '..gG..Gg..Gg..',
      '......Gg......',
      '.......gg.....'
    ]
  },
  {
    levelId: 33, tier: '中', name: '考拉', theme: '动物', emoji: '🐨', limit: 2, seed: 2187195906,
    art: [
      '.W.WW......WW.W.',
      'WWWWWW....WWWWWW',
      'WWnnnNNNNNNnnnWW',
      'WnnnnNNNNNNnnnnW',
      'WWnnNNNNNNNNnnWW',
      '.WWNNNNNNNNNNWW.',
      '..NNNNNNNNNNNN..',
      '..NNKNNNNNNKNN..',
      '..NNKNNKKNNKNN..',
      '.NNNNNKWKKNNNNN.',
      '.PPNNNKKKKNNNPP.',
      '.NNNNNKKKKNNNNN.',
      '..NNNNNKKNNNNN..',
      '...NNnnnnnnNN...'
    ]
  },
  {
    levelId: 34, tier: '难', name: '风车', theme: '建筑', emoji: '🌬️', limit: 2, seed: 1118015,
    art: [
      '.......WW.......',
      '.......WW.......',
      '.......ff.......',
      '.......ff.......',
      '.......WW.......',
      'BBBBBBBRRBBBBBBB',
      'WWffWWBYYBffWWff',
      '......BRRB......',
      '......RRRR......',
      '.....CTWWTC.....',
      '.....CTaSTC.....',
      '.....CTTTTC.....',
      '.....CTBBTC.....',
      '...fCCTBBTCCt...',
      '...fCTTBBTTCt...',
      'gGGGGGgbbgGGGGGg'
    ]
  },
  {
    levelId: 35, tier: '爽', name: '星星', theme: '符号', emoji: '⭐', limit: 1, seed: 37382568,
    art: [
      '.......zz.......',
      '.......zY.......',
      '......zYYy......',
      '......zYYy......',
      '.zzzzzzYYYzzzzz.',
      'zWYYYYYYYYYYYYYy',
      '..YYYYYYYYYYYYy.',
      '...YYKKYYKKYY...',
      '....YhYYYYhYy...',
      '....YYYYYYYY....',
      '....YYYYYYYYy...',
      '...zYYYYYYYYO...',
      '...zYYY..YYYO...',
      '..zYYy....yYYO..',
      '..zYy......yYO..',
      '.yOy........oo..'
    ]
  },
  {
    levelId: 36, tier: '易', name: '寿司', theme: '美食', emoji: '🍣', limit: 2, seed: 833446547,
    art: [
      '....OOOOOOOO....',
      '..OOOOOOOWWOOO..',
      '.OOWWOOOWWOOOWW.',
      'OOWWOOOWWOOOWWOO',
      'OWWOOOWWOOOWWOOO',
      'oOOOOWWOOOWWOOOo',
      '.oooooooooooooo.',
      '..WWWWWWWWWWWn..',
      '..WWWWWWWWWWWn..',
      '..WWWWWWWWWWnn..',
      '..nWWWWWWWWnnn..',
      '...nnnnnnnnnn...'
    ]
  },
  {
    levelId: 37, tier: '易', name: '弯月', theme: '天象', emoji: '🌙', limit: 2, seed: 16034925,
    art: [
      '.......zzYYY....',
      '......YYYYY.....',
      '...zWYYYy.......',
      '..zWYYYy........',
      '..WYYYy.........',
      '..YYYY....W.....',
      '..YYYY...WWWz...',
      '..YYYY...zWz....',
      '..YYYYy...W.....',
      '...YYYYY..z.....',
      '....YYYYYYYY....',
      '..vvVYYYYYYYy...',
      '.vvVVVyYYYyyvv..',
      'vvWWVVVvVVVvWWvu',
      '.VVVVVVVVVVVVuV.',
      '..uuuuuuuuuuuu..'
    ]
  },
  {
    levelId: 38, tier: '中', name: '小章鱼', theme: '动物', emoji: '🐙', limit: 2, seed: 1040289,
    art: [
      '.....hPPPPh.....',
      '....hWPPPPPp....',
      '...hWPPPPPPPp...',
      '..hPPPPPPPPPPp..',
      '..PPPPPPPPPPPP..',
      '..PPKKPPPPWKPP..',
      '..PPPPPPPPPPPP..',
      '..PPPPPppPPPPP..',
      '..PPPPPPPPPPPp..',
      '..PPPPPPPPPPPpp.',
      'hPPPPPPPPPPPPPPp',
      'hPP..pPppPp..PPp',
      'pP...hP..Ph..hPp',
      'pP...pP...PPhPPp',
      'ph...........Ppp',
      '.pp..........pp.'
    ]
  },
  {
    levelId: 39, tier: '难', name: '吉他', theme: '日常', emoji: '🎸', limit: 2, seed: 2823125,
    art: [
      '...nkBkn...',
      '....bBb....',
      '....kKk....',
      '....bKB....',
      '....bnB....',
      '....bnB....',
      '....bKB....',
      '..OOknkOO..',
      '..OOkCkOO..',
      '..OOCkCOO..',
      '..OOCkCOO..',
      '.YOCfKfCOo.',
      'YOOOKKKOOOo',
      'YOObbbbbOOo',
      '.OOOWWWOOo.',
      '..ooooooo..'
    ]
  },
  {
    levelId: 40, tier: '爽', name: '气球束', theme: '符号', emoji: '🎈', limit: 1, seed: 39202556,
    art: [
      '......hPh......',
      '..hR.hPPPp.aS..',
      '.hRRrhPPPPaaSS.',
      'hWRRrPPPPPaWSSs',
      'RRRRrPPPPPSSSSs',
      'RRRRcPPPPPSSSSe',
      'RRRccPPPPpSSSse',
      '.RRccrPPppSSSs.',
      '.cRcr.rpp.sSse.',
      '...rr..p..ss...',
      '....k..k..k....',
      '.......k.......',
      '......kkk......',
      '......YoY......',
      '.......Y.......'
    ]
  },
  {
    levelId: 41, tier: '易', name: '披萨', theme: '美食', emoji: '🍕', limit: 2, seed: 687078,
    art: [
      '.CTTTTTTTTTTTTC.',
      'COOOTTTTTTTTOOCC',
      'tBtttBBBBBBttttt',
      '.chhRYYzYYGgYYc.',
      '.cRcRYYYYYggYYc.',
      '..YcYYYYYYRRcY..',
      '..YYYYYYYYcRyy..',
      '..YYlYYYYYYYyy..',
      '...YGYYYYzYyy...',
      '...YYYYYhRRyy...',
      '....YYYYccRy....',
      '.....YYYYYy.....',
      '.....YYzYyy.....',
      '......YYyy......',
      '.......Yy.......',
      '.......oy.......'
    ]
  },
  {
    levelId: 42, tier: '易', name: '郁金香', theme: '植物', emoji: '🌷', limit: 2, seed: 38056505,
    art: [
      'hR..hR..RR',
      'hRrrRRrrRR',
      'hRcrRRrrRr',
      'hRcrWRrrRr',
      'hRcrRRrrRr',
      'hRcrRRrrRr',
      'cRcRRRccRr',
      '.ccRRRRcr.',
      '..drrrrd..',
      '....Gg....',
      'l...Gg...l',
      'lG..Gg..Gg',
      'lGGgGggGGg',
      '.lGGGGGGg.',
      '..gGGGGg..',
      '...gggg...'
    ]
  },
  {
    levelId: 43, tier: '中', name: '小兔子', theme: '动物', emoji: '🐰', limit: 2, seed: 582678,
    art: [
      '...WWW...WWW...',
      '...WWW...WWW...',
      '...WhW...WPW...',
      '...WPW...WPW...',
      '...WWW...WWW...',
      '...WWW...WWW...',
      '..WWWWWWWWWWW..',
      '.WWWWWWWWWWWWW.',
      'WWWWKWWWWWWKWWW',
      'WWWWWWWPWWWWWWW',
      'WWhPWWWpWWWhPWW',
      'WWWWWWnknWWWWWW',
      '.nWWWWWWWWWWWn.',
      '..nWWfffffWWn..',
      '...nWWWWWWWn...',
      '....fn...nf....'
    ]
  },
  {
    levelId: 44, tier: '难', name: '耳机', theme: '日常', emoji: '🎧', limit: 2, seed: 35854921,
    art: [
      '.....nNNNNn.....',
      '....kKKKKKKk....',
      '...kKk....kKk...',
      '..kK........Kk..',
      '.kNK........KNk.',
      '.nNn........nNn.',
      'kKKk........kKKk',
      'kRWKk......kKWWk',
      'kWRcK......KRWck',
      'kRRcK......KRRck',
      'kRckK......KRcck',
      'kcrrK......Kccrk',
      'kKrKk......kKrKk',
      '.kKk........kKk.',
      '..kk........kk..'
    ]
  },
  {
    levelId: 45, tier: '爽', name: '雪山', theme: '天象', emoji: '🏔️', limit: 1, seed: 597150,
    art: [
      '......Wa........',
      '.....WWaa.......',
      '....WWWWaW......',
      '...WWaWWWaW.W...',
      '...aaaaaaaa.Waa.',
      '..nNkNkNnNNWWaN.',
      '.nNkNNNNnNNkNNkk',
      '.NkNNNNNNkNkNkNk',
      'nNkkNNNNkkkNkkNk',
      'gGgGgGgGgGgGgGgG',
      'lllglllglllglllg',
      'gGGGgGGGgGGGgGGG',
      'gGGggGGggGGggGGg'
    ]
  },
  {
    levelId: 46, tier: '易', name: '礼物盒', theme: '符号', emoji: '🎁', limit: 2, seed: 622689,
    art: [
      '.zYYy....yYYz.',
      'zWYYYy..yYYYWz',
      'yY..YYzzYY..Yy',
      '.oYYYoYYoYYYo.',
      '.oooozYYzoooo.',
      '.hRRRzYYzRRRc.',
      '.hRRRzYYzRRRc.',
      '.drrroYYrrrrd.',
      '.YYYYzYYzYYYy.',
      '.oYYYoYYoYYYo.',
      '.hRRRzYYzRRRc.',
      '.hRRRzYYzRRRc.',
      '.RRRRzYYzRRRr.',
      '.RRRRzYYzRRRr.',
      '.cRRRrYYrRRRr.',
      '.rrrroYYorrrr.'
    ]
  },
  {
    levelId: 47, tier: '易', name: '小金鱼', theme: '动物', emoji: '🐠', limit: 2, seed: 9221373,
    art: [
      '......hYO.......',
      '.....hYYYo......',
      '....hOOOOO......',
      '..hYOOOOOOo...hY',
      '.hWOOOOYOOOO..YO',
      'hOKKOOOOYOOOOhYO',
      'hOOOOOOOYOOYOYO.',
      '.OOffOOOYOOooYo.',
      '...oOffOOOoo.hOo',
      '.....hYOo.....Yo',
      '.....oOO.......o',
      '......oo........'
    ]
  },
  {
    levelId: 48, tier: '中', name: '台灯', theme: '日常', emoji: '💡', limit: 2, seed: 2732335377,
    art: [
      '.....yyyy.....',
      '....zYYYYy....',
      '...zYYYYYYy...',
      '..zYYYYYYYYy..',
      '.zYYYYYYYYYYy.',
      'zYYYYYYYYYYYYy',
      'oooooooooooooo',
      '.....WWWW..B..',
      '......WW...B..',
      '......BB...o..',
      '......BB......',
      '......BB......',
      '......BB......',
      '....BBBBBB....',
      '..BBBBBBBBBB..',
      '..bbbbbbbbbb..'
    ]
  },
  {
    levelId: 49, tier: '难', name: '椰树岛', theme: '天象', emoji: '🏝️', limit: 2, seed: 30613109,
    art: [
      '...lG......Gl...',
      '..lGGGg..gGGGl..',
      '.lGGGGg..gGGGGl.',
      'lGGGGGGBgGGGGGGl',
      'g...gGgBBgGg...g',
      '.....gbbbBg.....',
      '.......BBb......',
      '.......Bb.......',
      '.......bb.......',
      '......BbB.......',
      '.....TBbB.......',
      '...zzzYYYYYy....',
      'aSsYYYYYYYYYysSa',
      'SSSTTTTTTTTTtSSS',
      'SeeSSSSSSSSSSeeS'
    ]
  },
  {
    levelId: 50, tier: '爽', name: '泰迪熊', theme: '符号', emoji: '🧸', limit: 1, seed: 35302044,
    art: [
      '..BB........BB..',
      '.TCBB......BBCT.',
      'TCCBB......BBCCT',
      'TBBBBTTTTTTBBBBT',
      '.bBBBBBBBBBBBBb.',
      '.bBBWBBBBBBKBBb.',
      '.bBBKBBBBBBKBBb.',
      '.bBBBBCKKCBBBBb.',
      '..bBBfCKKCfBBb..',
      '..bBBbCCCCbBBb..',
      '...bbBTTTTBbb...',
      '.TBBBRRRRRRBBBT.',
      'TBBBBBTTTTBBBBBT',
      'TBbBBBTTTTBBBbBT',
      '.bBBCBbBBbBCBBb.',
      '..bbb......bbb..'
    ]
  }
];
