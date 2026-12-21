# 《推出一幅画》

微信轻量小游戏原生工程与策划/技术文档仓库（`v1.0.0` 全 **100 关**，未正式上线筹备中；首发需求与进度统一维护在 [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)）。

> **AI / 开发者交接必读**：核心版本锁、AI 决策边界、全量规范文档索引与常用命令见根目录 [**`AGENTS.md`**](AGENTS.md)；已锁定架构与否决决策见 [**`docs/DECISIONS.md`**](docs/DECISIONS.md)。

核心玩法为**竖屏单指多米诺连锁推倒像素画**：按住一块骨牌朝指定方向轻滑，借助转向牌、分岔牌、重骨牌（`Lv.55+`）、桥牌（`Lv.75+`）与「已倒即挡」规则规划路线与顺序，在最少推力内连锁推倒整幅**纯色亮面 `1×1` 像素画**（`5×6 ~ 16×16`，全 100 关 100% 统一 `<= 7` 色）。

## 快速运行与验收

* **微信开发者工具**：推荐直接导入**本仓库根目录**（根目录 [`project.config.json`](project.config.json) 已同时映射 `minigame/` 与 `cloudfunctions/`，可直接部署云函数）；如只需预览前端也可直接导入 [`minigame/`](minigame/)（[`minigame/project.config.json`](minigame/project.config.json) 保持 AppID 同步并在上传打包时自动排除）。工程为纯原生 ES Module + Canvas 2D，含 100 关纵向滚动无章节画廊、每日一画、4 套主题皮肤（含 3 套 16 帧共 48 帧 1:1 动态萌宠皮肤）、103 精灵紧凑主图集、开放数据域专用轻量图标条、寒蝉圆黑体子集字库、独立分包 `audio_bgm`（3 分 07 秒无钢琴《微风画室》BGM）、安全加固微信云开发后端与好友榜；全部光栅图片经防失真压缩，主包约 `2.85 MB`（上限 `4 MB`，裕量 `> 1.2 MB`），零运行时构建依赖。
* **本地浏览器预览**（加载同一份 `minigame/src/` 源码）：
  ```bash
  npm run preview
  # 打开 http://127.0.0.1:4173/preview/index.html
  ```
* **四级自动化门禁 + UI 视觉回归**（L1 全仓含开放数据域 `tsc` 类型校验 + L2 全量单测含核心/云安全/辨识度/多 AI 治理 + L3 全 100 关紧界证明、风格棘轮 0 豁免、真源同步与去重轮换门禁 + L4 微信包规范、主/分包体积、4 处版本号、双 `project.config.json`、`MISSING_CJK=0`、图片压缩 SHA-256、UI 令牌零硬编码颜色、文案合规与文件行数棘轮）：
  ```bash
  npm ci
  npm run verify:all
  npm run test:visual           # 14 场景确定性无头浏览器 UI 像素回归对比
  ```
* **日常资产、改关、字库与发版命令**：
  ```bash
  npm run regen:levels -- --ids=14,33 --dry  # 定向重生成指定关卡（唯一推荐改关命令）
  npm run review:art -- --ids=4,13 --out=before  # 生成 AI 任务单、去名图、对照图和复核报告
  npm run render:sheets                      # 重建全部三张关卡像素画总览图
  npm run compress:assets                    # 强制对 minigame/ 光栅图片做防失真压缩并更新清单
  npm run build:font                         # 新增/修改中文文案后重建最小圆体字库（MISSING_CJK=0）
  npm run set:version -- 1.0.0               # 仅在负责人明确发版时同步修改全仓 4 处版本号
  ```

## 工程目录

* [`AGENTS.md`](AGENTS.md) & [`CLAUDE.md`](CLAUDE.md)：**多 AI 精简总入口**（版本锁、决策红线、全量规范导航与命令速查）
* [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)：**当前版本首发需求与发版清单**（跨 AI 共享的唯一进度看板）
* [`docs/DECISIONS.md`](docs/DECISIONS.md) & `docs/specs/`：**架构决策记录（ADR）与 7 份权威工程/美术/UI/文案/皮肤/机关规范**
* `minigame/`：微信小游戏原生工程（`assets/` 103 精灵主图集/开放数据域图标条/星夜背景/分享封面/圆体子集字库、`subpackages/audio_bgm/` 独立分包《微风画室》BGM、`src/app/` 动作分发与输入控制、`src/services/cloud-sync.js` CloudBase 同步与强制联网签到、`src/core/` 纯逻辑连锁推演/每日一画/残局提示/双备份存档、`src/renderer/` 模块化 Canvas 2D 渲染层与 `ui-tokens.js` 设计令牌、`src/audio/` 日系治愈音效、`src/platform/wx-adapter.js` 微信适配层、`openDataContext/index.js` 微信好友榜子域、`levels/levels_001_020.json` + `021_050.json` + `051_100.json` 全 100 关数据）
* `cloudfunctions/`：微信云开发后端 `gameApi`（跨设备云存档合并、北京时间权威签到、防作弊限幅、OPENID 脱敏全服排行榜与纯云端 `redeem_codes` 兑换码核验，详见 [`cloudfunctions/README.md`](cloudfunctions/README.md)）
* `design/`：风格基准图、全 4 套皮肤设计图、`asset_compression_manifest.json` 压缩清单、`level_style_baseline.json` 风格棘轮基线（0 豁免）、`visual-baselines/` 14 张 UI 视觉回归黄金基线、48 帧动态萌宠验收表、微信提审图标、字库清单与第 21～100 关像素源稿（详见 [`design/README.md`](design/README.md)）
* `preview/`：本地 Web 预览壳（`index.html` + `web-adapter.js` + `serve.mjs`）
* `types/`：外置 TypeScript 类型契约（`domain.d.ts` / `platform.d.ts` / `wx-minigame.d.ts`）
* `tests/`：Node 22 原生单测（`core.test.mjs` / `cloud.test.mjs` / `readability.test.mjs` / `governance.test.mjs`）
* `tools/`：验证、视觉回归与资产构建工具（`verify-levels.mjs`、`verify-minigame.mjs`、`visual-regression.mjs`/`py`、`regen-levels.mjs`、`render-level-art-sheets.py`、`compress-assets.mjs`、`build-font-subset.mjs`、`build-ui-spritesheet.mjs`、`extract_*.py`、`compose-bgm.py`、`set-version.mjs`）
* `.github/workflows/`：`ci.yml`（PR 与推送全量门禁）+ `wx-upload.yml`（推送 `main` 自动跑 4 门禁并上传微信开发版）

## 文档索引

### 策划与技术主文档

| 编号 | 文档名称 | 当前版本 |
| :---: | :--- | :---: |
| `发版` | [v1.0.0 首发版本需求与发版清单](docs/releases/v1.0.0.md) | `v1.0.0`（进行中） |
| `ADR` | [关键架构与设计决策记录（DECISIONS）](docs/DECISIONS.md) | 持续维护 |
| `00` | [项目文档版本号管理规范](docs/00_《推出一幅画》项目文档版本号管理规范.md) | `v0.3.0` |
| `01` | [核心玩法策划案](docs/01_《推出一幅画》核心玩法策划案.md) | `v0.3.0` |
| `02` | [关卡与数值策划案](docs/02_《推出一幅画》关卡与数值策划案.md) | `v0.3.0` |
| `04` | [技术架构与开发手册](docs/04_《推出一幅画》技术架构与开发手册.md) | `v0.4.0` |
| `05` | [提审运营与商业化方案](docs/05_《推出一幅画》提审运营与商业化方案.md) | `v0.3.0` |
| `06` | [像素画与骨牌渲染实现方案](docs/06_《推出一幅画》像素画与骨牌渲染实现方案.md) | `v0.3.0` |
| `07` | [首发 20 关关卡设计蓝图](docs/07_《推出一幅画》首发20关关卡设计蓝图.md) | `v0.1.1` |
| `08` | [扩关 21-50 关关卡设计蓝图](docs/08_《推出一幅画》扩关21-50关关卡设计蓝图.md) | `v0.1.1` |
| `09` | [扩关 51-100 关关卡设计蓝图](docs/09_《推出一幅画》扩关51-100关关卡设计蓝图.md) | `v0.1.0` |

### 强制执行专题规范（`docs/specs/`）

| 规范文档 | 职责与门禁 |
| :--- | :--- |
| [UI 设计系统规范](docs/specs/ui-design-system.md) | 1:1 映射 `ui-tokens.js` + L4 颜色字面量门禁 + 14 场景视觉回归 |
| [像素画与关卡风格圣经](docs/specs/art-and-level-style-guide.md) | 纯色亮面 `1×1`、6 条画风铁律、L3 风格棘轮（0 豁免）与改关 SOP |
| [文案与合规红线规范](docs/specs/copywriting-guide.md) | 语调术语、单槽字数上限、L4 零诱导分享合规门禁与子集字库流程 |
| [AI 美术提示词与入库规范](docs/specs/ai-asset-prompt-guide.md) | 风格锚点、3×4 精灵表省 Token 模板、抠图/打包与防失真压缩管线 |
| [新增皮肤 10 步全链路指南](docs/specs/skin-authoring-guide.md) | 覆盖类型、令牌、贴图、框饰、萌宠、音效、云函数与回归单测全链路 |
| [核心机关与状态机规范](docs/specs/mechanics-spec.md) | 现有 5 类骨牌确定性规则 + `Lv.101+` 新机关 7 项准入清单 |
| [代码架构与工程开发规范](docs/specs/code-conventions.md) | 五层单向依赖、5 类开发 Recipe、L4 文件行数棘轮（新文件 `<= 500` 行） |
| [主包容量分析与扩容方案](docs/specs/package-capacity-plan.md) | 主/分包实测构成、警戒线与 `v1.1+` 皮肤/关卡分包蓝图 |

## 早期原型

- [多米诺连锁早期原型](demo/domino_pixel_demo.html)（立项期 6 关单文件 HTML5 原型，受保护禁止修改）
