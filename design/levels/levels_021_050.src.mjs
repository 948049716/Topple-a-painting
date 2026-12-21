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
    levelId: 21, tier: '易', name: '樱桃', theme: '植物', emoji: '🍒', limit: 2, seed: 2263769174,
    art: [
      '..........BllG..',
      '.........BblGGGG',
      '........BBbGGGGG',
      '.......BBb.bB...',
      '......BBb..Bb...',
      '.....BBb....Bb..',
      '..WRRR.....WRR..',
      '.WRRRRR...WRRRR.',
      'WWWRRRRr.WWWRRRR',
      'WRRRRRRrrRRRRRRr',
      'RRRRRRRrrRRRRRRr',
      'RRRRRRRrrRRRRRRr',
      '.RRRRRrrrRRRRRr.',
      '..rrrr....rrrr..'
    ]
  },
  {
    levelId: 22, tier: '易', name: '咖啡杯', theme: '日常', emoji: '☕', limit: 2, seed: 3849821369,
    art: [
      '....n..n..n....',
      '....n..n..n....',
      '...nn.nn.nn....',
      '...n..n..n.....',
      '...n..n..n.....',
      '..WWWWWWWWW....',
      '.WCCBBCBBCCW...',
      '.WCCBBBBBCCW...',
      '.WCCCBBBCCCW...',
      '.SWCCCBCCCWSSS.',
      '.SSWWWWWWWSS.S.',
      '.SSSSSSSSSSS.S.',
      '..SSSSSSSSSSSS.',
      '...SSSSSSSSS...',
      'nnnnnnnnnnnnnnn',
      '.NNNNNNNNNNNNN.'
    ]
  },
  {
    levelId: 23, tier: '中', name: '小狐狸', theme: '动物', emoji: '🦊', limit: 2, seed: 578086,
    art: [
      '.b............b.',
      'bo............ob',
      'oOo..........oOo',
      'OOPO........OPOO',
      'OOPPO......OPPOO',
      'OOPOOOOOOOOOOPOO',
      'OoOOoOOOOOOoOOoO',
      'OOOWKOOOOOOKWOOO',
      'WWOKKOOOOOOKKOWW',
      'WWWWOOOOOOOOWWWW',
      '.WWWWOOOOOOWWWW.',
      '..WWWWOOOOWWWW..',
      '...WWWWKKWWWW...',
      '.....CCCCCC.....'
    ]
  },
  {
    levelId: 24, tier: '难', name: '灯塔', theme: '建筑', emoji: '🗼', limit: 2, seed: 4266623730,
    art: [
      '.......R.......',
      'z....RRRRR....z',
      'zzz..kYYYk..zzz',
      'zzzzzYYYYYzzzzz',
      'zzz..kYYYk..zzz',
      'z...kkkkkkk...z',
      '.....RRRRR.....',
      '.....RRRRR.....',
      '.....WWWWW.....',
      '....WWWWWWW....',
      '....RRRRRRR....',
      '....RRRRRRR....',
      '...WWWWWWWWW...',
      '...WWWWWWWWW...',
      'aaSkkkkkkkkkSaa',
      'SSSSSSSSSSSSSSS'
    ]
  },
  {
    levelId: 25, tier: '爽', name: '西瓜', theme: '美食', emoji: '🍉', limit: 1, seed: 229312,
    art: [
      'hhRRRRRRRRRRRRRR',
      'RRRRRRRRRRRRRRRR',
      'RRRKRRRRRRRRKRRR',
      'GWRRRRRKKRRRRRWG',
      '.WWRRRRRRRRRRWW.',
      '.gWWRKRRRRKRWWg.',
      '..GgWWRKKRWWGG..',
      '...GGWWWWWWGG...',
      '....gGWWWWGg....',
      '.....GGGGGG.....',
      '.......Gg.......'
    ]
  },
  {
    levelId: 26, tier: '易', name: '仙人掌', theme: '植物', emoji: '🌵', limit: 2, seed: 24866787,
    art: [
      '.....PPP.....',
      '....PPYPP....',
      '.....PPP.....',
      '....lGGgg....',
      '....lGGgg....',
      'lG..lGGgg..Gg',
      'lg..lGGgg..Gg',
      'lGg.lGGgg.gGg',
      '.GGllGGGggGG.',
      '...glGGgGg...',
      '....lGGgg....',
      '....gGOgg....',
      '.OOOOOOOOOOO.',
      '..OOOOOOOOO..',
      '..OOOOOOOOO..',
      '...bbbbbbb...'
    ]
  },
  {
    levelId: 27, tier: '易', name: '雨伞', theme: '日常', emoji: '☂️', limit: 2, seed: 1548952,
    art: [
      '.......YY.......',
      '....PPSSSSSPP...',
      '...PPPSSSSSPPP..',
      '..PPPPSWSSSPPPp.',
      '.PWPPPSSSSSPPPp.',
      'PPPPPPpSSSSPPPPp',
      'PPPPPPpSSSSPPPPp',
      '.pPPPppSSSSPPPPp',
      '.pP.....k.....pp',
      '........k.......',
      '........k.......',
      '........k.......',
      '....B...B.......',
      '...BB...B.......',
      '....BBBBB.......'
    ]
  },
  {
    levelId: 28, tier: '中', name: '熊猫', theme: '动物', emoji: '🐼', limit: 2, seed: 448160,
    art: [
      '.KK..........KK.',
      'KKKnnWWWWWWnnKKK',
      'KKKWWWWWWWWWWKKK',
      '.KWWWWWWWWWWWWK.',
      '.WWWKKWWWWKKWWW.',
      'WWWKKKKWWKKKKWWW',
      'WWKKWKKWWKKWKKWW',
      'WWKKKKKWWKKKKKWW',
      'WWKKKKWWWWKKKKWW',
      'WPPWWWWKKWWWWPPW',
      '.WWWWWWppWWWWWW.',
      '..nWWWWWWWWWWn..',
      '...nnWWWWWWnn...',
      '.....nnnnnn.....'
    ]
  },
  {
    levelId: 29, tier: '难', name: '火箭', theme: '交通', emoji: '🚀', limit: 2, seed: 37031143,
    art: [
      '.....RR.....',
      '.....RR.....',
      '....RRRR....',
      '...RRRRRR...',
      '...WWWWWn...',
      '...WkSSkn...',
      '...WkSSkn...',
      '...WWWWWn...',
      '...RRRRRR...',
      '..RWWWWWWR..',
      '.RRWWWWWWRR.',
      'RRRWWnnWWRRR',
      'RR..kkkk..RR',
      '.....YY.....',
      '....OYYO....',
      '.....RO.....'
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
    levelId: 31, tier: '易', name: '纸杯蛋糕', theme: '美食', emoji: '🧁', limit: 2, seed: 3548914408,
    art: [
      '........ggg....',
      '.......gg......',
      '......RRR......',
      '.....RfRRR.....',
      '.....RRRRR.....',
      '....fffPPP.....',
      '...ffPPPPPp....',
      '..fPPPPffffp...',
      '.fPffffPPPPpp..',
      'fffPPPPPffffppp',
      '.pPPffPPffPPpp.',
      '.VVVvVVvVVvVVV.',
      '..VVvVVvVVvVV..',
      '..VVvVVvVVvVV..',
      '...VvVVvVVvV...',
      '...VVVVVVVVV...'
    ]
  },
  {
    levelId: 32, tier: '易', name: '四叶草', theme: '植物', emoji: '🍀', limit: 2, seed: 386111811,
    art: [
      '.....ll.ll.....',
      '....lllGlll....',
      '....lGGGGGl....',
      '....lGGlGGl....',
      '.ll..GGlGG..ll.',
      'llll..GlG..llll',
      'lGGGG.ggg.GGGGl',
      '.GllGGgYgGGllG.',
      'lGGGG.ggg.GGGGl',
      'llll..GlGg.llll',
      '.ll..GGlGGg.ll.',
      '....lGGlGGlg...',
      '....lGGGGGlgg..',
      '....lllGlll.g..',
      '.....ll.ll..gg.',
      '.............g.'
    ]
  },
  {
    levelId: 33, tier: '中', name: '考拉', theme: '动物', emoji: '🐨', limit: 2, seed: 2187195906,
    art: [
      '.W.WW......WW.W.',
      'WWWWWW....WWWWWW',
      'WnnnnNNNNNNnnnnW',
      'WnPPnNNNNNNnPPnW',
      'WnPnNNnnnnNNnPnW',
      '.WnNNnnnnnnNNnW.',
      '..NNnnnnnnnnNN..',
      '..NnWKnnnnKWnN..',
      '..NnKKnnnnKKnN..',
      '.NPPnnnKKnnnPPN.',
      '.NnnnnKWKKnnnnN.',
      '.NNnnWKKKKWnnNN.',
      '..NNnWWKKWWnNN..',
      '...NNnWWWWnNN...'
    ]
  },
  {
    levelId: 34, tier: '难', name: '风车', theme: '建筑', emoji: '🌬️', limit: 3, seed: 2550328719,
    art: [
      'WWWB........BWWW',
      '.WWWB......BWWW.',
      '..WWWB....BWWW..',
      '...WWWBbbBWWW...',
      '....WWWBBWWW....',
      '......TbbT......',
      '......TbbT......',
      '....WWWBBWWW....',
      '...WWWBTTBWWW...',
      '..WWWBTTTTBWWW..',
      '.WWWBTTTTTTBWWW.',
      'WWWBTTTbbTTTBWWW',
      '....TTTbbTTT....',
      '...TTTTbbTTTT...',
      '...TTTTbbTTTT...',
      'GGGGGGGGGGGGGGGG'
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
      'zzYYYYYYYYYYYYYy',
      '..YYYYYYYYYYYYy.',
      '...YYKKYYKKYY...',
      '....YhYYYYhYy...',
      '....YYYYYYYY....',
      '....YYYYYYYYy...',
      '...zYYYYYYYYO...',
      '...zYYY..YYYO...',
      '..zYYy....yYYO..',
      '..zYy......yYO..',
      '.yOy........OO..'
    ]
  },
  {
    levelId: 36, tier: '易', name: '寿司', theme: '美食', emoji: '🍣', limit: 2, seed: 2160252916,
    art: [
      '....OOOOOOOOO...',
      '..OOOCCOKKKOOO..',
      '.OOCCOOOKKKOCCO.',
      'OOCCOOOCKKKCCOOO',
      'OCOOOCCOKKKOOCCO',
      'OOOOCCOOKKKOCCOO',
      'ooOOCOOOKKKCOOoo',
      '.WoooOOOKKKoooW.',
      '.WWWWoooKKKWWWW.',
      '.WWWWWWWKKKWWWn.',
      '..nWWWWWKKKWWn..',
      '...nnnnnkkknn...'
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
    levelId: 38, tier: '中', name: '小章鱼', theme: '动物', emoji: '🐙', limit: 2, seed: 1090691315,
    art: [
      '.....hhhhhh.....',
      '...hhPPPPPPhh...',
      '..hPPPPPPPPPPp..',
      '.hWWPPPPPPPPPPp.',
      '.PPPPPPPPPPPPPp.',
      '.PPPKKPPPPKKPPp.',
      '.PPPKKPPPPKKPPp.',
      '.PRRPPPhhPPPRRp.',
      '..PPPPprrpPPPp..',
      '...PPPPppPPPp...',
      '.PPPPPPPPPPPPPp.',
      'PPhPPpPPPPpPPpPP',
      'Pp.PPp.PPp.PPp.p',
      'Pp.Pp..Pp..Ppp.p',
      '.p.PPh.PPh.hPPp.',
      '....pp..pp......'
    ]
  },
  {
    levelId: 39, tier: '难', name: '吉他', theme: '日常', emoji: '🎸', limit: 3, seed: 2823125,
    art: [
      '...nkbkn...',
      '....bbb....',
      '....kKk....',
      '....bKb....',
      '....bnb....',
      '....bnb....',
      '....bKb....',
      '..OOknkOO..',
      '..OOkCkOO..',
      '..OOCkCOO..',
      '..OOCkCOO..',
      '.OOCCKCCOo.',
      'OOOOKKKOOOo',
      'OOObbbbbOOo',
      '.OOOCCCOOo.',
      '..ooooooo..'
    ]
  },
  {
    levelId: 40, tier: '爽', name: '气球束', theme: '符号', emoji: '🎈', limit: 1, seed: 1043814976,
    art: [
      '......YYY......',
      '.....YWYYY.....',
      '.....YWYYY.....',
      '.RRR.YYYYY.SSS.',
      'RWRRRYYYYYSWSSS',
      'RWRRR.YYY.SWSSS',
      'RRRRR..Y..SSSSS',
      'RRRRR..k..SSSSS',
      '.RRR...k...SSS.',
      '..R....k....S..',
      '..kk...k...kk..',
      '...kkk.k.kkk...',
      '.....kkkkk.....',
      '......kkk......',
      '......P.P......'
    ]
  },
  {
    levelId: 41, tier: '易', name: '披萨', theme: '美食', emoji: '🍕', limit: 2, seed: 687078,
    art: [
      '.TTTTTTTTTTTTTT.',
      'TOOOTTTTTTTTOOTT',
      'tttttttttttttttt',
      '.RRRRYYYYYGGYYR.',
      '.RRRRYYYYYGGYYR.',
      '..YRYYYYYYRRRY..',
      '..YYYYYYYYRRyy..',
      '..YYGYYYYYYYyy..',
      '...YGYYYYYYyy...',
      '...YYYYYRRRyy...',
      '....YYYYRRRy....',
      '.....YYYYYy.....',
      '.....YYYYyy.....',
      '......YYyy......',
      '.......Yy.......',
      '.......ty.......'
    ]
  },
  {
    levelId: 42, tier: '易', name: '郁金香', theme: '植物', emoji: '🌷', limit: 2, seed: 38056505,
    art: [
      'hR..hR..RR',
      'hRrrRRrrRR',
      'hRRrRRrrRr',
      'hRRrhRrrRr',
      'hRRrRRrrRr',
      'hRRrRRrrRr',
      'RRRRRRRRRr',
      '.RRRRRRRr.',
      '..rrrrrr..',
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
      '...WhW...WhW...',
      '...WPW...WPW...',
      '...WPW...WPW...',
      '...WPW...WPW...',
      '...WhW...WhW...',
      '..WWWWWWWWWWW..',
      '.WWWWWWWWWWWWW.',
      'WWWWWWWWWWWWWWW',
      'WWWKKWWWWWKKWWW',
      'WWWKKWWWWWKKWWW',
      'WPPWWWWKWWWWPPW',
      '.WWWWWWPWWWWWW.',
      '..nWWWWWWWWWn..',
      '...nnWWWWWnn...',
      '....Wn...nW....'
    ]
  },
  {
    levelId: 44, tier: '难', name: '耳机', theme: '日常', emoji: '🎧', limit: 3, seed: 35854921,
    art: [
      '.....NNNNNN.....',
      '....kKKKKKKk....',
      '...kKk....kKk...',
      '..kK........Kk..',
      '.kNK........KNk.',
      '.NNN........NNN.',
      'kKKk........kKKk',
      'kRWKk......kKWWk',
      'kWRRK......KRWRk',
      'kRRRK......KRRRk',
      'kRRkK......KRRRk',
      'kRrrK......KRRrk',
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
      '..NNkNkNNNNWWaN.',
      '.NNkNNNNNNNkNNkk',
      '.NkNNNNNNkNkNkNk',
      'NNkkNNNNkkkNkkNk',
      'gGgGgGgGgGgGgGgG',
      'lllglllglllglllg',
      'gGGGgGGGgGGGgGGG',
      'gGGggGGggGGggGGg'
    ]
  },
  {
    levelId: 46, tier: '易', name: '礼物盒', theme: '符号', emoji: '🎁', limit: 2, seed: 622689,
    art: [
      '.zYYo....oYYz.',
      'zWYYYo..oYYYWz',
      'oY..YYzzYY..Yo',
      '.oYYYoYYoYYYo.',
      '.oooozYYzoooo.',
      '.WRRRzYYzRRRR.',
      '.WRRRzYYzRRRR.',
      '.rrrroYYrrrrr.',
      '.YYYYzYYzYYYo.',
      '.oYYYoYYoYYYo.',
      '.WRRRzYYzRRRR.',
      '.WRRRzYYzRRRR.',
      '.RRRRzYYzRRRr.',
      '.RRRRzYYzRRRr.',
      '.RRRRrYYrRRRr.',
      '.rrrroYYorrrr.'
    ]
  },
  {
    levelId: 47, tier: '易', name: '小金鱼', theme: '动物', emoji: '🐠', limit: 2, seed: 484546638,
    art: [
      '....RRoo........',
      '...RooOOO.......',
      '..OYYYYOOo...oRR',
      '.OYYOOOOOOo.oORR',
      'OOWWWOOOOOOooOR.',
      'OOWKKOOoYYOOoR..',
      'OOWKKOOooYYOoR..',
      '.OOOOYYOoooOoOR.',
      '..OYYYYYYYo.oORR',
      '...OOYYYoo...oRR',
      '.....ooRR.......',
      '......RR........'
    ]
  },
  {
    levelId: 48, tier: '中', name: '台灯', theme: '日常', emoji: '💡', limit: 2, seed: 1090697143,
    art: [
      '......BB......',
      '...pppppppp...',
      '...PPPPPPPP...',
      '..PPPPPPPPPP..',
      '..PPPPPPPPPP..',
      '.PPPPPPPPPPPP.',
      '.PPPPPPPPPPPP.',
      'pppppppppppppp',
      '.....zBBz.k...',
      '......BB..k...',
      '......BB..Y...',
      '......BB......',
      '......BB......',
      '.....bbbb.....',
      '...bbbbbbbb...',
      '..bbbbbbbbbb..'
    ]
  },
  {
    levelId: 49, tier: '难', name: '椰树岛', theme: '天象', emoji: '🏝️', limit: 3, seed: 30613109,
    art: [
      '...GG......GG...',
      '..GGGGg..gGGGG..',
      '.GGGGGg..gGGGGG.',
      'GGGGGGGBgGGGGGGG',
      'g...gGgBBgGg...g',
      '.....gbbbBg.....',
      '.......BBb......',
      '.......Bb.......',
      '.......bb.......',
      '......BbB.......',
      '.....TBbB.......',
      '...YYYYYYYYY....',
      'SSSYYYYYYYYYYSSS',
      'SSSTTTTTTTTTTSSS',
      'SSSSSSSSSSSSSSSS'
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
      '..bBBCCKKCCBBb..',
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
