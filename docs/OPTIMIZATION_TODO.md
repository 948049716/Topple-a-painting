# 《推出一幅画》美术、UI 与玩法优化 TodoList

> 本文档系统记录《推出一幅画》在 **玩法与关卡、美术与演出、UI 设计与交互、包体与工程** 四个维度的优化清单，按 **P0 → P1 → P2** 分阶段推进。
> - 每完成一项优化并经自动化验证通过后，需立即将对应条目勾选为 `[x]`，并补充关键改动与验收记录。
> - 版本号遵循 `AGENTS.md` 红线：在项目负责人明确指令升级版本前，当前所有优化均归属 `v1.0.0`，严禁擅自修改版本号。
> - 全部视觉/交互/音频改动均须严格遵守 **全 4 套皮肤兼容铁律**（`warm_wood` / `starlight_whale` / `sakura_cat` / `bamboo_panda`）及微信小游戏真机红线（零 `shadowBlur` / 零 `createRadialGradient` / 零 `MISSING_CJK` / 图片压缩 SHA-256 校验）。

---

## P0 — 首发前立竿见影（高体感收益 · 优先落地）

- [x] **P0-1｜智能实时残局提示求解 & 撤销引导高亮**
  - **目标**：升级 `minigame/src/core/hint.js` 与 `engine.js`。在保持标准解 `sol` 优先匹配（含转向牌方向强一致）的前提下，当玩家走出等效分支或互换先后顺序偏离 `sol` 时，利用高速模拟器在剩余推力内实时求出一组可行解；仅当残局确实无解时返回 `OFF_PATH`（不扣提示次数），并在局内底部高亮脉冲提示「撤销」按钮。
  - **涉及文件**：`minigame/src/core/hint.js`、`minigame/src/core/engine.js`、`minigame/src/main.js`、`minigame/src/renderer/canvas-renderer.js`、`minigame/src/renderer/screens/play-hud.js`、`tests/core.test.mjs`
  - **已完成**：新增零 GC 残局回退求解器 `solveResidualHint()`（在剩余推力预算内快速搜索可行解，且严格保持转向牌方向一致与 E07 真正死局 `OFF_PATH` 不扣次）；`HINT_OFF_PATH` 触发底部「撤销」按钮金色脉冲引导环（`triggerUndoGuide`）与提示音，单测覆盖验证通过。

- [x] **P0-2｜按钮物理按压态（Pressed State）与弹窗/胜负面板弹性过渡**
  - **目标**：将普通 UI 按钮触发由 `pointerDown` 改为 `pointerDown` 按下下沉（下移 + 压扁立体底唇 + 微缩）+ `pointerUp` 仍在热区内触发，消除僵硬硬点与误触；为全屏弹窗（排行/皮肤/全家福/设置）及局内胜利/失败面板增加 ~190ms 弹性缩放弹入与暗幕淡入过渡（原生透明微信反馈/头像按钮坐标保持稳态零偏移）。
  - **涉及文件**：`minigame/src/app/input-controller.js`、`minigame/src/renderer/canvas-renderer.js`、`minigame/src/renderer/ui-widgets.js`、`minigame/src/renderer/screens/gallery-screen.js`、`minigame/src/renderer/screens/play-hud.js`、`tests/core.test.mjs`
  - **已完成**：`input-controller.js` 落地普通按钮与卡片按压态（滑出 10px 热区松手取消），`ui-widgets.js` / `gallery-screen.js` 实现立体木钮/胶囊钮/画廊卡片下沉压唇与微缩回弹，`canvas-renderer.js` + `play-hud.js` 落地弹窗 BackOut 弹入（暗幕淡入 + 卡片缩放）与胜负面板上滑淡入（含首帧可读底值 `alpha >= 0.22`），单测与截图验收通过。

- [x] **P0-3｜粒子池环形升级、牌型差异化连倒火花、开局波浪立牌 & 高连击分级演出**
  - **目标**：
    1. 将 `ParticlePool` 扩容至 `384` 并升级为环形覆写，杜绝 >85 连后半程粒子哑火；新增四芒星与柔光圆点粒子形状；
    2. 分岔牌（`+`）倒下爆发金色十字星火花，转向牌（`^>v<`）倒下沿新方向发射天蓝流光点，普通牌保持皮肤柔尘；
    3. 补齐 `80+` / `130+` 高连击赞美横幅档位，优化横幅位置避免遮挡首行骨牌与萌宠；
    4. 新增新关加载时的轻量对角波浪立牌入场动效（~300ms，随时可被滑推打断，零阻塞）。
  - **涉及文件**：`minigame/src/renderer/particle-pool.js`、`minigame/src/renderer/canvas-renderer.js`、`minigame/src/renderer/board-renderer.js`、`minigame/src/renderer/screens/play-hud.js`、`tests/core.test.mjs`
  - **已完成**：`ParticlePool(384)` 环形覆写 + `spawnSplitBurst()` / `spawnTurnSpark()` 差异化特效落地；开局对角波浪立牌入场（零阻塞随时打断）；5 档连击横幅（`12+ 漂亮！` / `25+ 太爽了！` / `40+ 超级连锁！` / `80+ 超强连锁！` / `130+ 绝美大连锁！`，高档配金星贴图并避开萌宠与首行骨牌），`MISSING_CJK=0` 且单测通过。

- [x] **P0-4｜全 4 套皮肤沉浸感升级（氛围背景层 + 飘落微粒 + 局内面板外框联动 + 高密度读盘优化）**
  - **目标**：
    1. 保留共享童话夜景底图，在其上叠加 4 套皮肤各自专属的低透明度氛围调色滤层 + 极轻量程序化环境飘落微粒（暖木金尘 / 星海星芒 / 粉樱花瓣 / 翠竹竹叶萤光），零新增位图、零 `shadowBlur`/`createRadialGradient`；
    2. `drawBoardFrame` 支持传入 `innerBgOverride` 时仍保留当前皮肤的外框材质（蜜枫木 / 蓝金镶边 / 翡翠竹节 / 暖栗木），让局内底部成画进度卡、胜利/失败面板与当前装备皮肤和谐统一；
    3. `14×14 ~ 16×16` 紧凑网格下完整保留全部 4 套皮肤专属 AI 骨牌徽章，将普通牌徽章透明度柔和调至 `0.78`，让蓝色转向箭头与琥珀分岔牌一眼浮出桌面，减轻读盘疲劳。
  - **涉及文件**：`minigame/src/renderer/board-decor.js`、`minigame/src/renderer/canvas-renderer.js`、`minigame/src/renderer/screens/play-hud.js`、`minigame/src/renderer/domino-cache.js`、`tests/core.test.mjs`
  - **已完成**：零位图程序化 `drawSkinAmbientBackdrop()` + 4 套皮肤联动纸面/外框（进度卡、胜利面板、失败面板）+ 紧凑格普通牌 `0.78` 柔化（完整保留 4 套皮肤专属 AI 徽章）均已落地，并通过全 4 套皮肤离线实绘 QA 与自动化回归测试。

- [x] **P0-5｜`14×14 ~ 16×16` 小格智能吸附、转向牌按住即预览 & 连锁播放点击加速**
  - **目标**（严格保持原版单指直推、零二次确认）：
    1. 按下落在空格、已倒牌或边角时，在紧邻半径内自动吸附最近站立骨牌，显著降低 19px 小格误触；
    2. 按住强制转向牌瞬间即预览其固定推出方向箭标与 2 格方向光束（无需先滑够阈值才见预览，轻点依然保持 E01/E02 直接按箭头推倒）；
    3. 连锁倒牌播放中点击棋盘可将剩余波次加速至 `~2.4×`，兼顾治愈观赏与重玩效率。
  - **涉及文件**：`minigame/src/renderer/canvas-renderer.js`、`minigame/src/app/input-controller.js`、`minigame/src/renderer/board-renderer.js`、`minigame/src/main.js`、`tests/core.test.mjs`
  - **已完成**：`hitTestStandingCell()` 精确命中优先 + `0.45 × step` 边缘吸附；`drawSwipePreview()` 按住转向牌瞬间高亮天蓝固定方向箭标与 2 格预判光束；`speedUpCascade()` 连锁中轻点棋盘将后续波次压缩至 `0.42×` 并轻提示「加快播放 2×」，单测与实绘验证通过。

- [x] **P0-6｜主包瘦身（清理 11 张废弃 `tile_*` 位图）+ 文案/图标细节与文档口径修正**
  - **目标**：
    1. 从 `tools/build-ui-spritesheet.mjs` 移除零引用的 11 张旧 `tile_B ~ tile_Y`（各 `122×126`），重打主图集并执行 `npm run compress:assets` 更新防失真压缩清单，释放主包体积；
    2. 修正 `action-dispatcher.js` 补金框提示文案（去掉误导性的「/撤销」，与 `engine.js` 免费撤销不破金框规则一致）；
    3. 修正 `play-hud.js` 失败面板 `+1 推力` 按钮在 `FeatureFlags.adEnabled === false` 时仍显示视频播放图标 `icon_play` 的歧义；
    4. 同步 `AGENTS.md` 中残留的旧「50 关 / 方案 B 4×4」口径至当前全 100 关纯色 `1×1` 现状。
  - **涉及文件**：`tools/build-ui-spritesheet.mjs`、`minigame/assets/ui_master_spritesheet.png`、`minigame/assets/ui_master_atlas.json`、`design/asset_compression_manifest.json`、`minigame/src/app/action-dispatcher.js`、`minigame/src/renderer/screens/play-hud.js`、`AGENTS.md`
  - **已完成**：图集精简至 `103` 个活跃精灵（`1488×1616`，无损压缩 `1851.9 KB`），全主包降至 `3835.9 KB / 4096 KB`；补金框提示、无广告 `+1 推力` 金星图标及 `AGENTS.md` 现状口径全部修正完毕，四级门禁 `npm run verify:all` 全绿通过。

---

## P1 — 首版精修与体验抛光（下一阶段）

- [x] **P1-1｜平滑化前 10 关画幅坡度与新手引导**
  - 重排/精修前 10 关画幅梯度（`5×6 → 7×7 → 9×9 → 10×10 → 11×9 → 10×11 → 12×13 → 14×14+`），消除 Lv.2（34 块）→ Lv.3（158 块）的断崖跳变，并为前 5 关补充轻量一句话机制首秀引导。
  - **已完成**：手工精绘无粗黑边纯色 `1×1` 版 `Lv.3 蘑菇 (9×9, 63块, L2)`、`Lv.4 小猫 (10×10, 80块, L2)`、`Lv.5 蝴蝶 (11×9, 80块, L1 爽关)`、`Lv.7 草莓 (12×13, 114块, L2)` 并全部通过 BFS 紧界证明与跨关 D4 去重；在 `play-hud.js` 新增 `getLevelOnboardingTip()` 为 Lv.1～5 提供逐关轻量一句话机制引导。
- [x] **P1-2｜100 关画廊体验升级（分卷里程碑 + 随时补金框 + 信息减法）**
  - 点击左上角 `★ 金框` 胶囊即可定位/跳至首个未拿金框的已通关；在画廊每 20 关之间插入轻薄分卷丝带，并在第 30 关卡片添加「翠竹熊猫院」礼盒角标；合并横幅与顶部/底部的重复字段，展示下一里程碑倒计时。
  - **已完成**：`gallery-screen.js` 左上角 `★ 金框` 胶囊接入 `jump_gold` 点击直达（有缺金框时高亮「补框→」并修正 0 通关/全金框提示分支）；画廊滚动视口每 20 关渲染分卷进度丝带（`getGallerySectionTopY`/`getGalleryRowTopY` 与自动定位精准对齐）；Lv.30 卡片未解锁熊猫皮肤前常驻翡翠「送皮肤」角标；顶部木牌横幅去重并动态展示下一全家福/第 30 关皮肤倒计时。
- [x] **P1-3｜皮肤弹窗 3 牌完整预览 + 点击试听专属音色与萌宠叫声**
  - 在 `skins-overlay.js` 预览窗中同屏展示普通/转向/分岔 3 种骨牌缩略，点击预览区即时试听该皮肤专属 3 连音阶 + 萌宠交互声效；按需开放 A3 皮肤试用按钮入口。
  - **已完成**：`skins-overlay.js` 迷你皮肤棋盘升级为 `. / > / +` 三牌完整同屏预览 + 矢量声波「试音」胶囊 + 点击试音高亮与萌宠弹跳动画；`sound-engine.js` 新增 iOS 安全无链式 `playSkinPreview()`（不污染当前装备音色）；支持试用剩余关数展示及 `FeatureFlags.adEnabled` 开启后的 A3「试用」按钮入口。
- [x] **P1-4｜全家福画册随时预览收集墙 & 导出海报专属署名印章**
  - 允许未集齐整套 20 关时也可点开全家福预览当前已点亮画作与未解锁画框占位（仅锁定「保存/分享海报」按钮直至整套集齐）；在导出高清纪念海报底部加入玩家昵称与日期收藏印章。
  - **已完成**：画廊底部「全家福」按钮永久开放进入收集墙预览（未集齐自动定位当前进度分卷，点亮画作与虚线木锁空框分区清晰，未满 20 幅仅锁定保存/分享并提示剩余幅数）；`renderCollageExportCanvas()` 底部新增玩家署名（`画师：xxx`）、日期及斜角朱红方形「完美金框 / 推出画室」收藏印章。
- [x] **P1-5｜局内底部图例自适应折叠（放大 `16×16` 大画与矮屏棋盘）**
  - 过完新手前 5 关后，将常驻的三骨牌图例收敛为紧凑进度条 + `?` 规则提示浮层，将节省出的 `~30px` 纵向高度归还给棋盘以提升格子尺寸与触控舒适度。
  - **已完成**：`canvas-renderer.js` `recomputeBoardMetrics()` 在 Lv.6+ 回收 `28px` 底部高度让大画与矮屏棋盘更舒展；`play-hud.js` 在 Lv.1～5 保持展开三骨牌图例、Lv.6+ 切换为紧凑进度卡 + `?` 按钮（`toggle_legend_tip`），点击弹出与当前 4 套皮肤外框/纸面联动的「骨牌指引」浮层，点棋盘或任意按钮自动收起。
- [x] **P1-6｜清理历史退休代码并刷新关卡总览文档图**
  - 移除零命中的 `level-art-atlas.js` 及 `hdArt`/`4×4` 历史兼容分支，并重新导出最新纯色 `1×1` 版 `docs/assets/levels_01_20_art_sheet.png` 与 `levels_21_50_art_sheet.png`。
  - **已完成**：删除 `minigame/src/renderer/level-art-atlas.js`，清理 `main.js`、`canvas-renderer.js`、`board-renderer.js`、`ui-widgets.js`、`simulator.js`、`types/domain.d.ts` 与 `verify-levels.mjs` 全部废弃 `4×4`/`2×2 hdArt` 分支（运行时 JS 缩减至 30 个）；使用寒蝉圆黑体重新导出最新纯色 `1×1` 版 `docs/assets/levels_01_20_art_sheet.png` 与 `docs/assets/levels_21_50_art_sheet.png`。

---

## P2 — 中长期玩法与内容扩充（已完成落地）

- [x] **P2-1｜中后期引入 3 推策略关与解空间收敛**
  - 为 Lv.31+ 引入精选 `limit = 3` 谜题并提高「先后顺序敏感（已倒即挡）」关卡比例；收敛 1 推爽关的多解数量至 1～5 组，放大「找准唯一引爆点」的爽感。
  - **已完成**：Lv.31+ 落地 **11 关**精选高顺序依赖 `limit = 3` 策略谜题（`Lv.34/39/44/49/54/59/64/79/84/89/94`，全部通过精确 `L-1=2` BFS 紧界无解证明且保留 `Lv.99 海上日出` 单推 202 连）；Lv.20+ 全部 **17 关** 1 推爽关解空间均收敛至 **1～5 组**唯一/精选引爆点并纳入自动化回归单测守护。
- [x] **P2-2｜落地首批进阶机关（重骨牌 ×2 & 桥牌）**
  - 按 `docs/01_《推出一幅画》核心玩法策划案.md` §4.2 规划，在 51+ 关或新关卡包中渐进引入「重骨牌（需两路汇合撞击 2 次）」与「桥牌（跨过已倒区域不断链）」，同步升级模拟器、求解器、图集与单测。
  - **已完成**：全链路落地重骨牌 `'2'`（首撞裂开态 `2`、再撞倒下态 `1`，支持任意方向滑推与撤销精确还原裂纹态）与桥牌 `'='`（横纵波直穿不挡链、不可直接推、不计入待推总数、过关无缝融入完画）；覆盖 `simulator.js` / `hint.js` / `engine.js` / `input-controller.js` / `verify-levels.mjs`，`DominoCache` 扩展 9 槽零位图矢量预烘并 **100% 兼容全 4 套皮肤**（含裂纹/过桥专属粒子与 iOS 无链式音效及 `?` 骨牌指引动态进阶行）；编排 **10 关重骨牌**（`Lv.55` 首秀 + `58/61/64/68/72`）、**10 关桥牌**（`Lv.75` 首秀 + `78/79/80/86/88`）与 **4 关双机关收官**（`Lv.91/92/95/98`），全数通过紧界与双路实测验证。
- [x] **P2-3｜「每日一画」轻日活挑战模式**
  - 每日开放 1 幅全服同题像素谜题，关联云端北京时间签到与独立当日成绩对比，增强长线日活与回访动力。
  - **已完成**：新增 `minigame/src/core/daily-challenge.js`（FNV-1a 确定性全服同题选关 + 连续两天不重复 + 连续挑战天数 `computeDailyStreak`）；`engine.js` 隔离每日挑战状态不污染主线进度；`save.js` 与 `cloudfunctions/gameApi/core.js` 实现 `dailyRecords` 跨设备单调合并与防伪清洗；选关页首行安全区内（`x=118..196 < 198`，严避微信「更多游戏」与胶囊）新增「每日一画」红点金钮，局内 HUD、胜利面板（「今日挑战完成！连挑 N 天」+「分享今日战绩」）与联网轻签到联动全部就绪。
- [x] **P2-4｜中后期 72 关程序升级画作逐批手工精修**
  - 按线上玩家通关/分享热度，分批对 Lv.21～100 中轮廓辨识度相对偏弱的像素画稿进行手工二次精绘。
  - **已完成**：首批手工精绘重制 **12 幅**中后期重点关卡纯色无粗黑边 `1×1` 像素画（`Lv.60 流星` / `61 饭团` / `64 小汽车` / `68 大蛋糕` / `79 潜水艇` / `80 土星` / `88 绘本` / `90 松饼塔` / `91 小雪人` / `92 小绵羊` / `95 小电车` / `98 地球仪`），同步回写 `design/levels/levels_051_100.src.mjs` 与关卡 JSON（0 孤岛、0% 粗黑边、D4 去重全绿），并导出完整 `docs/assets/levels_51_100_art_sheet.png` 总览图。
- [x] **P2-5｜BGM 码率/分包评估与主包长线扩容方案**
  - 若后续新增皮肤或高阶机关贴图触近 4 MB 主包上限，评估 `bgm_sunny_atelier.mp3` 听感无损码率优化或微信小游戏分包加载，为后续赛季内容预留充足空间。
  - **已完成**：产出 [`docs/specs/package-capacity-plan.md`](specs/package-capacity-plan.md)（实测分项体积剖析、`bgm_sunny_atelier.mp3` 48kbps 保留 vs 降码 vs 分包方案对比、`v1.1+` 音频/皮肤/赛季关卡三层分包及 CloudBase 热更蓝图），并在 `tools/verify-minigame.mjs` 新增 L4 门禁自动化分项体积与裕量播报（当前总包 `3909.1 KB / 4096 KB`，剩余裕量 `186.9 KB`）。

---

## P3 — 像素画辨识度专项（「看不出来画的是什么」）

- [x] **P3-1｜完画自动对比度内描边**
  - **已完成**：新增 `minigame/src/renderer/art-contour.js`（`getArtSeamColor` / `drawArtSeams`），`ensureFusedCache` 在纯色填充后，对亮度差 `≥ 0.15` 或 RGB 差 `≥ 165` 的相邻异色像素自动勾绘细分隔线（较深色 ×0.52 · 纯 `fillRect`，零 `drawImage` 拉伸），奶白/浅黄等相近色块不再糊成一团。
- [x] **P3-2｜通关画作「装裱入金框」+ 皮肤纸面衬底**
  - **已完成**：`board-renderer.js` 新增 `getWinFrameLayout` / `drawGoldPictureFrame` / `drawFramedMasterpiece`：波浪融合结束后 460ms 内把完画缩入香槟金画框（单像素 `≤ 22px`、最大占比 `0.8`，仅线性渐变，无径向渐变 / `shadowBlur`），并按皮肤铺设柔和纸面衬底 `WIN_MAT_COLORS`（暖木奶油 / 星海雾蓝 / 粉樱樱白 / 翠竹竹青），脱离绿呢底色干扰；胜利定格页同步走装裱渲染，全 4 套皮肤回归单测守护。
- [x] **P3-3｜局内已揭开同色区域连片**
  - **已完成**：`drawSettledBridges` 在已倒下的同色相邻骨牌之间补齐缝隙色桥（保留 `drawPixelTile` 亮面圆角砖块定稿规范），推倒过程中即可逐步看出色块轮廓。
- [x] **P3-4｜主题提示替代「??」+ 画廊下一关剪影预告**
  - **已完成**：局内未通关标题改为 `第N关 · 主题·??`（`getMysteryTitle`，如「植物·??」）；画廊「待完成」卡片绘制当前关卡剪影（`drawMiniSilhouette`，含桥牌格），保留悬念同时给出形状线索。
- [x] **P3-5｜弱辨识画稿重绘第一批 + 辨识度 Lint**
  - **已完成**：重绘 `Lv.14 复古相机` / `33 考拉` / `36 寿司` / `48 台灯` / `82 小刺猬` / `90 松饼塔` / `92 小绵羊` / `96 奶酪块` 共 8 幅（色数降至 4～7、低对比接缝 0%，关名 / 推力上限 / 主题 / 重骨牌与桥牌数量不变，全数重跑精确 BFS 紧界与 D4 去重）；新增定向重生成脚本 `tools/regen-levels.mjs --ids=` 与文档总览图重建脚本 `tools/render-level-art-sheets.py`；`tools/verify-levels.mjs` 新增**非阻断**辨识度 Lint（色数 `> 7`、低对比接缝 `> 10%`、单格噪点 `> 12%` 输出 `WARN [readability]`）。
- [x] **P3-6｜全 100 关无名盲测与第二批 32 幅弱辨识画稿全面重绘**
  - **已完成**：对全部 100 关按编号随机打乱、去除关名后做独立盲测，将首轮得分 `< 70` 及边缘易混淆的 **32 幅**画稿分 3 轮迭代重绘直至盲测全部 `≥ 70`（大部分 `80～98`）：
    - `Lv.1～20`（4 幅）：`Lv.4 小猫`（10×10 坐姿橘猫，45→80）、`Lv.13 柴犬`（红项圈金铃铛卷尾坐姿，65→91）、`Lv.14 复古相机`（挂带大镜头，45→75）、`Lv.19 小火车`（蒸汽机车+铁轨，65→75）；
    - `Lv.21～50`（8 幅）：`Lv.22 咖啡杯`（拉花爱心蓝杯去"人脸"，55→88）、`Lv.24 灯塔`（红白塔+双侧光束，55→70）、`Lv.32 四叶草`（对称四叶+弯茎，65→90）、`Lv.34 风车`（大斜叉白帆，70→95，同步修正 `src.mjs` `limit: 3`）、`Lv.36 寿司`（海苔卷+三文鱼握寿司木盘，50→90）、`Lv.40 气球束`（三原色气球，70→90）、`Lv.47 小金鱼`（侧身大尾鳍，60→85）、`Lv.48 台灯`（粉罩拉链灯，65→92）；
    - `Lv.51～100`（20 幅）：`Lv.51 牛油果`（去柄剖面，50→80）、`Lv.56 荷包蛋`（平底锅煎蛋，55→85）、`Lv.58 调色盘`（补画笔与银箍，70→94）、`Lv.61 饭团`（去"人脸"经典海苔饭团，65→75）、`Lv.62 小海龟`（俯视龟甲四蹼，55→85）、`Lv.65 莲花`（五瓣层叠+荷叶，50→88）、`Lv.66 闹钟`（红壳指针去"人脸"，55→95）、`Lv.68 大蛋糕`（三烛双层生日蛋糕，70→98）、`Lv.69 摩天轮`（红轮框+外挂彩舱，45→85）、`Lv.72 小蜜蜂`（黑黄条纹+浅蓝翅，65→80）、`Lv.76 蝴蝶结`（去眼点，70→85）、`Lv.77 猫头鹰`（大圆金眼，55→75）、`Lv.80 土星`（暖橙星体+冰蓝环，40→95）、`Lv.81 奶茶杯`（珍珠集群+粗吸管，25→92）、`Lv.86 玉米`（剥壳长穗，65→90）、`Lv.88 绘本`（红心插画+书签，60→90）、`Lv.92 小绵羊`（奶白卷毛去"奶牛斑"，45→80）、`Lv.95 小电车`（绿皮有轨电车+轨道，45→78）、`Lv.97 火烈鸟`（单腿站姿，65→85）、`Lv.99 海上日出`（保持原 244 格轮廓与 202 连解不变，重绘粉橙晚霞海面反光，55→87）。
  - 累计重绘 **36 / 100 关**，全部重跑精确 `L-1` BFS 紧界证明、D4 去重（`maxSil=88.9%`）与色系轮换门禁，重骨牌/桥牌/`L=3`/`爽` 1～5 解限制与 `Lv.99` 202 连全部保留，三张文档总览图已同步刷新，54 项单测与四级门禁全绿（主包 `3922.2 KB / 4096 KB`）。
- [x] **P3-7｜多 AI 跨迭代一致性治理与棘轮硬门禁**
  - **已完成**：
    - 新增唯一有效风格文档 [`docs/specs/art-and-level-style-guide.md`](specs/art-and-level-style-guide.md)（6 条像素画风格铁律、玩法分档标准、棘轮机制与唯一改关 SOP），并将已废弃的 [`docs/archive/level-art-scheme-b-pipeline.md`](archive/level-art-scheme-b-pipeline.md) 显式标注 `[DEPRECATED]` 并归档防误读；
    - 补齐 `design/levels/*.src.mjs` 与 `minigame/levels/*.json` 真源同步（修正 10 关 `limit: 3` 漂移并补录全部 16 关 `heavies`/`bridges` 声明），在 `tools/generate-levels.mjs` 加 `--force-overwrite-all` 误操作保护锁，并在 `package.json` 暴露 `npm run regen:levels` / `npm run render:sheets`；
    - 新增共享校验库 `tools/lib/level-style.mjs` 与存量豁免清单 `design/level_style_baseline.json`（46 关旧画冻结，只减不增），接入 `tools/verify-levels.mjs` 与 `tools/regen-levels.mjs` 升级为 **风格棘轮硬门禁**（新增/改绘强检 `<= 7` 色、`<= 10%` 浑浊接缝、分岔占比 `<= 25%`、`Lv.1–50` 禁重骨牌/桥牌）与 **真源强同步门禁**；
    - 补齐多 AI 工具自动加载入口（`.github/copilot-instructions.md`、`.cursor/rules/project-standards.mdc`、`AGENTS.md`、`CLAUDE.md`），并在 `tests/readability.test.mjs` 新增棘轮与真源同步回归单测。
- [x] **P3-8｜剩余 46 关旧画画风统一收口（棘轮清零 `100 / 100`）+ BGM 微信独立分包（释放 `+1091 KB` 主包）**
  - **已完成（画风 100% 统一）**：对 `design/level_style_baseline.json` 剩余全部 **46 关**旧画（原 8～15 色，含 `Lv.29 火箭 15c` / `Lv.41 披萨 15c` / `Lv.31 纸杯蛋糕 14c` / `Lv.49 椰树岛 14c` / `Lv.43 小兔子 17.3% 浑浊` / `Lv.12 小帆船 10.2% 浑浊` 等）逐关手工归并冗余明暗色阶并保持原剪影轮廓 100% 不变（零玩法与紧界回归，`Lv.50` 194 连与 `Lv.99` 202 连均完好），全部收口至 `4～7` 色、浑浊接缝 `<= 6.7%`（其中 42 关 `0.0%`）；`design/level_style_baseline.json` 豁免清零至 **0 条**（`STYLE RATCHET GATE PASSED: 100/100 strict-clean`），三张画册总览图已全量刷新。
  - **已完成（BGM 独立分包）**：将 `bgm_sunny_atelier.mp3`（1094 KB）从 `minigame/assets/` 迁入微信独立分包 `minigame/subpackages/audio_bgm/`（含入口 `game.js` 与 `minigame/game.json` `subpackages` 声明）；`WxMiniGameAdapter.loadSubpackage()` 实现并发去重与失败自动清理缓存，`SoundEngine.startBgm()` 支持启动非阻塞加载、离线优雅降级纯 SFX 与恢复联网自动重试；`tools/verify-minigame.mjs` 升级主包/分包独立容量门禁，主包体积由 `3922.2 KB` 骤降至 **`2830.8 KB / 4096 KB`**（剩余裕量跃升至 **`1265.2 KB`**，音频听感零损失），57 项单测与四级门禁全绿。

---

## P4 — 首发前工程健壮性、渲染性能、音频体系与云后端加固（Wave A～E，已完成落地）

- [x] **P4-1｜核心引擎去重、残局启发式超时保护与输入/时钟健壮性（Wave A & E）**
  - **已完成**：抽取 `minigame/src/core/fast-sim.js` 供 `simulator.js`（瘦身至 315 行，移出旧文件行数豁免）与 `hint.js` 共用；`solveResidualHint` 增加按落牌数降序启发式排序与 `25ms` 软预算（`TIMEOUT` 不扣提示并触发撤销引导）；修复 `requestHint()` 连点双扣次与 `undo()` 未回滚 `bestChainInLevel`/`lastChainSize`；`main.js` 改用前后台暂停安全单调时钟 `simNowMs` 与 O(1) `pendingCursor`；`input-controller.js` 补齐 `activePointerId` 多指防误触隔离、冷/热启动「每日一画」直达与未解锁分享关引导提示；前后端统一北京时间 `getBeijingDateKey()` 与较新云端档案回填。
- [x] **P4-2｜60 FPS 渲染性能与交互可读性抛光（Wave B & C）**
  - **已完成**：新增 48 项 LRU 离屏缩略图缓存 `minigame/src/renderer/mini-art-cache.js`（DPR 变更自动清空，异常/大尺寸海报优雅回退直绘）及排行榜/全家福记忆化查询；`board-renderer.js` 外圈轮廓/阴影剪枝、删除死分支并直绘已融合格，`drawSwipePreview` 实现未裂重牌诚实预览、分岔牌三路预览与边缘箭标防裁切；`domino-cache.js` 重牌徽章统一圆体 `fontSpec`，`mascot-controller.js` 欢呼里程碑扩展至 `180`，`play-hud.js` 每日一画补齐重牌/桥牌优先提示，`collage-overlay.js` 750×1000 导出海报补齐 `drawArtSeams` 内描边，14 场景视觉回归全绿。
- [x] **P4-3｜音频管线升级、ADR-004 BGM 重生与 Fish Audio 治愈语音提示（Wave C）**
  - **已完成**：重生成无钢琴 G 大调长曲 `bgm_sunny_atelier.mp3`（`186.7s`，`-20.7 LUFS`，`1094.2 KB`）；新增 `tools/generate-fish-audio.mjs`（环境变量优先级 `process.env > ~/.codex/word-family/.env.local > .env`，`.env` 已入 `.gitignore` 零密钥泄漏），调用 Fish Audio `POST /v1/tts`（`s3-pro-free`）生成 5 条治愈中文提示音入驻 `minigame/subpackages/audio_bgm/fish/`（合计 `36.0 KB`，总分包 `1130.5 KB`）；`SoundEngine` 补齐静音延迟拉分包、`onLifecycle('show')` 自动重试、`stepBgmFade` 平滑闪避渐变、重牌/桥牌同层节流 + 60ms 2× 防破音保护及可选语音播放。
- [x] **P4-4｜CloudBase 后端带宽/安全加固、断网补传与门禁棘轮收紧（Wave D & QA）**
  - **已完成**：`cloudfunctions/gameApi/index.js` 榜单查询补齐 `.field()` 最小字段投影并脱敏顶层异常返回；`core.js` `redeemCode` 补齐 `expiresAt` 校验与重复兑换零写库拦截，`sanitizeDailyRecords` 限制合法日期范围与 1000 条上限；`cloud-sync.js` 新增 `hasPendingSync` 断网补传与 60s 头像失败重试冷却；执行 `npm run build:font`（`728` 字形，`MISSING_CJK=0`），向下收紧 `tools/verify-minigame.mjs` `LEGACY_FILE_LINE_LIMITS` 并补齐 Wave A～E 全链路回归单测（70 项单测 + L1～L4 四级门禁 + 14 场景视觉回归 100% 通过）。


<a id="opening-review"></a>

## 新手首推复核

- [x] 首发体验第一轮，优化第 2～19 关起手布局，保留推力和紧界。前 20 关加入起手引导、分区死局撤销提醒，通关展示每排 4 幅收藏进度。重绘小猫、复古相机、纸杯蛋糕、四叶草和松饼塔。
- [ ] 新人实测与去名辨识度复核。第 12、18 关仍需关注。

按可选骨牌及有效方向枚举，转向牌仅算一个方向。可通起手指剩余推力内可完成，末列表示至少一种最大连锁起手可通关。比例不代表真人通过率。可用 tools/lib/tune-opening.mjs 中的 openingStats 复核。

| 关卡 | 原可通起手 | 现可通起手 | 现占比 | 最长首推可通 |
|---|---:|---:|---:|---|
| 1 小花 | 9 | 9 | 10.59% | 是 |
| 2 爱心 | 9 | 15 | 12.10% | 是 |
| 3 蘑菇 | 13 | 28 | 12.12% | 是 |
| 4 小猫 | 31 | 43 | 16.10% | 是 |
| 5 蝴蝶 | 8 | 12 | 4.05% | 是 |
| 6 小树 | 16 | 23 | 7.14% | 是 |
| 7 草莓 | 15 | 20 | 4.66% | 是 |
| 8 小鸭子 | 6 | 29 | 4.60% | 是 |
| 9 小房子 | 2 | 19 | 2.97% | 是 |
| 10 热气球 | 2 | 23 | 4.04% | 是 |
| 11 冰激凌 | 26 | 41 | 10.17% | 是 |
| 12 小帆船 | 1 | 8 | 1.82% | 是 |
| 13 柴犬 | 2 | 13 | 2.54% | 是 |
| 14 复古相机 | 17 | 18 | 2.84% | 是 |
| 15 彩虹云 | 3 | 37 | 6.63% | 是 |
| 16 向日葵 | 2 | 26 | 4.19% | 是 |
| 17 甜甜圈 | 1 | 15 | 3.01% | 是 |
| 18 小企鹅 | 2 | 6 | 1.03% | 是 |
| 19 小火车 | 7 | 43 | 6.77% | 是 |
| 20 大皇冠 | 1 | 1 | 0.20% | 是 |
