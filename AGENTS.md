# AGENTS.md — 《推出一幅画》多 AI 开发总纲与强规范入口

> **定位**：面向所有 AI Coding Agent 的精简总控入口（严格 `< 10 KB` 防规则截断，受 `tests/governance.test.mjs` 强校验）。所有专题细则均拆至 `docs/specs/*` 与 `docs/DECISIONS.md`，动手前请按任务类型查阅对应唯一真源。

---

## 0. 版本锁与唯一真源（严禁擅自改动）

| 项目 | 当前口径 |
| :--- | :--- |
| **当前目标版本** | **`v1.0.0`**（微信小游戏首发版本，**尚未正式上线**，AppID：`wx923bf8440b65a1af`） |
| **四处版本真源** | `package.json` ↔ `package-lock.json` ↔ `cloudfunctions/gameApi/package.json` ↔ `minigame/src/core/constants.js`（`GAME_VERSION`） |
| **发版进度看板** | [**`docs/releases/v1.0.0.md`**](docs/releases/v1.0.0.md)（开工前对齐范围，完工后同步勾选） |
| **版本修改唯一命令** | `npm run set:version -- <X.Y.Z>`（**严禁任何 AI 未经负责人明确指示修改版本号**） |
| **工程现状** | 100 关纯色亮面 `1×1`（`<= 16×16`、`<= 7` 色 0 豁免）+ 重骨牌(`Lv.55+`)/桥牌(`Lv.75+`) + 每日一画 + 4 套主题皮肤（48 帧 1:1 动态萌宠）+ 独立分包 `audio_bgm` + CloudBase 云后端；零运行时构建依赖，精确体积/单测数以 `npm run verify:all` 为准。 |

---

## 1. AI 严禁自行决定的事项（必须先请示项目负责人）

以下变更影响产品方向、合规、存档或长期架构，**AI 不得擅自拍板**，必须先提出方案并获负责人明确同意后再实施：

1. **版本号与发版**：升级版本号、修改 `FeatureFlags.adEnabled` 开启流量主广告、向外部发版/改 `CLOUD_ENV_ID`。
2. **商业化与合规口径**：修改激励视频位（A1/A2/A3）、广告频控、皮肤解锁条件、隐私指引声明或任何涉及分享/兑换/签到的策略。
3. **新增核心机关或大改玩法**：新增第 6 种及以上骨牌牌型（须先走 [`mechanics-spec.md`](docs/specs/mechanics-spec.md) §4 准入评审）、修改 `Lv.55 / 75 / 99 / 100` 锚点关或放宽风格/紧界门禁。
4. **推翻已锁定决策（ADR）**：推翻 [`docs/DECISIONS.md`](docs/DECISIONS.md) 中任一已锁定决策（如改回 `4×4`/`2×2`、BGM 加钢琴、加放大镜/二次确认、给默认皮肤加萌宠、引入打包器等）。
5. **数据结构破坏性变更**：修改 `PlayerSaveV1` 存量字段含义、`users` / `redeem_codes` 云集合结构、或调高 `LEGACY_FILE_LINE_LIMITS` 放宽行数棘轮。
6. **重大视觉与分包调整**：改动核心画室配色基调、重绘主 UI 参考风格、或新增微信分包（如 `skin_packs` / `levels_s2`）。

---

## 2. 权威规范与文档导航（按需必读）

| 任务类型 | 唯一真源文档 | 自动门禁守护 |
| :--- | :--- | :--- |
| **查历史决策 / 避踩老坑** | [**`docs/DECISIONS.md`**](docs/DECISIONS.md)（ADR-001 ~ ADR-014） | 人工 + PR 模板 |
| **UI 布局、配色、组件与弹窗** | [**`docs/specs/ui-design-system.md`**](docs/specs/ui-design-system.md) + `minigame/src/renderer/ui-tokens.js` | **L4 颜色字面量硬门禁** + `test:visual` |
| **像素画重绘、改关与扩关** | [**`docs/specs/art-and-level-style-guide.md`**](docs/specs/art-and-level-style-guide.md) | **L3 风格棘轮(0 豁免) + 真源同步 + D4 去重** |
| **新增/修改中文文案与合规** | [**`docs/specs/copywriting-guide.md`**](docs/specs/copywriting-guide.md) | **L4 文案合规门禁** + `MISSING_CJK=0` |
| **AI 生图、抠图、精灵表与压缩** | [**`docs/specs/ai-asset-prompt-guide.md`**](docs/specs/ai-asset-prompt-guide.md) | **L4 图片压缩 SHA-256 门禁** |
| **新增主题皮肤（第 5+ 套）** | [**`docs/specs/skin-authoring-guide.md`**](docs/specs/skin-authoring-guide.md) | L2 全皮肤覆盖单测 + `test:visual` |
| **核心机关、模拟器与新机关准入** | [**`docs/specs/mechanics-spec.md`**](docs/specs/mechanics-spec.md) | L2/L3 确定性单测 + BFS 紧界 |
| **代码分层、开发 Recipe 与行数** | [**`docs/specs/code-conventions.md`**](docs/specs/code-conventions.md) | **L1 `tsc` + L4 文件行数棘轮(`<=500`行)** |
| **主/分包容量预算与扩容** | [**`docs/specs/package-capacity-plan.md`**](docs/specs/package-capacity-plan.md) | **L4 主包 `<=4096KB` / 分包门禁** |
| **策划/架构/蓝图主档** | `docs/00` ~ `docs/09`（`07`/`08`/`09` 覆盖 1～100 关蓝图）；废弃方案归档于 `docs/archive/` 严禁参考 | L2 双版本号一致 + 全仓零死链 |

---

## 3. 跨任务不可突破红线（L1～L4 自动门禁守护）

1. **UI 令牌与视觉回归**：`minigame/src/renderer/**`（除 `ui-tokens.js` 与 `art-contour.js`）**严禁硬编码 `#hex` / `rgb()` / `rgba()`**，**严禁裸写 `fillText(...★...)`**（必须走 `drawRichText`）；改动渲染后须运行 `npm run test:visual` 验证 14 场景像素对比。
2. **全 4 套皮肤兼容铁律**：改动任何渲染、棋盘、HUD、交互或音效，必须完整兼容 `warm_wood`（经典无萌宠）、`starlight_whale`、`sakura_cat`、`bamboo_panda` 四套皮肤的骨牌徽章、框饰屋檐、1:1 动态萌宠、衬纸、粒子与音色，严禁按尺寸或玩法条件禁用/拉平任意皮肤。
3. **微信真机与安全红线**：
   - 顶部双行避让：第一行严格限左半屏 **`x < 198`**（避开右上角胶囊与 82px「更多游戏」），第二行下移胶囊底边 `>= 10px`；选关与局内底部仅留 `v${GAME_VERSION}`。
   - 零禁用 API：禁 `window.`、`document.`、`eval`、`new Function`、`wx.createOffscreenCanvas`、`createRadialGradient`、`shadowBlur`、AudioNode 链式 `.connect().connect()`、子域改写 `sharedCanvas.width/height`；所有相对导入必须带 `.js`。
   - 零诱导分享、零硬编码兑换码或密钥、严禁本地离线签到；相册/头像/好友榜前必走 `wx.requirePrivacyAuthorize`。
4. **资产、字库、改关与文件保护**：
   - 新增/修改 `minigame/` 光栅图片后**必须**运行 `npm run compress:assets`；
   - 新增/修改 `minigame/` 或 `cloudfunctions/gameApi/core.js` 中文文案后**必须**运行 `npm run build:font`（`MISSING_CJK=0`）；
   - 改关**严禁**跑全量 `npm run gen:levels`，唯一命令为 `npm run regen:levels -- --ids=...`，并同步 `design/levels/*.src.mjs` 与 `npm run render:sheets`；
   - **严禁**修改 `demo/domino_pixel_demo.html`；**严禁**将 `bgm_sunny_atelier.mp3` 放回 `minigame/assets/` 或打包 `level_art_4x4.*`；`minigame/src` 新增模块 `<= 500` 行。

---

画稿任务按 `docs/specs/art-and-level-style-guide.md` §4～5 对照第三轮样例。改前跑 `npm run review:art -- --ids=4,13 --out=before`（换成目标关号）。先审去名小图，再审剪影和放大图，改后用 `--base=before --out=final` 对照。没做独立盲测就标待盲测。

## 4. 常用验证与构建命令

```bash
npm run verify:all                          # 每次提交必跑：L1 tsc + L2 全量单测 + L3 全100关门禁 + L4 微信/包体/令牌/文案/行数门禁
npm run test:visual                         # 14 场景无头 Chrome UI 像素回归对比（预期改版后用 test:visual:update 刷新基线）
npm run regen:levels -- --ids=14,33 --dry   # 定向重生成指定关卡预检（去掉 --dry 落盘并回填 src.mjs SEEDS）
npm run render:sheets                       # 刷新 docs/assets/levels_*_art_sheet.png 三张画册总览图
npm run compress:assets                     # 防失真压缩 minigame/ 全部光栅图片并更新 design/asset_compression_manifest.json
npm run build:font                          # 扫描中文文案并重建最小圆体子集字库（确认 MISSING_CJK=0）
npm run preview                             # 本地浏览器实时预览 http://127.0.0.1:4173/preview/index.html
npm run set:version -- 1.0.0                # 仅在负责人明确指示发版时同步修改四处版本号
```
