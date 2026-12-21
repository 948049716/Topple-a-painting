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
    levelId: 51, tier: '易', name: '牛油果', theme: '美食', emoji: '🥑', limit: 2, seed: 3369683740,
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
    levelId: 52, tier: '易', name: '小鲸鱼', theme: '动物', emoji: '🐳', limit: 2, seed: 3048892449,
    art: [
      '...aa...aa......',
      '..aWa...aWa.....',
      '....aa.aa.......',
      '.....aaa........',
      '......a.........',
      '....aaaaa.......',
      '.aaSSSSSSS..a..a',
      'aWWSSSSSSSS.aSSS',
      'SSSSSSSSSSS.SSS.',
      'SSWKSSSSSSSSSs..',
      'SSKKSSSSsSSSSs..',
      'SPPSSSSSSsssSs..',
      '.WWWSSSSSSSSs...',
      '..WWWWWWWWss....',
      '....aaaaaa......'
    ]
  },
  {
    levelId: 53, tier: '中', name: '茶壶', theme: '日常', emoji: '🫖', limit: 2, seed: 130461641,
    art: [
      '......YYY......',
      '.....RRRRR.....',
      '...RRRRRRRRR...',
      '....rrrrrrr....',
      'RR..RWWRRRRRrrR',
      'RRRRWWRRRRRr..R',
      '.rRRRRRRRRRRr.R',
      '..rYYYYYYYYYr.R',
      '..RrrRRRRRRrrRR',
      '...RRRRRRRRrrR.',
      '...rRRRRRRRr...',
      '....rrrrrrr....',
      '.....YYYYY.....'
    ]
  },
  {
    levelId: 54, tier: '难', name: '城堡', theme: '建筑', emoji: '🏰', limit: 3, seed: 860459,
    art: [
      '.......bR.......',
      '.......bRR......',
      '..bR..SSSS..bR..',
      '..RR.SSSSSS.RR..',
      '.RRRSSSSSSSSRRR.',
      'RRRRSSSSSSSSRRRR',
      'CCCCTCCCCCCTCCCC',
      '.CbbCTCbbCTCbbC.',
      '.CbbCTCbbCTCbbC.',
      '.CCCCTTCCTTCCCC.',
      '.CCCTTbbbbTTCCC.',
      '.CCCTbbTTbbTCCC.',
      '.CbCTbTTTTbTCbC.',
      '.CbCTbTTTTbTCbC.',
      'GGGGTbTTTTbTGGGG',
      '.GGGTTCCCCTTGGG.'
    ]
  },
  {
    levelId: 55, tier: '爽', name: '紫葡萄', theme: '植物', emoji: '🍇', limit: 1, seed: 1653439849, heavies: 2,
    art: [
      '........gg....',
      '..ll....g.....',
      '.lllGGggg.....',
      '..GGGGGggGGG..',
      '..VVVuuuuGGG..',
      '.vvVVuVVVuuuu.',
      'vWVVuvvVVuvVVu',
      'uVVVuvWVVuvWVV',
      '.uuuuuVVuuVVV.',
      '..uVVVuuuuuu..',
      '..vWVVuvvVVu..',
      '..VVVVuvWVVu..',
      '...VVuuuVVu...',
      '....uvVVuu....',
      '.....vWVV.....',
      '.....uVVu.....'
    ]
  },
  {
    levelId: 56, tier: '易', name: '荷包蛋', theme: '美食', emoji: '🍳', limit: 2, seed: 1524056298,
    art: [
      '....WWWW.......',
      '...WWWWWW..WW..',
      '..WWWWWWWWWWWW.',
      '..WWWYYYYWWWWW.',
      '.WWWYYYYYYWWW..',
      'WWWWYWYYYYyWW..',
      'WWWWYYYYYYyWWn.',
      'WWWWYYYYYyyWWnn',
      '.nWWWyyyyyWWnn.',
      '..nWWWWWWWWnn..',
      '....nnnnWWWn...',
      '........nnn....'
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
      '....TTYYYTTbb...',
      '..TRRTYYYbbTTT..',
      '.RRRRTTTbbTYYYT.',
      '.RRRRTTWWTTYYYT.',
      'TRRTTWWTTTTSSSTb',
      'TTTTTRTTTTSSSSSb',
      'TGGGTTTTTTSSSSSb',
      '.TGGGTTTT..SSSb.',
      '..TGGTTT....Tbb.',
      '...bTTTTT..bbb..',
      '.....bbbbbbbb...'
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
    levelId: 60, tier: '爽', name: '流星', theme: '天象', emoji: '🌠', limit: 1, seed: 3113046376,
    art: [
      '..........zz....',
      '.........zzY....',
      '.........zYYY...',
      '.....OOOYYYYYYYY',
      '...OOOYYYYWWYYYY',
      '.OOORRRYYYYYYYY.',
      'OORRR..YYYYYYY..',
      'ORR....YYYyyYY..',
      'R......YYY..YY..',
      '......YY....YYY.'
    ]
  },
  {
    levelId: 61, tier: '易', name: '饭团', theme: '美食', emoji: '🍙', limit: 2, seed: 1531865477, heavies: 2,
    art: [
      '......WWW......',
      '.....WWWWW.....',
      '....WWWWWWn....',
      '...WWWWWWWWn...',
      '...WWWWWWkWn...',
      '..WWWWWWWWWnn..',
      '.WWkWWWWWWWWnn.',
      '.WWWWKKKKKWWnn.',
      'WWWWWkkKKKWWWnn',
      'WWWWWKkkKKWWWnn',
      'WWWWnKKKKKWWnnn',
      '.nnnnKKKKKnnnn.',
      '..nnnKKKKKnnn..'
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
    levelId: 63, tier: '中', name: '金钥匙', theme: '符号', emoji: '🔑', limit: 2, seed: 723882261,
    art: [
      '..........zzYY..',
      '........zzYYYYy.',
      '........zYYYYYYy',
      '.......zYY...YYy',
      '.......zYY...YYy',
      '.......YYY...YYy',
      '......zYYYYYYYYy',
      '.....zzYYYYYYYy.',
      '....zzYYYyyyyy..',
      '...zzYYy........',
      '..zzYYYYY.......',
      '.zzYY.YYY.......',
      'YYYy..yyy.......',
      'yYYYY...........',
      '..YYY...........',
      '..yyy...........'
    ]
  },
  {
    levelId: 64, tier: '难', name: '小汽车', theme: '交通', emoji: '🚗', limit: 3, seed: 1911347, heavies: 2,
    art: [
      '....RRRRRRR.....',
      '...RWWaaRaaR....',
      '..RWWaaaRWaSR...',
      '..RaaaSSRaaSSR..',
      '.RRRRRRRRRRRRRR.',
      'ccRRRccRRRRRWWYY',
      'ccRKKKRRRRKKKYYY',
      'ccKKKKKccKKKKKcc',
      '..KWWKK..KWWKK..',
      '..KaaKK..KaaKK..',
      '...KKK....KKK...'
    ]
  },
  {
    levelId: 65, tier: '爽', name: '莲花', theme: '植物', emoji: '🪷', limit: 1, seed: 1348092491,
    art: [
      '.......h.......',
      '.......hP......',
      '...P..hPPp..P..',
      '..hPP.hPPp.PPh.',
      '..hPPPhPPpPPPh.',
      '...pPPPPPPPPp..',
      'hPPphPYYYPhppPP',
      'hPPPhYYYYYhPPPP',
      '.pPPPYYYYYPPPp.',
      '..ppPPPPPPPpp..',
      '....ppppppp....',
      '..llGGGgGGGll..',
      '.GGGGGGGGGGGGG.',
      '...ggggggggg...'
    ]
  },
  {
    levelId: 66, tier: '易', name: '闹钟', theme: '日常', emoji: '⏰', limit: 2, seed: 243682654,
    art: [
      '..YYYY....YYYY..',
      '.zYYYy.KK.yYYYz.',
      'zYYYy.KKKK.yYYYz',
      'YyyRRRRRRRRRRyy.',
      '..RRWWWKKWWWRR..',
      '..RWWWWWWWWWWr..',
      '.RRWKWWWWWWKWRr.',
      '.RWWWKWWWWKWWWr.',
      '.RWKWWKWWKWWKWr.',
      '.RWWWWWKKWWWWWr.',
      '.RWWWWWWWWWWWWr.',
      '.RRWWWWWWWWWWrr.',
      '..RRWWWKKWWWrr..',
      '...rRRRRRRRRr...',
      '...KK......KK...',
      '..KK........KK..'
    ]
  },
  {
    levelId: 67, tier: '易', name: '小青蛙', theme: '动物', emoji: '🐸', limit: 2, seed: 3068942154,
    art: [
      '...GG.....GG....',
      '..GWWWG..GWWWG..',
      '..GWKKGGGGWKKG..',
      '..GWKKGGGGWKKG..',
      '.lGGGGGGGGGGGGg.',
      '.GPPGGGGGGGGPPg.',
      '.GGGKGGGGGGKGGg.',
      '..gGGKKKKKKGGg..',
      '.GGgGCCPPCCGgGG.',
      'GGGgGGCCCCGGgGGg',
      'GlGgGGGCCGGGgGlg',
      '.GGg.GG..GG.gGG.',
      '.ggg.GG..GG.ggg.',
      '....GGG..GGG....'
    ]
  },
  {
    levelId: 68, tier: '中', name: '大蛋糕', theme: '美食', emoji: '🎂', limit: 2, seed: 2136198001, heavies: 2,
    art: [
      '........Y.......',
      '.......YYO......',
      '......YWWO......',
      '.......OO.......',
      '......SSWW......',
      '...RR.WWSS.RR...',
      '..RWRRSSWWRWRR..',
      '.WRRccWWWWRRccW.',
      'WWWWWWWWWWWWWWWW',
      'WWWhhWWWWhhWWWhh',
      'hWhOOhWWhOOhWhOO',
      'OOOOOOhhOOOOOOOO',
      'WWWWWWWWWWWWWWWW',
      'RRRRRRRRRRRRRRRR',
      'WWWWWWWWWWWWWWWW',
      '.OOOOOOOOOOOOOO.'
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
    levelId: 72, tier: '易', name: '小蜜蜂', theme: '动物', emoji: '🐝', limit: 2, seed: 1120799124, heavies: 1,
    art: [
      '.....aa.........',
      '....aWWa.aa.....',
      '....aWWaaWWa....',
      '.KK.aWWaaWWa....',
      '..K..aaWWaa.....',
      '..YYYYKKYYK.....',
      '.YWWWYKKYYKKY...',
      '.YWKKYKKYYKKYY..',
      'YYKKKYKKYYKKYYKK',
      'YPPYYYKKYYKKYY..',
      '.YYYYyKKYYKKy...',
      '..yyyKKKyyKy....',
      '....K...K.......'
    ]
  },
  {
    levelId: 73, tier: '中', name: '宝石', theme: '符号', emoji: '💎', limit: 2, seed: 3231989658,
    art: [
      '...aaaaaaaaa...',
      '..WWSSaaaSSvv..',
      '.WWaSSSaSSSvvV.',
      'WWaaSSSSSSSvvVu',
      'aaaSSWWWWWVVVVV',
      '.SaaSSWWWVVVuu.',
      '..SaaSaaaVVuu..',
      '...SaaSavVuu...',
      '....SaSavVu....',
      '.....SSavV.....',
      '......SSV......',
      '.......V.......'
    ]
  },
  {
    levelId: 74, tier: '难', name: '沙漏', theme: '日常', emoji: '⏳', limit: 2, seed: 1881028459,
    art: [
      '.BBBBBBBBBBBBB.',
      'BTTTTTTTTTTTTTB',
      '.BBaaaaaaaaaBB.',
      '.TaWWWWWWWWWaT.',
      '.TaWaaaaaaaSaT.',
      '.T.aYYYYYYYa.T.',
      '.T..aYYYYYa..T.',
      '.T...aYYYa...T.',
      '.T....aYa....T.',
      '.T...aWYWa...T.',
      '.T..aWWYWWa..T.',
      '.T.aWWYYYWWa.T.',
      '.TaWWYYYYYWWaT.',
      '.BBYYYYYYYYYBB.',
      'BTTTTTTTTTTTTTB',
      '.BBBBBBBBBBBBB.'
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
    levelId: 76, tier: '易', name: '蝴蝶结', theme: '符号', emoji: '🎀', limit: 2, seed: 267554248,
    art: [
      '..RR.......RR..',
      '.RhRRR...RRRhR.',
      'RWhRRrRRRrRRhWR',
      'RRRrrRhhhRrrRRR',
      'RRrrrRRRRRrrrRR',
      'rrrRRrRRRrRRrrr',
      '.RRRrrrrrrrRRR.',
      '...rRRr.rRRr...',
      '..RRR.....RRR..',
      '.RRRr.....rRRR.',
      '.R.Rr.....rR.R.',
      '...r.......r...'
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
    levelId: 78, tier: '中', name: '红枫叶', theme: '植物', emoji: '🍁', limit: 2, seed: 3695952563, bridges: 1,
    art: [
      '........R.......',
      '.......hRR......',
      '......hRORr.....',
      '......RRORr.....',
      '..RR..RRORr.RR..',
      '..RROrRRORrORR..',
      'RRRROORROROORRRR',
      '.rRRRROOOORRRRr.',
      '..rrrRROOORRrr..',
      '..RROOryyrOORR..',
      '.RRRrrryyrrrRRR.',
      '.......BB.......',
      '.......BB.......',
      '......BB........',
      '.....BB.........'
    ]
  },
  {
    levelId: 79, tier: '难', name: '潜水艇', theme: '交通', emoji: '🚤', limit: 3, seed: 2308013, bridges: 1,
    art: [
      '.......YYYss....',
      '.......YY.......',
      '......YYoo......',
      '.....zzzzYY.....',
      '.RR..zzYYYY.....',
      '.RRRYYYzzzzYYY..',
      'RRRYYssssYYsssY.',
      'RRRYYsWaasYsWasY',
      '.RRRYsaaasYsaasY',
      '.RR..YssssYsssY.',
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
    levelId: 81, tier: '易', name: '奶茶杯', theme: '美食', emoji: '🧋', limit: 2, seed: 4100119026,
    art: [
      '..........cc.',
      '.........ccc.',
      '.........cc..',
      '....WWWWcc...',
      '..WWhhWWcWW..',
      '..WhhhhhhhW..',
      '.WWWWWWWWWWW.',
      'aaaaaaaaaaaaa',
      '.aWCCCCCCCTa.',
      '.aWCTTTTTTTa.',
      '.aWTTTTTTTTa.',
      '..aKKTTTTTa..',
      '..aKKTTTKKa..',
      '..aTTKKTKKa..',
      '..aTTKKTTTa..',
      '...aaaaaaa...'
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
    levelId: 85, tier: '爽', name: '音符', theme: '符号', emoji: '🎵', limit: 1, seed: 317154102,
    art: [
      '..........SSSS',
      '.....SSSSSaaSS',
      '..SSSaaaSSssss',
      '..SaaSssss..ss',
      '..Ssss......ss',
      '..Ss........ss',
      '..Ss........ss',
      '..Ss.....aaSSs',
      '..Ss....aSSSSs',
      '..Ss....SSSSs.',
      '.aSSs....sss..',
      'aSSSs.........',
      'SSSSs.........',
      '.sss..........'
    ]
  },
  {
    levelId: 86, tier: '易', name: '玉米', theme: '植物', emoji: '🌽', limit: 2, seed: 2205335036, bridges: 1,
    art: [
      '..........zzYy..',
      '........zzYyYYy.',
      '.......zzyYYyYY.',
      '......zzyYYyyYy.',
      '.....zYYyyoYYoy.',
      '....zzYyyYYyYYy.',
      '....zYYyYYooYy..',
      '.l..YYyoYYyYYy..',
      '.llGYYyYYoyyy..l',
      '.lGGGYYyYYyllllG',
      '..llGGYYylllGGg.',
      '..GllGGlllGGGg..',
      '..gGllGlGGGgg...',
      '..gGGGGGggg.....',
      '.ggGGgg.........',
      '.gg.............'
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
    levelId: 88, tier: '中', name: '绘本', theme: '日常', emoji: '📖', limit: 2, seed: 3925078000, bridges: 1,
    art: [
      '..WWWW....WWWW..',
      '.WWWWWW..WWWWWW.',
      'sWWWWWWnnWWWWWWs',
      'sWPPWPPnnWWYWWWs',
      'sWPPPPPnnWYYYWWs',
      'sWWPPPWnnYYYYYYs',
      'sWWWPWWnnSSSSSSs',
      'sWWWWWWnnWSSSSWs',
      'sssssWWnnWWsssss',
      '.SSSSSsRRsSSSSS.',
      '......sRRs......',
      '.......RR.......',
      '.......RR.......',
      '.......R........'
    ]
  },
  {
    levelId: 89, tier: '难', name: '直升机', theme: '交通', emoji: '🚁', limit: 3, seed: 1523865,
    art: [
      '.kkkkkkYYYkkkkkk',
      '..NNNNNkkkkNNNNN',
      '.......kYk......',
      '......SSSSSs....',
      'Y...SSaaWWaas...',
      'Y...SSaWWaaas...',
      'kSSSWaaaaaasss..',
      'YYYssaaaaaaSSss.',
      '.YYYYYSSSSSSSSss',
      '......ssssssss..',
      '......k....kk...',
      '...NNkkkkkkkNN..',
      '...kkkkkkkkkkkk.'
    ]
  },
  {
    levelId: 90, tier: '爽', name: '松饼塔', theme: '美食', emoji: '🥞', limit: 1, seed: 3317626608,
    art: [
      '......YYYY.....',
      '...oooYYYYoo...',
      '..oRRooYYooRR..',
      '.ToRRooooooRRT.',
      '.TooTTTTooTTTT.',
      '.BBooBBBooBBBB.',
      '.CCoCCCCooCCCC.',
      'TTooTTTTTTTTTTT',
      '.BoBBBBBBBBBBB.',
      '.CCCCCCCCCCCCC.',
      'TTTTTTTTTTTTTTT',
      '.BBBBBBBBBBBBB.',
      'WWWWWWWWWWWWWWW',
      '.WWWWWWWWWWWWW.'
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
    levelId: 93, tier: '中', name: '奖杯', theme: '符号', emoji: '🏆', limit: 2, seed: 1757307224,
    art: [
      '...zzzzzzzzz...',
      '.YYYYYYYYYYYYY.',
      'YY.zWYYYYYYy.YY',
      'Y..zWYYzYYYy..Y',
      'YY.zYzzzzzYy.YY',
      '.YYzYYzzzYYyYY.',
      '....zYzYzYy....',
      '.....yYYYy.....',
      '......yYy......',
      '.......Y.......',
      '......yYy......',
      '.....YYYYY.....',
      '....bbbbbbb....',
      '...bBzzzzzBb...',
      '...bBYYYYYBb...',
      '..bbbbbbbbbbb..'
    ]
  },
  {
    levelId: 94, tier: '难', name: '玫瑰花', theme: '植物', emoji: '🌹', limit: 3, seed: 31147737,
    art: [
      '...hRR.RRh..',
      '...hhRrrrRR.',
      '..hhrrRRrrRR',
      '.hRrRRRrrrRR',
      '..RRrrRRRRrr',
      '..RRrRRRrrr.',
      '...rRRRrrr..',
      '....ggGgg...',
      '.....Ggg....',
      '.....Gg.....',
      '.lG..Gg.....',
      'lGGggGg.....',
      '...ggGggGGl.',
      '.....Gg.....',
      '.....gg.....',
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
    levelId: 97, tier: '易', name: '火烈鸟', theme: '动物', emoji: '🦩', limit: 2, seed: 2841012501,
    art: [
      '....PPPPP.......',
      '...PhhhhPP......',
      '..WWPKWPPP......',
      '.WWWPKKPpP......',
      'KKWWPPPppP......',
      'KKK...hhPP......',
      '.K...hhPP.......',
      '....hhPP..hhh...',
      '...hhPPhhhPPPP..',
      '...hPPPhhhPppPPP',
      '....PPPpppppp...',
      '.....p....p.....',
      '.....p..ppp.....',
      '.....p.pp.......',
      '.....p..pp......',
      '....pp..........'
    ]
  },
  {
    levelId: 98, tier: '中', name: '地球仪', theme: '日常', emoji: '🌍', limit: 2, seed: 3377378470, heavies: 2, bridges: 1,
    art: [
      '.........YY.',
      '....aaaa.YY.',
      '...aaGGSSS.Y',
      '..aGGGGSSSSY',
      '.aaGGGGSSSSY',
      '.aSSSSSSGGGY',
      '.SSGGSSGGGGY',
      '.SGGGGSSSGGY',
      '..SSSGGSSSY.',
      '..YSGGSSsYY.',
      '...YSSssYY..',
      '....YYYYY...',
      '......BB....',
      '....BBYYBB..',
      '...BBBBBBBB.',
      '..bbbbbbbbbb'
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
    levelId: 100, tier: '爽', name: '独角兽', theme: '动物', emoji: '🦄', limit: 1, seed: 4190593379,
    art: [
      '...Y............',
      '...YY.....W.....',
      '....YY...WW.....',
      '....YyY.WPW.....',
      '....PPPPWPWW....',
      '...PPPPWWWWPP...',
      '..WPPWWWWWWPPPP.',
      '..WPWWWWWWWWVVV.',
      '.WWWWWKWWWWWVVVV',
      '.WWWWKKWWWWWSSSS',
      'WWWWWWWPPWWWSSS.',
      'PPKWWWWWWWWPPPP.',
      'PPPPWW..WWWVPPP.',
      '.PPP....WWWWVVV.',
      '.......WWWWWVV..',
      '......WWWWWWSS..'
    ]
  }
];
