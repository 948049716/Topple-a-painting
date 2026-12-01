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
    levelId: 51, tier: '易', name: '牛油果', theme: '美食', emoji: '🥑', limit: 2, seed: 754911,
    art: [
      '.......TBlGG...',
      '.......BbgGg...',
      '......gBb.gg...',
      '.....gGGg......',
      '....glzllG.....',
      '....GlzzlGg....',
      '...gGzffzlG....',
      '..gGlfBBBfzGg..',
      '.gGlfBTBBBflGg.',
      'gGlzfWWBBBBzlGg',
      'gGlzfTBBBBBzlGg',
      'gGlzfBBBBBbzlGg',
      'gGlzfBBBBbzlGGg',
      '.gGlzzffzzzGGg.',
      '...GlGzzzlGG...',
      '....ggggggg....'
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
      'SSSSsSSSSSSSSse.',
      'SWWnffSSSSSSs...',
      'fnWWWWfSSSSse...',
      '..nnnnnnnnn.....'
    ]
  },
  {
    levelId: 53, tier: '中', name: '茶壶', theme: '日常', emoji: '🫖', limit: 2, seed: 9170321,
    art: [
      '.......zYz......',
      '......hRRRR.....',
      '......drrrrd....',
      'hh...hRRRRRRc...',
      'hR..hWWRRRRRcrRc',
      '.cc.hWRRRRRRcrRr',
      '..ccWYRRRRRRr.Rr',
      '...hRRRRRRRRr.Rr',
      '...RRRRRRRRRc.Rr',
      '...RRRRRRRRRcrrr',
      '....RRRRRRRcr...',
      '.....rrrrrrrd...',
      '.....oyyyyo.....'
    ]
  },
  {
    levelId: 54, tier: '难', name: '城堡', theme: '建筑', emoji: '🏰', limit: 2, seed: 860459,
    art: [
      '.......KR.......',
      '.......KRR......',
      '..KR..KssK..KR..',
      '..KK.KSSssK.KK..',
      '.KssKKSSSssKssK.',
      'KSSsKKTTTTKKSSsK',
      'KTTTKCCCCCCKTTTK',
      '.KCKKCCYYCCKKCK.',
      '.KCYKCCYYCCKYCK.',
      '.KCKKCCCCCCKKCK.',
      '.KCKKCKKKKCKKCK.',
      '.KCKKCKBBKCKKCK.',
      '.KCTKCKBYKCKTCK.',
      '.KCKKCKBBKCKKCK.',
      'gGGGKCKBBKCKGGGg',
      '.gGGKKKKKKKKGGg.'
    ]
  },
  {
    levelId: 55, tier: '爽', name: '紫葡萄', theme: '植物', emoji: '🍇', limit: 1, seed: 38902425,
    art: [
      '......TBlGG....',
      '......lBbGGg...',
      '....llGGbGgGg..',
      '...lGgG..Bbg...',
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
    levelId: 56, tier: '易', name: '荷包蛋', theme: '美食', emoji: '🍳', limit: 2, seed: 756059,
    art: [
      '.....WWWWWW.....',
      '...WWffffffWW...',
      '..WffffWWffffW..',
      '.WfffffWYYOOffW.',
      'WfffffWYYYYOOOfW',
      'WfffffWYYWYYOOfW',
      'WfffffWYYYYOOOfW',
      '.WfffffWYYOOffW.',
      '..WfffffWWfffW..',
      '..WffffffffffW..',
      '...WWffffffWW...',
      '.....WWffWW.....'
    ]
  },
  {
    levelId: 57, tier: '易', name: '小恐龙', theme: '动物', emoji: '🦕', limit: 2, seed: 28557084,
    art: [
      '............lGGG',
      '...........lGGGg',
      '..........lGGKgg',
      '..........lGhPgg',
      '..........gGGGg.',
      '..........lGG...',
      '.......zY.GGg...',
      '......yOllGGg...',
      '....zYlGGGGGgg..',
      '...yOlGGGGGGGG..',
      '..lGGGGGGGfGGG..',
      '.lGGgGGGfffCCC..',
      'lGg.gGGGfCCfCC..',
      'gG...gGg...gGG..',
      '.....gGg...gGG..',
      '.....fgf...fgg..'
    ]
  },
  {
    levelId: 58, tier: '中', name: '调色盘', theme: '日常', emoji: '🎨', limit: 2, seed: 1241492,
    art: [
      '....BBBBBBBB....',
      '..BBTTTTTTTTBB..',
      '.BTTTRRTTTYYTTB.',
      'BTTTRRRTTYYYYTTB',
      'BTTTTTTGGTTTTTTB',
      'BTTSSSTGGTTVVTTB',
      'BTTSSSTTTTTVVTTB',
      'BTTTTTTTBBTTTTTB',
      'BTTPPTTB..BTTTTB',
      '.BTPPTB....BTTB.',
      '..BTTTBB..BBTB..',
      '...BBBBBBBBBB...'
    ]
  },
  {
    levelId: 59, tier: '难', name: '飞机', theme: '交通', emoji: '✈️', limit: 2, seed: 35399606,
    art: [
      '.......aW.......',
      '.......WW.......',
      '......akka......',
      '......WWWW......',
      '......WSSW......',
      '......WSSW......',
      '...aaSWSSWSaa...',
      '.RaSSSWSSWSSSaR.',
      'cRSSSSWSSWSSSSRc',
      'rs....WSSW....sr',
      '......WSSW......',
      '......WSSW......',
      '......WSSW......',
      '...aaSWSSWSaa...',
      '...SSSWSSWSSS...',
      '...ee..rr..ee...'
    ]
  },
  {
    levelId: 60, tier: '爽', name: '流星', theme: '天象', emoji: '🌠', limit: 1, seed: 39570394,
    art: [
      '..........zY....',
      '..........zYY...',
      '..........YYy...',
      '......zzzYYYYzzz',
      '.....OzYYYWWYYYY',
      '....OYzYYYWWYYy.',
      '...OYYzYYYYYY...',
      '.aSOYOYYYyyYYy..',
      '.WSOOzYY...yYy..',
      'SSsOO.y.....yy..',
      'as..aW..........',
      's...............',
      'a...............'
    ]
  },
  {
    levelId: 61, tier: '易', name: '饭团', theme: '美食', emoji: '🍙', limit: 2, seed: 822744,
    art: [
      '.....fWW........',
      '.....WWW........',
      '....WWfWWf......',
      '...fWWWWWW......',
      '..fWWKWWWWW.....',
      '.fWWWWWWWWWf....',
      '.fWWWWWWWWWW....',
      'fWWKkKKKKkKWnlGR',
      'fWWKkKkKKkKWnGWc',
      '.WWKkKKKKkKWnGcg',
      '..nKKKKKKKKnggg.'
    ]
  },
  {
    levelId: 62, tier: '易', name: '小海龟', theme: '动物', emoji: '🐢', limit: 2, seed: 1819136,
    art: [
      '....lGGGg.......',
      '...lGBBBGg......',
      '..lGTTTTbTg.....',
      '.lGTBTBTbBGg....',
      '.gGbBTTTbbbg.lGG',
      '.GGGGGGGGGggglGK',
      'lGgGgGGGGGgGGGGK',
      '..gGfCCCCCfGGGgg',
      '...GGfffffGGG...',
      '...GG....lGg....',
      '..gGG....gGG....',
      '.gGGg....gGGg...'
    ]
  },
  {
    levelId: 63, tier: '中', name: '金钥匙', theme: '符号', emoji: '🔑', limit: 2, seed: 31389660,
    art: [
      '...KKKKKK...',
      '..KYYYYYYK..',
      '.KYYWWYYYYK.',
      'KYYWKKKKYYyK',
      'KYYK....KyyK',
      'KYYK....KyyK',
      'KYYyKKKKyyyK',
      '.KYYYYyyyyK.',
      '..KKYYYYKK..',
      '....KYYyK...',
      '....KYYyKKK.',
      '....KYYyYYK.',
      '....KYYyKK..',
      '....KYYyKKK.',
      '....KyyyyyK.',
      '.....KKKKK..'
    ]
  },
  {
    levelId: 64, tier: '难', name: '小汽车', theme: '交通', emoji: '🚗', limit: 2, seed: 1911347,
    art: [
      '.....hRRRRc.....',
      '....hWWRRRac....',
      '...hkaWSSWaSc...',
      '..hRaSssSSSssc..',
      '.hWRRRRRRRRRRRc.',
      'hRRRRRRRRRRRRRcc',
      'zYRRRRRRRRRRRccO',
      'nNRRRRRRRRRRRRnN',
      'kkRRRRRRRRRRRRkK',
      '.KKKccccccccKKK.',
      '.KnWn......nWnK.',
      '..nK........Kn..',
      '...k........k...'
    ]
  },
  {
    levelId: 65, tier: '爽', name: '莲花', theme: '植物', emoji: '🪷', limit: 1, seed: 39819447,
    art: [
      '.......hh.......',
      '..h...hPPp...h..',
      '.hP..hPPPPp..Ph.',
      'hPp..hPPPPp..pPh',
      'hPPPrPPPPPPrrPPp',
      '.pPPrPPYYPPrPPp.',
      '..pPprPPPPrrPp..',
      '...rrppPPprrr...',
      '..GGGGggggGGGG..',
      '.lGGGGGGGGGGGGG.',
      'aSgGGGGGGGGGGgSa',
      '...sSggggggSs...'
    ]
  },
  {
    levelId: 66, tier: '易', name: '闹钟', theme: '日常', emoji: '⏰', limit: 2, seed: 14979884,
    art: [
      '.zYY........YYz.',
      'zWYYy......yYYWz',
      'yYYYo..kK..oYYYy',
      '..yyaSSSSSSayy..',
      '..aaSWWWWWWSas..',
      '..SSWWWffWWWSS..',
      '.aSWWKWKKWKWWSs.',
      '.SSWWWWRRWWWWSS.',
      '.sSWWWWWWWWWWss.',
      '.sSWWWWWWWWWWss.',
      '..sSWWWWWWWWSS..',
      '...SSWWWWWWSS...',
      '....sSSSSSSs....',
      '...zeeessseez...',
      '..oyo......oyo..'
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
      'lGhPGGGGGGGGPhGg',
      'GGGGGKGGGGKGGGGg',
      '.GGGGGGKKGGGGGg.',
      '..gGGGfCCfGGGg..',
      '...gGCCCCCCGg...',
      '....gggggggg....'
    ]
  },
  {
    levelId: 68, tier: '中', name: '大蛋糕', theme: '美食', emoji: '🎂', limit: 2, seed: 916103,
    art: [
      '....O...O...O...',
      '....h...h...h...',
      '....RP..RP..R...',
      '...WPPPPPPPPP...',
      '...PpPPPPPPPP...',
      '..hPPPPPPPPPPp..',
      '.hPPPWPPPWPPPWp.',
      '.fCffCfCCfCffCt.',
      'fCCCCCCCCCCCCCCt',
      'fCCRCCCRCCCRCCft',
      'fCCCCCCCCCCCCCWt',
      '.TTTTTTTTTTTTTT.',
      '..bbbbbbbbbbbb..'
    ]
  },
  {
    levelId: 69, tier: '难', name: '摩天轮', theme: '建筑', emoji: '🎡', limit: 2, seed: 1191588,
    art: [
      '....KKRRKK....',
      '..KKRRWWSSKK..',
      '.KPPKYYYYKSSK.',
      'KPPKYYNNYYKSSK',
      'KPKYNNKKNNYKPK',
      'KYYYNKYYKNYYYK',
      'KGGKYNYYNYKYYK',
      'KGGKNNKKNNKYYK',
      '.KGGKYYYYKPPK.',
      '..KKGGSSPPKK..',
      '....KBBBBK....',
      '...KBBKKBBK...',
      '..KBBK..KBBK..',
      '.KBBK....KBBK.',
      'KBBBBBBBBBBBBK',
      '.KKKKKKKKKKKK.'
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
    levelId: 71, tier: '易', name: '胡萝卜', theme: '植物', emoji: '🥕', limit: 2, seed: 10917738,
    art: [
      '..lG....Gl..',
      '.lGgG..lgGl.',
      'lGGGGllGGGGg',
      '...gGGGgG...',
      '..YOOOOOOo..',
      '.YWOOOOOOOo.',
      '.WWOOooOOOO.',
      '.YOOOOOooOO.',
      '.OOOOOOOOOo.',
      '.YOOOOOOOoo.',
      '.YWWOOOooOo.',
      '..YOOOOOoo..',
      '...OOOOOo...',
      '...OOooo....',
      '....OOo.....',
      '.....oo.....'
    ]
  },
  {
    levelId: 72, tier: '易', name: '小蜜蜂', theme: '动物', emoji: '🐝', limit: 2, seed: 2214654,
    art: [
      '.....WW...WWa...',
      '...WWWWWaWWWWa..',
      '..aWWWWWWWWWWW..',
      '..aaSSWWsWWSSa..',
      '...aasSkSSaa....',
      '...WYYKkYYKkYY..',
      '..WYYWKKYYKkYYo.',
      '.zYYYKKKYYKkYYK.',
      'zYYYYYKkYYKkYYkk',
      '.yYYkYKkYYKkYYK.',
      '..yYYYKkYYKkYYo.',
      '...oYYKkYYKkYo..',
      '....oYYYYYYoo...',
      '.....oooooo.....'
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
    levelId: 75, tier: '爽', name: '汉堡', theme: '美食', emoji: '🍔', limit: 1, seed: 625262,
    art: [
      '....YYOOOOYo....',
      '..YOOOOOOOOOOo..',
      '.YOOOOOOOOOOOOo.',
      'YOOOOOOOOOOOOOOo',
      'YOOOOOOOOOOOOOOo',
      'lGlGGlGllGlGGlGg',
      'glRGlRGlGRlGlRGG',
      '.cRRRRcRRRRRRRr.',
      'yYYYYYYYYYyYYYYo',
      'bBBBByBBBBbYyBBb',
      '.YOOOOOOOOOOOOo.',
      '.OOOOOOOOOOOOOo.',
      '...oooooooooo...'
    ]
  },
  {
    levelId: 76, tier: '易', name: '蝴蝶结', theme: '符号', emoji: '🎀', limit: 2, seed: 28613876,
    art: [
      '..hRR......RRh..',
      '.WWRRrr..rrRRWW.',
      'hRRRRcr..rcRRRRh',
      'hRRdRRcYYcRRdRRc',
      'RRRRRczYYzcRRRRr',
      'cRRRRcyYYycRRRRr',
      '.cRRRcrYYrcRRRR.',
      '..drrddddddrrd..',
      '....RRr..rRR....',
      '...hRR....RRh...',
      '...RRc....cRR...',
      '...Rr......rR...'
    ]
  },
  {
    levelId: 77, tier: '易', name: '猫头鹰', theme: '动物', emoji: '🦉', limit: 2, seed: 1036136,
    art: [
      '.TB..........BT.',
      '.TBBBBBBBBBBBBT.',
      '.bBWWBBBBBBWWBb.',
      'TBfWKfBTTBfWKfBT',
      'TBfWKffzzffWKfBT',
      'TBfWWffYYffWWfBT',
      'bBBfffffffBffBBb',
      'BTbBfCfCCfCfBbTB',
      'BBbBfCCTTCCfBbBB',
      '.bbBfCtCCtCfBbb.',
      '..bbBffffffBbb..',
      '...bbBBBBBBbb...',
      '...yY......Yy...'
    ]
  },
  {
    levelId: 78, tier: '中', name: '红枫叶', theme: '植物', emoji: '🍁', limit: 2, seed: 29820216,
    art: [
      '.......hR.......',
      '......hRRc......',
      '.....hRYYRc.....',
      '..R..hROORc..R..',
      'hRRc.cROORc.cRRh',
      'cROORRROOORRRORr',
      '.RROORRYYOROOOR.',
      '..RROOOOOORORR..',
      '..cRRROYYORRRr..',
      '..RRRRROORRRRR..',
      '..RRRRROORRRRR..',
      '...drrrBBrrrd...',
      '......TBb.......',
      '.......Bb.......',
      '.......bb.......'
    ]
  },
  {
    levelId: 79, tier: '难', name: '潜水艇', theme: '交通', emoji: '🚤', limit: 2, seed: 2308013,
    art: [
      '.......YYS......',
      '.......Yy.......',
      '......zYy.......',
      '......WYYY......',
      '..h..zYYYYYYY...',
      '.hR.zWYYYYYYYy..',
      'hRknzYYYYYYYYyo.',
      'cRknYWsSoaSoasSY',
      '.cRcoYYYYYYYYoo.',
      '.....oYYYYYYYo..',
      '.....oooooooo...'
    ]
  },
  {
    levelId: 80, tier: '爽', name: '土星', theme: '天象', emoji: '🪐', limit: 1, seed: 47897636,
    art: [
      '......vVVV......',
      '.....WVVVVu...z.',
      '....vPPPVVuu.zYo',
      '...vWVVVVVuuzY..',
      '...vVVVVVVuzY...',
      '..vVVVVVuzWo....',
      '..vVVVVuzWom....',
      '..uVVVuzWomu....',
      'zYouVVuzYomu....',
      'zYYouuzYomu.....',
      '..ooWYYomu......',
      '...YYo.mm.......',
      '...yo...........'
    ]
  },
  {
    levelId: 81, tier: '易', name: '奶茶杯', theme: '美食', emoji: '🧋', limit: 2, seed: 1286095,
    art: [
      '.........hWp..',
      '........hPP...',
      '.......hPp....',
      '...aaWWPPWa...',
      '..aWWffPffWa..',
      '.aWWffffffWWa.',
      'nWWWWWWWWWWWWn',
      'kNCCCCCCCCCCnk',
      '.fCCCCCCCCCCt.',
      '.fCCChhfCCCCt.',
      '.fCCCrrCCCCCt.',
      '.fWCkCCCkCCkt.',
      '..WCKCCCKCCKt.',
      '..fCCCKCCkKC..',
      '..tCCKCkCCKt..',
      '...tKKtKKKKt..'
    ]
  },
  {
    levelId: 82, tier: '易', name: '小刺猬', theme: '动物', emoji: '🦔', limit: 2, seed: 2937857,
    art: [
      '...TB..TB.......',
      '..TBBTbBBb......',
      '.TBBTbTBBTb.....',
      'TBBTBBbBTBBb....',
      'BBTbBTBTbBbCf...',
      'bBBTBBbBTBbCWK..',
      'bBBbTBTBBTbCfKf.',
      '.bTBTBbTBbCffffK',
      '..bBBBBBbbCfffCK',
      '...bbbbbbbTTTT..',
      '...bbb.....bb...'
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
      '...vVVzWbWVVV...',
      '...zYYYWbWYYY...',
      '.vvVVVVVVVVVVuu.',
      'vVVVVVVVVVVVVVuu',
      '..mmmmmmmmmmmmm.'
    ]
  },
  {
    levelId: 84, tier: '难', name: '鸟居', theme: '建筑', emoji: '⛩️', limit: 2, seed: 33897995,
    art: [
      'kKKKKKKKKKKKKKKk',
      'hRRRRRRRRRRRRRRc',
      '.rrrrrrrrrrrrrr.',
      '...RR..bb..RR...',
      '.hRRRRRRRRRRRRc.',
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
    levelId: 86, tier: '易', name: '玉米', theme: '植物', emoji: '🌽', limit: 2, seed: 2008150,
    art: [
      '......zyY.....',
      '.....zYYyO....',
      '....yOyyOyO...',
      '....zWYWYyO...',
      '....yOyyOyO...',
      '....zYyYyYO...',
      '....zYyyYyO...',
      '..l.yOyyOyOGg.',
      '.lGgzYyyYyOgG.',
      'lGGGyOyyOygGGg',
      'lGGGGgyyOgGGGg',
      '.gGGGGglgGGGg.',
      '..gGGGGgGGGg..',
      '...gGGGgGGg...',
      '.....GGGGg....',
      '......ggg.....'
    ]
  },
  {
    levelId: 87, tier: '易', name: '小螃蟹', theme: '动物', emoji: '🦀', limit: 2, seed: 29088268,
    art: [
      '.KKK........KKK.',
      'KRRRK......KRRRK',
      'KRWWK......KWWcK',
      '.KRRKK....KKRRK.',
      '..KRRK....KRRK..',
      '...KRRKKKKRRK...',
      '..KRRRRRRRRRRK..',
      '.KRWWRRRRRRWWRK.',
      'KRRKWRRRRRRKWRRK',
      'KRRRRRRRRRRRRRRK',
      'KKcRRRRWWWRRRcKK',
      'KrrKrrrrrrrrKrrK',
      'KrrKKccccccKKrrK',
      '.KK..KK..KK..KK.'
    ]
  },
  {
    levelId: 88, tier: '中', name: '绘本', theme: '日常', emoji: '📖', limit: 2, seed: 1248380,
    art: [
      '..WWWW....WWWW..',
      '.WWWWWW..WWWWWW.',
      'BWWWWffttffWWWWB',
      'BWWRWWNCtWaaSWWB',
      'BWWWWWWCtWaaaWWB',
      'BWWWWWWCtWRRaWWB',
      'BWWWWWWCtWfGGWWB',
      'BWNNWWWCtWGggWWB',
      'BWNNNWWCtWWNNWWB',
      'BWffffCCtCffffWB',
      'bTTTTTTRbTTTTTTb',
      'bBBBBBBRcBBBBBBb',
      '.......Rc.......'
    ]
  },
  {
    levelId: 89, tier: '难', name: '直升机', theme: '交通', emoji: '🚁', limit: 2, seed: 1523865,
    art: [
      '.nnNNNNkKkNNNNNn',
      '..kKKKKkNkKKKKKk',
      '.......kKk......',
      '......lGGGgg....',
      'n...lGGaWSSag...',
      'Y...lGGaWSSSG...',
      'nGGGGGGaSsssGG..',
      'gYYYGGGGGGGGGGg.',
      '.GGGGGGGGGGGGGGg',
      '......gggggggg..',
      '......k....Nk...',
      '...nNNNNNNNNNn..',
      '...kkkkkkkkkkkk.'
    ]
  },
  {
    levelId: 90, tier: '爽', name: '松饼塔', theme: '美食', emoji: '🥞', limit: 1, seed: 744047,
    art: [
      '....hRRWWRRh....',
      '...OcRcYYcRcO...',
      '..COOOoYOOOOo...',
      '.fCCOOtCCtOOCCt.',
      '.bBBOoBBBBoOBBb.',
      '.fCCOoCCCCoOTCt.',
      '.fCCCCCCCCCCCCt.',
      '.fCTtCCCCCCTTCt.',
      '.fCCCCCCCCCCCCt.',
      '.bBBBBBBBBBBBBb.',
      '.fCCCCCCCCCCCCt.',
      '.tTTTTTTTTTTTTt.',
      'fnWWWWWWWWWWWWnf'
    ]
  },
  {
    levelId: 91, tier: '易', name: '小雪人', theme: '天象', emoji: '⛄', limit: 2, seed: 1419465,
    art: [
      '...kKKKn....',
      '..cRRRRRr...',
      '.kKKKKKKKk..',
      '.aWWWWWWWa..',
      '.aWWWWWWWn..',
      '.aWPWzOOhn..',
      '.aWWWWWWWn..',
      'hRRRYYYRRRc.',
      'cRRRRRRRRRr.',
      '.aWWWWWWcr..',
      'aWWWWKWWccn.',
      'aWWWWKWWWr..',
      'aWWWWWWWWWnn',
      '.aWWWKWWWn..',
      '.aaWWKWWaa..',
      '..aaaaaaa...'
    ]
  },
  {
    levelId: 92, tier: '易', name: '小绵羊', theme: '动物', emoji: '🐑', limit: 2, seed: 1367265,
    art: [
      '....ffCfffCf....',
      '...ffCfCfCfCf...',
      '..ffCfCfCfCfCf..',
      '.ffCfCfCfCfCfCf.',
      'kKKfCfCfCfCfffCf',
      'kKkKfCfCfCfCfCf.',
      'kKkhCfCfCfCfCfC.',
      'kkkkfCfCfCfCfCf.',
      '..nfCfCfCfCfCnn.',
      '...nfC....fCnn..',
      '...KK......KK...',
      '...kk......kk...'
    ]
  },
  {
    levelId: 93, tier: '中', name: '奖杯', theme: '符号', emoji: '🏆', limit: 2, seed: 28906142,
    art: [
      '...zzzYYYYYYy...',
      '.YYWWYYWWYYYYYY.',
      'zo.WWYYzzYYYY.oz',
      'y..zWYYzzYYYo..y',
      '....zYYYYYYo....',
      '.....YYYYYY.....',
      '......YYYY......',
      '......yYYo......',
      '.......YY.......',
      '......YYYY......',
      '....TBBBBBBT....',
      '....BbzYYzbB....',
      '...bbbbbbbbbb...'
    ]
  },
  {
    levelId: 94, tier: '难', name: '玫瑰花', theme: '植物', emoji: '🌹', limit: 2, seed: 31147737,
    art: [
      '...hRR.RRh..',
      '...WRrRRRRc.',
      '..WRdhWRrdRc',
      '.hRRdWRRrdRr',
      '..cRdRRRRdRr',
      '..cRRddddRR.',
      '...cRRRRRR..',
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
    levelId: 95, tier: '爽', name: '小电车', theme: '交通', emoji: '🚊', limit: 1, seed: 783642,
    art: [
      '.....nnNNnn.....',
      '......k..k......',
      '......SNNS......',
      '.aWSSSSSSSSSSWa.',
      'aSffffffffffffSs',
      'SfkWzkfWzYkkWzYS',
      'SfkYYkfzYOkkzYOS',
      'SfkYYkfYYYkkYYYS',
      'aSSSSSSWWSSSSSSs',
      'sShRRRRRRRRRRcSs',
      '.kKkSSSSSSSSkKk.',
      '.KnKesssssseKnK.',
      'kkkkkkkkkkkkkkkk'
    ]
  },
  {
    levelId: 96, tier: '易', name: '奶酪块', theme: '美食', emoji: '🧀', limit: 2, seed: 10792404,
    art: [
      '..........zY....',
      '.......zzWYYY...',
      '......zWYYYYYY..',
      '....zWYYY....Yy.',
      '..zzYYYYY....YYo',
      '.WYOYYYYYYYYYYYo',
      'YYYoyYYYYYYYYYYo',
      'YYYYYYYYYYYY...o',
      'YYYYYYYYYOBY...o',
      'YYYY..YYYoyYYYYo',
      'YYYy...YYYYYYYYo',
      'oooy...ooooooooo'
    ]
  },
  {
    levelId: 97, tier: '易', name: '火烈鸟', theme: '动物', emoji: '🦩', limit: 2, seed: 30008082,
    art: [
      '.hPPh......',
      'hPPKPP.....',
      'hPPKPW.....',
      'hP...WK....',
      'hP.........',
      'hPP........',
      '.hPP.......',
      '.WPPPPPPP..',
      'hPPhWPPPPpP',
      'hPPWPPPPPPP',
      '.pPPPPPpp..',
      '..rrrrrr...',
      '...hPp.....',
      '...hPp.....',
      '...hPp.....',
      '..pPpp.....'
    ]
  },
  {
    levelId: 98, tier: '中', name: '地球仪', theme: '日常', emoji: '🌍', limit: 2, seed: 1316213,
    art: [
      '.....aWWaa.....',
      '...SSSllSSS....',
      '.aaSlGGGSSSGS..',
      'aWSSlGGGSSGGSzY',
      'aSSSlGGSSSGGSzY',
      'aSSSSSGSSSSSszY',
      'sSSSSSSSlGGSSzY',
      '.SSSSlGSSGGSSYo',
      '..SSlGSSSSSszo.',
      '...SSSSSSsszo..',
      '....eesssszo...',
      '.....zYYYYo....',
      '.....oyYYo.....',
      '.....zYYo......',
      '..TBBBBBBBBT...',
      '.bbbbbbbbbbbb..'
    ]
  },
  {
    levelId: 99, tier: '难', name: '海上日出', theme: '天象', emoji: '🌅', limit: 2, seed: 1329550,
    art: [
      '..VVVVVVVVVVVV..',
      '.VVVVVOOOOOVVVV.',
      'VVWWVOOOOOOOWWVV',
      'OOPPOOOOOOOOWWWO',
      'OOOOOOOOOOPPOOOO',
      'OOOOOYYYYYOOOOOO',
      'OOOOYYYYYYYOOOOO',
      'OOOOYWWWWWYOOOOO',
      'OROOYWWWWWYOOORO',
      'RRRRYWWWWWYRRRRR',
      'eeesOYYYYYOseeee',
      'essssOYYYOssWeee',
      'ssSssseYsessWWss',
      'eesseseYeBWWWBse',
      '.eeSeesssKBBBKe.',
      '..eeeeeeeeeeee..'
    ]
  },
  {
    levelId: 100, tier: '爽', name: '独角兽', theme: '动物', emoji: '🦄', limit: 1, seed: 39049322,
    art: [
      '.KK.............',
      'KYYK....KK......',
      '.KYYK..KWWK.....',
      '..KYYKKWWWWK....',
      '...KKWWWWWWPK...',
      '..KWWWWWWWPPPK..',
      '.KWWKWWWWPPVVK..',
      'KWWPWWWWPPVVSSK.',
      'KWWWWWWWPVVSSSK.',
      '.KKKKWWWWVVSSYK.',
      '....KWWWWWWWWWK.',
      '....KWWWWWWWWPPK',
      '....KWWWWWWWKVPK',
      '....KWWKKKKWWKK.',
      '....KWWK..KWWK..',
      '....KYYK..KYYK..'
    ]
  }
];
