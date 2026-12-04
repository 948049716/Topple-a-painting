# AGENTS.md — 《推出一幅画》项目全量交接与开发规范

> 本文档面向所有接手本仓库的开发者与 AI Coding Agent，确保上下文零丢失、已确认的设计决策不被意外回退，并清晰记录当前线上状态与后续演进路线。

---

## 0. 当前版本状态与多 AI 版本同步红线（必读）

| 项目 | 当前口径 |
| :--- | :--- |
| **当前目标版本** | **`v1.0.0`**（微信小游戏首发版本，**尚未正式上线**） |
| **唯一版本真源** | `package.json`（`"version": "1.0.0"`）↔ `package-lock.json` ↔ `cloudfunctions/gameApi/package.json` ↔ `minigame/src/core/constants.js`（`GAME_VERSION = '1.0.0'`） |
| **当前版本需求文档** | [**`docs/releases/v1.0.0.md`**](docs/releases/v1.0.0.md)（所有 `v1.0.0` 需求、验收勾选项与待办均统一维护在此） |
| **版本修改唯一命令** | `npm run set:version -- <X.Y.Z>`（由 `tools/verify-minigame.mjs` 在 `npm run verify:all` 中强校验四处完全一致） |

> **多 AI 协作铁律**：
> 1. **严禁任何 AI 擅自修改或递增版本号**；在项目负责人明确下达「升级版本至 `X.Y.Z`」指令之前，当前所有需求与修复均归属 `v1.0.0`。
> 2. 接手任何新需求前，先读取 `docs/releases/v1.0.0.md` 对齐范围；完成需求后同步勾选更新该清单。
> 3. `.github/workflows/wx-upload.yml` 会自动读取 `package.json` 主次版本拼装开发版上传号 `<major>.<minor>.<run_number>`，无需手动改动 workflow。

---

## 1. 项目概览与当前版本状态

- **游戏名称**：《推出一幅画》（微信小游戏原生工程，当前共 **100 关**：`1～20` + `21～50` + `51～100`）
- **AppID**：`wx923bf8440b65a1af`（见根目录 `project.config.json` 与 `minigame/project.config.json`，双份配置核心字段由 L4 门禁强校验一致，上传打包自动排除 `minigame/project.config.json`）
- **技术栈**：纯原生 ES Module + Canvas 2D + WebAudio / `InnerAudioContext` + 外置 TypeScript JSDoc 校验（`jsconfig.json` + `types/*.d.ts`，含 `openDataContext`），**零运行时构建依赖**。
- **当前版本与包体状态**：`v1.0.0`（未正式上线，全 100 关纯色亮面 `1×1` 像素画 100% 统一 `≤ 7` 色，画幅 `5×6 ~ 16×16`），主包体积约 `2831 KB`（上限 `4096 KB`，裕量 `> 1260 KB`）+ 独立音频分包 `subpackages/audio_bgm/`（`1094 KB`），已通过四级自动化门禁（含 57 项全量单测、全 100 关紧界证明 / 风格棘轮 0 豁免 / 真源同步 / 跨关去重门禁、四处版本号强一致、双 `project.config.json` 一致、字库 `MISSING_CJK=0` 与 `design/asset_compression_manifest.json` SHA-256 门禁）。
- **CI 与自动发版**：
  - `.github/workflows/ci.yml` —— 对所有 PR 及主干推送全量执行 `npm run verify:all`。
  - `.github/workflows/wx-upload.yml` —— 推送至 `main` 且改动前端/类型/工具或 workflow 时，运行 `npm run verify:all` 并经锁定版本的 `miniprogram-ci` 按 `package.json` 主次版本自动上传新开发版 `<major>.<minor>.<run_number>`。**严禁将任何 `*.key` 密钥提交入库。**

---

## 2. 后端、用户数据、排行与商业化现状

### 2.1 当前架构（本地双备份 + 微信云开发 CloudBase，离线优雅降级）
1. **用户存档（本地双备份 + 跨设备云存档同步 + 防作弊限幅）**
   - 本地实现：`minigame/src/core/save.js` + `minigame/src/platform/wx-adapter.js` —— 使用微信本地 `wx.setStorageSync` 双份备份（`SAVE_KEY_MAIN` / `SAVE_KEY_BAK`）+ CRC32 校验防损坏；`GameEngine` 启动时会自动按已通关记录推进 `highestUnlockedLevel`。
   - 云端实现：`minigame/src/services/cloud-sync.js` + `cloudfunctions/gameApi/`（`login` / `syncSave` / `refreshProfile`）—— 静默以微信 `OPENID` 建档，启动与过关时单调并集合并（服务端强制约束 `levelId ∈ [1, 100]`、`bestChain ≤ 244`、`bestPushes ∈ [1, 10]`，忽略客户端伪造的签到日期与兑换记录）；云端未部署或离线时无缝降级为纯本地存档。
   - **微信开发者工具导入注意**：根目录 `project.config.json` 同时配置了 `miniprogramRoot: "minigame/"` 与 `cloudfunctionRoot: "cloudfunctions/"`，部署云函数时请直接用微信开发者工具打开**仓库根目录**（详见 [`cloudfunctions/README.md`](cloudfunctions/README.md)）；纯前端调试亦可直接打开 `minigame/`（保留 `minigame/project.config.json` 识别 AppID，但通过 `packOptions.ignore` 与 CI `ignores` 不打入上传包）。
2. **排行榜体系（隐私脱敏全服云榜 + 微信好友榜 + 离线标杆兜底）**
   - **通关画师榜 / 最强连锁榜（前 2 切页）**：云开发就绪时调用 `gameApi(getLeaderboard)` 实时拉取全服 Top 50 与玩家全服精确名次（Top 50 之外通过数据库 `countBetterUsers` 实时统计，对外仅返回脱敏玩家 ID `p_<sha256前12位>` 严禁泄露他人原始 `OPENID`；`CloudSyncService` 带加载态防闪现旧数据）；离线或云端未部署时回退至 `minigame/src/core/leaderboard.js` 内置的 10 位标杆画师（`MASTER_BENCHMARKS`，覆盖 `1～100` 关、最高 `202` 连）。
   - **微信好友榜（第 3 切页，微信托管云数据）**：过关时调用 `wx.setUserCloudStorage` 上报 `wxgame_score` / `cleared_count` / `gold_frames` / `best_chain`，由开放数据域 `minigame/openDataContext/index.js` 加载专用轻量图标条 `minigame/assets/open_data_icons.png`（`308×80`，~35 KB）按主域下发的 `totalLevels` 动态绘制。
   - 说明：榜单中最高「`202 连`」指**单次滑动触发的历史最高多米诺连锁倒牌数**（Lv.99「海上日出」单推 202 块；Lv.50「泰迪熊」一推全倒 194 块）。
3. **皮肤解锁与礼包兑换码（严格零诱导分享 + 强制联网服务端核验）**
   - 4 套皮肤解锁口径：「暖木绿呢」默认拥有、「星海小鲸鱼」限时免费直接领取、「粉樱猫猫屋」累计签到 3 天（**严格由云函数 `gameApi(checkIn)` 按北京时间 `UTC+8` 权威校验，严禁离线签到**，离线时提示「签到需要联网，请稍后重试」）、「翠竹熊猫院」**通关第 30 关解锁**（纯玩法进度解锁，**严禁绑定分享/邀请奖励**）。
   - 礼包兑换码：仅通过 `gameApi(redeemCode)` 查询云数据库 `redeem_codes` 集合核验，**无客户端本地兜底，严禁在客户端、云函数源码或仓库文档中硬编码任何兑换码**。
4. **数据统计与流量主广告**
   - 埋点已接微信免费官方 `wx.reportEvent`。
   - **流量主 UV 统计**：发布为微信小游戏**正式版**后，玩家访问会自动计入微信官方「累计独立访客（UV）」门槛，完全不依赖自建服务器。
   - **激励视频广告预留**：3 个广告位（`A1` 失败加 1 推力、`A2` 补提示、`A3` 皮肤试用）已在 `minigame/src/platform/wx-adapter.js` 的 `AD_UNIT_IDS` 与 `minigame/src/core/constants.js` 的 `FeatureFlags.adEnabled` 完整预留。开通流量主拿到 `adunit-xxx` 后，填入 `AD_UNIT_IDS` 并开启开关即可变现（无广告位时自动优雅降级）。

### 2.2 上线前与后续演进待办
1. **首发前必做**：在微信开发者工具中开通云开发，按 [`cloudfunctions/README.md`](cloudfunctions/README.md) 创建 `users`（含复合索引）与按需创建的 `redeem_codes` 集合并部署 `cloudfunctions/gameApi`；如需指定非默认云环境，填入 `minigame/src/core/constants.js` 的 `CLOUD_ENV_ID`。
2. **后续优化与扩关演进**：完整 P0/P1/P2 美术、UI 与玩法优化清单统一维护在 [`docs/OPTIMIZATION_TODO.md`](docs/OPTIMIZATION_TODO.md)；101+ 关与进阶机关（重骨牌、桥牌等）可考虑将关卡包 JSON 托管于云存储按包懒加载，免发版热更。

---

## 3. 已定稿的视觉、布局与音频设计规范（严禁随意回退）

以下设计均已经用户多轮真机实测拍板，后续迭代务必严格遵守：

1. **微信真机顶部安全区避让**
   - 微信真机会在右上角系统胶囊**左侧**动态叠加约 `82px` 宽的「🎮 更多游戏」悬浮胶囊，且该区域**不包含**在 `wx.getMenuButtonBoundingClientRect()` 中。
   - **规则**：选关页与局内页的顶部第一行**严格只占左半屏（`x < 198`）**，右上角完全留空；所有圆形功能钮（排行/皮肤/音效/设置）与推力指示统一放在**第二行**（胶囊底边下移 `>= 10px`）。
   - 悬挂木牌标题（`drawHangingWoodSign`）已支持自动缩放字号，长关名（如 `第14关 · 复古相机`）绝不能溢出木牌边界。
2. **《健康游戏忠告》与适龄提示布局**
   - **启动加载页（`drawSplashScreen`）**：底部居中展示清晰 2 行 32 字《健康游戏忠告》+ 轻量版本号提示。
   - **选关首页 & 局内页面（`drawComplianceFooter`）**：**严禁**放 `8+` 年龄标或健康游戏忠告，底部仅保留居中轻量版本号（`v${GAME_VERSION}`）。
   - **设置与关于弹窗（`drawInfoOverlay`）**：保留完整 `CADPA 8+` 与《健康游戏忠告》说明卡片；底部三按钮（意见反馈 / 隐私指引 / 我知道了）已上提留白，并与原生透明 `wx.createFeedbackButton`、`wx.createUserInfoButton` 坐标严格对齐。
3. **启动加载页构图**
   - 顶部主标题 `推出一幅画` 采用 **3D 浮空圆体字**（**不要加悬挂木板背景**）。
   - 居中为金色画框的「爱心」（第 2 关）主图，四周 6 幅画作自由向外飞出（**不要画任何连接线或拖尾弧线**）。
4. **骨牌、画作与纵向滚动选关画廊视觉**
   - **关卡像素画最终规范（纯色亮面 `1×1` · 阶梯画幅 `5×6 ~ 16×16` + 原版直推）**：
     - 彻底废弃会带来过渡脏色糊感与割裂感的 `4×4` AI 缩图贴图方案（L4 门禁明确禁止打包 `level_art_4x4.png` / `level_art_4x4.json`），全 100 关回归「**1 块骨牌 = 1 颗纯色亮面像素砖**」初心设计（阶梯画幅：开篇教学 `5×6 ~ 10×11`，常规与精品大画 **`14×14 ~ 16×16`**，`MIN_CELL_PX = 18`，`360px` 逻辑屏自适应间隙 `1.5~3px` 零溢出）；**像素画稿本身禁止绘制整圈 `K` 黑外描边**（统一由渲染层 `ensureFusedCache` / `drawMiniArt` 自动勾绘精致细可可轮廓 `#3b2216`，L3 门禁强校验外沿 `K ≤ 40%` 杜绝双层粗黑边）。
     - 局内翻牌通过原生 Retina 矢量 `drawPixelTile` 直接绘制亮面圆角砖块（高光顶边 + 立体底边 + 暖可可描边，支持全 34 色 `ART_PALETTE`，**零 `drawImage` 拉伸模糊**）；过关时通过自适应节奏的对角金色波浪平滑融合成无缝完画（`ensureFusedCache` 同样零 `drawImage` 拉伸）。
     - **辨识度增强（P3，已定稿）与跨 AI 风格统一硬门禁**：完画自动勾绘相邻异色对比度内描边（`art-contour.js`）；融合结束后完画缩入香槟金画框并铺皮肤专属纸面衬底（`drawFramedMasterpiece` / `WIN_MAT_COLORS`，全 4 套皮肤）；局内已倒同色骨牌缝隙连片（`drawSettledBridges`，不改变亮面砖块本体）；未通关标题显示「主题·??」、画廊待完成卡片显示剪影。**所有新增或重绘关卡必须严格遵循 [`docs/specs/art-and-level-style-guide.md`](docs/specs/art-and-level-style-guide.md)**（`level-art-scheme-b-pipeline.md` 已废弃严禁参考），并受 L3 **风格棘轮硬门禁**（`design/level_style_baseline.json`，新增/改绘必须 `≤ 7` 色、浑浊接缝 `≤ 10%`、分岔占比 `≤ 25%`、`Lv.1–50` 禁重骨牌/桥牌）与 **真源同步硬门禁**（`design/levels/*.src.mjs` ↔ `minigame/levels/*.json` 100% 一致）强拦截。
     - **操作保持原版「单指按住直接滑推」零二次确认**（零放大镜、零剧透高亮）：拖拽时高亮按中骨牌外圈 + 2 格初始方向光束 + 避让拇指的悬浮方向箭标，滑回阈值内松手安全取消不耗推力；**4 套皮肤在所有画幅（含 `14×14 ~ 16×16`）下均严格保留各自专属骨牌配色与 AI 徽章贴图**（暖木微圆点+雕花分岔 / 星海新月星+罗盘星 / 粉樱猫爪+猫铃铛 / 翠竹熊猫脸+竹节十字，及 3D 蓝色转向箭头），并在小格尺寸下适当放大徽章占比（`0.84` / `0.90`）确保手机端清晰辨识。
   - **选关画廊（无章节、无左右翻页）**：采用 4 列裁剪视口**纵向自由滚动**，进入游戏默认自动滚动定位至当前未通关进度；底部固定提供「**回到进度**」按钮（滚离进度时高亮橙色），按下立即回到当前未通关进度。
   - **全家福海报**：按 `COLLAGE_MILESTONE_STEP = 20` 自动分套（`1~20画` ～ `81~100画`），每通关对应区间即可独立查看、保存相册与分享。
   - 局内底部「成画进度」条使用 `visualFallenCount` / `progressAnimCount` 与骨牌倒下过程实时缓动同步增长，禁止一推瞬间跳满。
   - 所有星星图标（含标题条、金框统计、排行榜、微信好友榜子域）统一使用 AI 生成的 `icon_star_gold` 贴图（主域通过 `drawRichText`，子域从轻量 `open_data_icons.png` 裁取），严禁裸画文字 `★`。
   - 画廊采用香槟金斜切画框（`card_level_gold`）、暖枫木通关框（`card_level_cleared`）、麻绳封存橡木待解锁框（`card_level_locked` + AI 绘本木铜锁 `icon_lock_wood` + 底部「待解锁」铭牌）、圆角编号徽章与枕状立体胶囊按钮。
5. **统一圆体字库与自动子集化**
   - 全局字体采用开源圆体 **ChillRoundGothic Bold**（寒蝉圆黑体，SIL OFL 协议），打包产物为 `minigame/assets/game_font.ttf`（约 `205 KB`）。
   - **强制规范**：只要修改或新增了 `minigame/` 或 `cloudfunctions/gameApi/core.js` 内的任何中文文案，**必须执行 `npm run build:font`** 重新扫描文字并生成子集字库，确保输出 `MISSING_CJK=0`（并由 `verify:wx` 自动复核）！
6. **背景音乐与日系治愈音效**
   - **BGM**：`minigame/subpackages/audio_bgm/bgm_sunny_atelier.mp3`（独立微信分包 `audio_bgm`，启动静默按需加载、离线优雅降级；《微风画室》，G 大调 72 BPM，56 小节 6 乐章共 **186.7 秒 / 3 分 07 秒**无缝循环，**严禁加入钢琴**；由 `python3 tools/compose-bgm.py` 经 FluidSynth + `FluidR3_GM.sf2` 真实采样乐器轻柔混音合成：尼龙吉他、竖琴、木质马林巴、铝板琴、低音提琴、长笛、大提琴、陶笛与轻弦乐，母带响度约 `-20.7 LUFS`、运行时基础音量 `0.24`）。
   - **游戏音效（日系治愈风格）**：`minigame/src/audio/sound-engine.js`，全套按 G 调五声音阶与 BGM 锁定：
     - `playClack`：毛毡木槌 + 双失谐卡林巴/钢片琴 + 长连（≥3 层）风铃回声（4 套皮肤分别对应暖阳卡林巴 / 樱花马林巴 / 星夜八音盒 / 庭院鹿威竹筒水滴）；
     - `playTap`：动森风「水滴木珠」轻点音；
     - `playUndo`：柔和下行卡林巴双音；
     - `playHint`：上行「萤火风铃」提示音；
     - `playFail`：安抚型「暖云轻叹」落地音；
     - `playWin`：吉卜力绘本风 Gmaj9 竖琴 + 玻璃风铃星芒。

---

## 4. 微信小游戏真机铁律（开发红线）

修改 `minigame/` 代码时，以下约束由 `tools/verify-minigame.mjs` 与 `tests/core.test.mjs` 强制守护：

1. **零浏览器 DOM 全局对象**：`minigame/` 下严禁出现 `window.`、`document.`、`eval`、`new Function`。
2. **微信画布与开放数据域规则**：`wx.createCanvas()` 首次调用必须同步执行作为唯一主屏画布；后续离屏画布统一二次调用 `wx.createCanvas()`，**严禁使用 `wx.createOffscreenCanvas`**（小游戏无此 API）；开放数据域 `sharedCanvas` 的 `width`/`height` **只能由主域修改**（`syncOpenDataCanvasSize`），严禁在 `minigame/openDataContext/index.js` 中覆盖 `canvas.width`/`canvas.height`。
3. **iOS WebAudio 安全**：AudioNode `.connect()` 在 iOS 微信返回 `undefined`，**严禁链式写法** `a.connect(b).connect(c)`，必须逐行连接并包 `try/catch`。
4. **Canvas 2D 性能与兼容**：严禁在 `minigame/` 中使用 `createRadialGradient` 与 `shadowBlur`（已纳入 L4 静态拦截）；`drawImage` 的宽高参数必须严格 `> 0`（防 iOS CoreGraphics 异常）。
5. **合规与安全底线**：所有可选 `wx.*` API 必须先特性检测再调用；相册保存、头像授权与好友榜前必须走 `wx.requirePrivacyAuthorize` 隐私授权；**严禁任何诱导分享**（所有分享仅作纯战绩展示或求助，严禁绑定皮肤/道具/推力等奖励）；**严禁在客户端、云函数源码或仓库文档中硬编码任何兑换码或密钥**（兑换码仅托管于云数据库 `redeem_codes` 集合）。
6. **主包体积、版本一致与素材强制无损压缩**：
   - `minigame/` 主包必须 `<= 4096 KB`（当前约 `2831 KB`，`audio_bgm` 独立分包 `1094 KB` 不占主包，以 `npm run verify:all` 输出为准；禁止将 `bgm_sunny_atelier.mp3` 放回 `minigame/assets/`），且 `package.json`、`package-lock.json`、`cloudfunctions/gameApi/package.json` 与 `GAME_VERSION` 四处版本号必须严格一致，根目录与 `minigame/` 两份 `project.config.json` 核心字段必须一致。
   - **图片素材强制压缩规范（严禁失真）**：所有进入 `minigame/` 的光栅图片素材（`.png` / `.jpg` / `.jpeg` / `.webp`）**必须经过 `npm run compress:assets`（`tools/compress-assets.mjs`）压缩并登记至 `design/asset_compression_manifest.json`** 后方可使用（manifest 存放于 `design/` 不打入小游戏包）；由 `tools/verify-minigame.mjs` 在 `npm run verify:all` 中按 SHA-256 强制校验，未压缩或修改后未重跑压缩的图片会被直接拦截。压缩策略自带防失真保护（PNG 默认无损 `optipng`；仅当 `pngquant` 满足 `RGBA PSNR >= 42 dB`、`maxErr <= 10` 且体积下降 `>= 20%` 时才采用视觉无损；JPEG 采用无损渐进优化或 `PSNR >= 38 dB` 保护，绝不出现色带与模糊）。
   - **动态帧最省 Token 制作规范与全 4 套皮肤定位**：
     - 制作角色或装饰多帧动画时，优先以单张网格精灵表（每张 3×4 共 12 帧：Frame A `design/ui-assets/ai-raw/ai_skin_mascots_sheet.jpg` + Frame B `design/ui-assets/ai-raw/ai_skin_mascots_sheet_b.jpg` + Frame C/D，一次性出图再脚本裁切，每只动物 16 帧、3 只共 48 帧手绘动画），配合 Canvas 2D 弹性物理二次动效与粒子实现 60 FPS 活体交互；主题皮肤顶部的动物与屋檐分离绘制，动物必须按 `1:1` 原始纵横比绘制严禁压扁变形。
     - **默认皮肤「暖木绿呢」定位**：严格遵循 `design/ui-screens/00_style_reference.jpeg` 与 `skin_00_warm_wood.jpg`（收录于 `skins_design_sheet_4in1.jpg`），保持「朴素经典」气质——顶部仅配低矮暖木檐板与蓬松红白条纹波浪遮阳棚（**不放动物萌宠**）、栗木雕花外框配四角微缩黄铜铆钉、鼠尾草绿呢棋盘配低调凹印圆点槽位，既保证绘本质感又与 3 套可解锁的动态萌宠主题皮肤形成清晰梯度。
7. **保护历史原型**：严禁修改 `demo/domino_pixel_demo.html`。
8. **全皮肤兼容性铁律（修改任何功能必检）**：
   - 后续修改任何渲染、棋盘尺寸/布局、交互手势、HUD、特效或音频功能时，**必须全面评估并兼容全部 4 套皮肤**（`warm_wood` 暖木绿呢、`starlight_whale` 星海小鲸鱼、`sakura_cat` 粉樱猫猫屋、`bamboo_panda` 翠竹熊猫院），**严禁为了适配新尺寸/新玩法而覆盖、统一拉平或按尺寸条件禁用任意皮肤的专属资产**。
   - **必检清单**：
     - **骨牌样式与预览一致**：各皮肤的 `normalEmblem` / `splitEmblem` / 3D 转向箭头与柔雾配色在所有画幅下均须完整保留，并与皮肤弹窗预览（`drawSkinDominoPreview`）保持 100% 一致；
     - **框饰、屋檐与动态萌宠布局**：兼容默认皮肤（无动物、红白遮阳棚）与 3 套萌宠皮肤（顶部屋檐 + `mascotGap` 安全留白 + 1:1 比例 16 帧动态萌宠 + 拖拽/撤回/提示/点击联动）；
     - **背景、槽位、粒子与音效**：兼容各自氛围背景、外框材质、`feltBg`、`slotMotif`（圆点/星芒/猫爪/竹节）、`particleColors`、`soundStyle` 与 `playMascotSound`；
     - **自动化守护**：涉及皮肤相关模块改动时，必须同步维护并跑通 `tests/core.test.mjs` 中的全 4 套皮肤回归单测（`DominoCache` 全画幅徽章、`drawBoardFrame` 与氛围层、`Mascot` 物理动画）。

---

## 5. 常用开发、资产构建与验证命令

```bash
# 全量四级验证（每次提交前必跑：L1 tsc + L2 全量单测 + L3 全100关紧界证明与跨关去重门禁 + L4 微信包/版本号/双配置/字库/图片压缩门禁）
npm run verify:all

# 强制压缩所有 minigame/ 光栅图片素材并更新防失真校验清单 design/asset_compression_manifest.json（新增/替换图片后必跑）
npm run compress:assets

# 仅在负责人明确发版时使用：统一同步 4 处版本号（package.json / package-lock.json / cloudfunctions / GAME_VERSION）
npm run set:version -- 1.0.0

# 定向重生成指定关卡（改画/调关唯一推荐命令，保留重骨牌/桥牌/3推与其余关卡；严禁直接运行全量覆盖的 gen:levels）
npm run regen:levels -- --ids=14,33 --dry   # 仅校验不落盘
npm run regen:levels -- --ids=14,33         # 写入关卡 JSON 并打印需回填 src.mjs 的 SEEDS

# 重建全部三张关卡画册总览图（docs/assets/levels_*_art_sheet.png）
npm run render:sheets

# 新增或修改任何中文文案后，自动扫描并重建圆体最小子集字库（确认 MISSING_CJK=0）
npm run build:font

# 本地浏览器实时预览（直连 minigame/src/ 源码，默认绑定 127.0.0.1，支持触控拖拽与滚轮纵向滚动）
npm run preview   # http://127.0.0.1:4173/preview/index.html

# 从 AI 源图重新提取基础 UI 部件、主题皮肤角饰/骨牌部件，以及 48 枚动态萌宠 + 4 张洁净屋檐底图
python3 tools/extract_ai_ui_sprites.py
python3 tools/extract_skin_sprites.py
python3 tools/extract_mascot_sprites.py

# 重新紧凑打包 103 精灵 UI 主图集 + 开放数据域专用图标条 open_data_icons.png，并自动无损压缩同步至 minigame/assets/
node tools/build-ui-spritesheet.mjs

# 重新合成 3 分 07 秒无钢琴治愈 BGM《微风画室》（需本机安装 fluidsynth、fluid-soundfont-gm、ffmpeg）
python3 tools/compose-bgm.py

# 重新导出微信小游戏 1024 / 512 / 144 提审图标
node tools/render-wechat-icon.mjs
```

---

## 6. 关键文件速查表

| 路径 | 职责 |
| :--- | :--- |
| `docs/releases/v1.0.0.md` | 当前 `v1.0.0` 首发版本需求与发版清单（多 AI 共享唯一进度看板） |
| `docs/specs/art-and-level-style-guide.md` | **唯一有效**的像素画与关卡设计风格圣经（含 6 条画风铁律、手感标准、棘轮机制与改关 SOP） |
| `docs/OPTIMIZATION_TODO.md` | 全量 P0 / P1 / P2 / P3 美术、UI、玩法与工程优化 TodoList（逐项勾选追踪） |
| `CLAUDE.md` / `.github/copilot-instructions.md` / `.cursor/rules/project-standards.mdc` | 多 AI 工具自动入口，统一指向 `AGENTS.md` 与《美术与关卡风格圣经》 |
| `design/level_style_baseline.json` & `tools/lib/level-style.mjs` | 风格棘轮基线清单（不打入包，只减不增）与 `src.mjs` ↔ JSON 真源同步校验库 |
| `project.config.json` & `minigame/project.config.json` | 根目录与 `minigame/` 双份微信开发者工具配置（部署云函数请开根目录；上传自动排除后者且 L4 校验一致） |
| `cloudfunctions/gameApi/index.js` & `core.js` | 微信云开发后端云函数（跨设备存档合并、防作弊限幅、强制联网北京时间权威签到、OPENID 脱敏与精确全服榜、`redeem_codes` 纯服务端核验） |
| `cloudfunctions/README.md` | 微信云开发开通、数据库集合（`users` / `redeem_codes`）建表、索引与部署指南 |
| `minigame/src/main.js` | 轻量装配入口（并发加载 `LEVEL_PACK_FILES`、`UIAtlas`、字体、事件编排、连锁快进与主帧循环） |
| `minigame/src/app/action-dispatcher.js` & `input-controller.js` | 表驱动 UI 按钮分发器 + 按压态手势、小格智能吸附、纵向画廊/榜单滚动、启动参数与原生透明按钮坐标同步 |
| `minigame/src/services/cloud-sync.js` | 前端 CloudBase 同步、强制联网权威签到、全服排行榜缓存防闪现、头像缓存与纯服务端兑换码调用 |
| `minigame/src/core/constants.js` | 唯一客户端版本号 `GAME_VERSION`、云开发配置、广告开关与全 4 套皮肤定义（含 Lv.30 通关解锁「翠竹熊猫院」） |
| `minigame/src/core/engine.js` & `simulator.js` | 纯逻辑多米诺连锁推演、状态机、加速精确 BFS 紧界求解器与解锁进度对账 |
| `minigame/src/core/hint.js` | 标准解优先 + 实时残局 BFS 求解提示引擎（含转向牌箭头方向强一致校正） |
| `minigame/src/core/save.js` | 双备份 CRC32 本地存档与跨设备云存档单调合并 |
| `minigame/src/core/leaderboard.js` | 全服云榜/离线标杆榜（100 关 / 202 连）合并排序 + `buildCloudKVData` 微信好友榜托管载荷 |
| `minigame/src/renderer/canvas-renderer.js` | 渲染门面 `CanvasRenderer`（视口缩放、棋盘度量、智能吸附、弹窗弹入动画与五层调度） |
| `minigame/src/renderer/ui-widgets.js`, `board-decor.js`, `board-renderer.js`, `mascot-controller.js` | 绘本按压态 UI 控件、4 套皮肤氛围层/框饰与 `tableCache`、纯色亮面 `1×1` 像素与波浪融合、48 帧动态萌宠物理控制器 |
| `minigame/src/renderer/screens/*.js` & `overlays/*.js` | 启动加载页 / 纵向选关画廊 / 4 套皮肤联动局内 HUD 与排行榜 / 皮肤 / 分套全家福 / 设置弹窗模块 |
| `minigame/src/renderer/ui-atlas.js`, `domino-cache.js`, `particle-pool.js` | 103 精灵主图集、骨牌离屏贴图缓存与 384 槽环形零 GC 粒子对象池（含分岔星爆与转向流光） |
| `minigame/src/audio/sound-engine.js` | 日系治愈风格 WebAudio 音效引擎（含三套皮肤动物交互声效 `playMascotSound`）+ BGM 闪避与前后台生命周期同步 |
| `minigame/src/platform/wx-adapter.js` | 微信小游戏适配层（画布 / 音频 / 云调用 / 分享 / 广告槽位 `AD_UNIT_IDS` / 反馈与资料授权按钮 / 隐私指引） |
| `minigame/openDataContext/index.js` | 微信好友排行榜开放数据域渲染脚本（加载 35 KB 专用 `open_data_icons.png`，支持主域动态下发 `totalLevels` 与 1:1 等比映射） |
| `minigame/levels/levels_*.json` | 全 100 关纯色 `1×1`（`<=16×16`）关卡数据 |
| `design/asset_compression_manifest.json` | 防失真图片压缩 SHA-256 校验清单 |
| `tools/set-version.mjs` & `tools/compress-assets.mjs` | 4 处版本号统一同步脚本 + 防失真图片压缩与清单生成脚本 |
| `tools/lib/font-chars.mjs` & `tools/build-font-subset.mjs` | 共享字库扫描模块（扫描前端 + 关卡 + 云函数文案）与最小子集字库构建 |
| `tools/extract_skin_sprites.py`, `extract_mascot_sprites.py`, `build-ui-spritesheet.mjs` | 皮肤/动态萌宠提取 + 2D 紧凑 103 精灵主图集与开放数据域图标条打包 |
| `tools/generate-levels.mjs` & `tools/lib/level-dedup.mjs` | 确定性离线关卡生成器与跨关 D4 画面/剪影/结构/题材轮换去重引擎 |
| `tools/verify-levels.mjs` & `tools/verify-minigame.mjs` | L3 全 100 关紧界与去重门禁 + L4 微信包/版本号/双配置/字库/压缩清单/纯色 `1×1` 门禁/安全 API 静态门禁 |
| `tests/core.test.mjs` & `tests/cloud.test.mjs` | 全量自动化测试（含实时提示、4 套皮肤氛围与外框、动态萌宠、CloudBase 防作弊/OPENID 脱敏/强制联网签到/精确排名、开放数据域、去重与严格 iOS 微信冒烟测试） |
| `.github/workflows/ci.yml` & `wx-upload.yml` | PR 全量验证 CI + 推送 `main` 时自动验证并经锁定版本 `miniprogram-ci` 上传微信开发版 |
