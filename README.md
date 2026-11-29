# 《推倒一幅画》

微信轻量小游戏原生工程与策划/技术文档仓库（`v1.0.0` 首发 20 关，当前已部署微信开发版 `1.0.11`）。

> **AI / 开发者交接必读**：完整的架构现状、已定稿视觉/音效规范、后端与流量主广告接入说明、微信真机防坑红线及资产构建命令，请直接查阅根目录 [**`AGENTS.md`**](AGENTS.md)。

核心玩法为**竖屏单指多米诺连锁推倒像素画**：按住一块骨牌朝指定方向轻滑，借助转向牌、分岔牌与「已倒即挡」规则规划路线与顺序，在最少推力内连锁推倒整幅 2×2 高清像素画。

## 快速运行与验收

* **微信开发者工具**：直接导入 [`minigame/`](minigame/) 目录即可预览、真机调试与上传（纯原生 ES Module + Canvas 2D + AI 绘本风 UI 主精灵图 + 寒蝉圆黑体自动子集字库 + 98 秒实录风《午后画室》BGM + 日系治愈风铃/卡林巴音效 + 微信开放数据域好友榜；整包约 `1.75 MB`，远低于 4 MB 上限，零运行时构建依赖）。
* **本地浏览器预览**（加载同一份 `minigame/src/` 源码）：
  ```bash
  npm run preview
  # 打开 http://localhost:4173/preview/index.html
  ```
* **四级自动化门禁**（L1 静态类型 + L2 15 项核心与微信真机模拟单测 + L3 全 20 关紧界验证 + L4 微信包规范与体积扫描）：
  ```bash
  npm install
  npm run verify:all
  ```
* **修改中文文案后重建圆体子集字库**：
  ```bash
  npm run build:font
  ```

## 工程目录

* [`AGENTS.md`](AGENTS.md)：**项目交接总册**（当前架构/后端与流量主现状、已定稿设计红线、微信真机防坑清单、资产构建命令）
* `minigame/`：微信小游戏原生工程（`assets/` 主精灵图/星夜背景/分享封面/圆体子集字库/《午后画室》BGM、`src/core/` 连锁推演与双备份存档核心、`src/renderer/` `UIAtlas` 与 Canvas 2D 渲染器、`src/audio/` 日系治愈音效与 BGM 闪避控制器、`src/platform/wx-adapter.js` 微信适配层与预留广告位、`openDataContext/index.js` 微信好友榜子域、`levels/levels_001_020.json` 首发 20 关数据）
* `design/`：风格基准图、AI 精灵母版与 23 枚提取部件、微信提审图标（1024/512/144）与字库清单（详见 [`design/README.md`](design/README.md)）
* `preview/`：本地 Web 预览壳（`index.html` + `web-adapter.js` + `serve.mjs`）
* `types/`：外置 TypeScript 类型契约（`domain.d.ts` / `platform.d.ts` / `wx-minigame.d.ts`）
* `tests/`：Node 22 原生单测（覆盖 E01～E10 边界、双备份存档、排行榜、全 20 关通关闭环与严格 iOS 微信小游戏运行时冒烟测试）
* `tools/`：验证与资产构建工具（`verify-levels.mjs`、`verify-minigame.mjs`、`build-font-subset.mjs`、`build-ui-spritesheet.mjs`、`extract_ai_ui_sprites.py`、`compose-bgm.py`、`render-wechat-icon.mjs`）
* `.github/workflows/wx-upload.yml`：推送 `main` 时自动跑 4 门禁并经 `miniprogram-ci` 上传微信小游戏开发版

## 文档索引

| 编号 | 文档名称 | 当前版本 |
| :---: | :--- | :---: |
| `00` | [项目文档版本号管理规范](docs/00_《推倒一幅画》项目文档版本号管理规范_v0.1.0.md) | `v0.1.0` |
| `01` | [核心玩法策划案](docs/01_《推倒一幅画》核心玩法策划案_v0.1.0.md) | `v0.1.0` |
| `02` | [关卡与数值策划案](docs/02_《推倒一幅画》关卡与数值策划案_v0.1.0.md) | `v0.1.0` |
| `04` | [技术架构与开发手册](docs/04_《推倒一幅画》技术架构与开发手册_v0.1.0.md) | `v0.1.0` |
| `05` | [提审运营与商业化方案](docs/05_《推倒一幅画》提审运营与商业化方案_v0.1.0.md) | `v0.1.0` |
| `06` | [像素画与骨牌渲染实现方案](docs/06_《推倒一幅画》像素画与骨牌渲染实现方案_v0.1.0.md) | `v0.1.0` |
| `07` | [首发 20 关关卡设计蓝图](docs/07_《推倒一幅画》首发20关关卡设计蓝图_v0.1.0.md) | `v0.1.0` |

## 早期原型

- [多米诺连锁早期原型](demo/domino_pixel_demo.html)（立项期 6 关单文件 HTML5 原型）
