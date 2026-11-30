# 《推倒一幅画》

微信轻量小游戏原生工程与策划/技术文档仓库（`v1.0.0` 全 **50 关**，未正式上线筹备中；首发需求与进度统一维护在 [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)）。

> **AI / 开发者交接必读**：完整的当前版本状态栏、多 AI 版本号同步红线、已定稿视觉/音效规范、后端与流量主广告接入说明、微信真机防坑红线及资产构建命令，请直接查阅根目录 [**`AGENTS.md`**](AGENTS.md)。

核心玩法为**竖屏单指多米诺连锁推倒像素画**：按住一块骨牌朝指定方向轻滑，借助转向牌、分岔牌与「已倒即挡」规则规划路线与顺序，在最少推力内连锁推倒整幅 2×2 高清像素画。

## 快速运行与验收

* **微信开发者工具**：推荐直接导入**本仓库根目录**（根目录 [`project.config.json`](project.config.json) 已同时映射 `minigame/` 与 `cloudfunctions/`，可直接部署云函数）；如只需预览前端也可直接导入 [`minigame/`](minigame/)（[`minigame/project.config.json`](minigame/project.config.json) 保持 AppID 同步并在上传打包时自动排除）。工程为纯原生 ES Module + Canvas 2D，含 50 关纵向滚动无章节画廊、4 套皮肤（含 3 套 8 帧 1:1 动态萌宠皮肤）、95 精灵紧凑主图集、开放数据域专用轻量图标条、寒蝉圆黑体子集字库、3 分 07 秒无钢琴《微风画室》BGM、安全加固微信云开发后端与好友榜；全部光栅图片经防失真压缩，主包约 `3.5 MB`（上限 `4 MB`），零运行时构建依赖。
* **本地浏览器预览**（加载同一份 `minigame/src/` 源码）：
  ```bash
  npm run preview
  # 打开 http://127.0.0.1:4173/preview/index.html
  ```
* **四级自动化门禁**（L1 全仓含开放数据域静态类型 + L2 28 项核心/云安全/去重/动态萌宠/微信真机模拟单测 + L3 全 50 关紧界证明与跨关去重轮换门禁 + L4 微信包规范、体积、4 处版本号、双 `project.config.json` 一致性、`MISSING_CJK=0` 与图片压缩清单 SHA-256 扫描）：
  ```bash
  npm install
  npm run verify:all
  ```
* **资产压缩、生成扩关、重建字库与统一升版**：
  ```bash
  npm run compress:assets       # 强制对 minigame/ 所有图片做无损/防失真压缩并更新 design/asset_compression_manifest.json
  npm run gen:levels            # 根据像素源稿确定性生成 levels_021_050.json
  npm run build:font            # 新增/修改中文文案后重建最小字库（确保 MISSING_CJK=0）
  npm run set:version -- 1.0.0  # 仅在负责人明确发版时同步修改全仓 4 处版本号
  ```

## 工程目录

* [`AGENTS.md`](AGENTS.md) & [`CLAUDE.md`](CLAUDE.md)：**项目交接总册与多 AI 版本同步入口**（当前版本指针、已定稿设计红线、微信真机防坑清单、资产构建命令）
* [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)：**当前版本首发需求与发版清单**（跨 AI 共享的唯一需求看板）
* `minigame/`：微信小游戏原生工程（`assets/` 95 精灵主图集/开放数据域图标条/星夜背景/分享封面/圆体子集字库/《微风画室》BGM、`src/app/` 动作分发与输入控制、`src/services/cloud-sync.js` CloudBase 同步与强制联网签到、`src/core/` 纯逻辑连锁推演与双备份存档、`src/renderer/` 模块化 Canvas 2D 渲染层、`src/audio/` 日系治愈音效与 BGM 闪避控制器、`src/platform/wx-adapter.js` 微信适配层与预留广告位、`openDataContext/index.js` 微信好友榜子域、`levels/levels_001_020.json` + `levels_021_050.json` 全 50 关数据）
* `cloudfunctions/`：微信云开发后端 `gameApi`（跨设备云存档合并、北京时间权威签到、防作弊限幅、OPENID 脱敏全服排行榜与纯云端 `redeem_codes` 兑换码核验，详见 [`cloudfunctions/README.md`](cloudfunctions/README.md)）
* `design/`：风格基准图、全 4 套皮肤设计图、`asset_compression_manifest.json` 压缩清单、24 帧动态萌宠验收表、65 枚提取部件、微信提审图标（1024/512/144）、字库清单与第 21～50 关像素源稿 `design/levels/levels_021_050.src.mjs`（详见 [`design/README.md`](design/README.md)）
* `preview/`：本地 Web 预览壳（`index.html` + `web-adapter.js` + `serve.mjs`）
* `types/`：外置 TypeScript 类型契约（`domain.d.ts` / `platform.d.ts` / `wx-minigame.d.ts`）
* `tests/`：Node 22 原生单测（28 项单测覆盖 E01～E10、双备份存档、50 关与排行榜、CloudBase 存档/强制联网签到/OPENID 脱敏/防作弊限幅/精确排名/纯服务端兑换码、开放数据域等比缩放、跨版本升级解锁、纵向滚动画廊与「回到进度」、跨关 D4 去重/轮换拦截及严格 iOS 微信运行时冒烟测试）
* `tools/`：验证与资产构建工具（`set-version.mjs`、`compress-assets.mjs`、`generate-levels.mjs`、`lib/level-dedup.mjs`、`lib/font-chars.mjs`、`verify-levels.mjs`、`verify-minigame.mjs`、`build-font-subset.mjs`、`build-ui-spritesheet.mjs`、`extract_ai_ui_sprites.py`、`extract_skin_sprites.py`、`extract_mascot_sprites.py`、`compose-bgm.py`、`render-wechat-icon.mjs`）
* `.github/workflows/`：`ci.yml`（PR 与推送全量门禁）+ `wx-upload.yml`（推送 `main` 时自动跑 4 门禁并经锁定版本 `miniprogram-ci` 上传微信开发版）

## 文档索引

| 编号 | 文档名称 | 当前版本 |
| :---: | :--- | :---: |
| `发版` | [v1.0.0 首发版本需求与发版清单](docs/releases/v1.0.0.md) | `v1.0.0`（进行中） |
| `00` | [项目文档版本号管理规范](docs/00_《推倒一幅画》项目文档版本号管理规范.md) | `v0.2.0` |
| `01` | [核心玩法策划案](docs/01_《推倒一幅画》核心玩法策划案.md) | `v0.2.0` |
| `02` | [关卡与数值策划案](docs/02_《推倒一幅画》关卡与数值策划案.md) | `v0.2.1` |
| `04` | [技术架构与开发手册](docs/04_《推倒一幅画》技术架构与开发手册.md) | `v0.3.0` |
| `05` | [提审运营与商业化方案](docs/05_《推倒一幅画》提审运营与商业化方案.md) | `v0.2.0` |
| `06` | [像素画与骨牌渲染实现方案](docs/06_《推倒一幅画》像素画与骨牌渲染实现方案.md) | `v0.2.0` |
| `07` | [首发 20 关关卡设计蓝图](docs/07_《推倒一幅画》首发20关关卡设计蓝图.md) | `v0.1.1` |
| `08` | [扩关 21-50 关关卡设计蓝图](docs/08_《推倒一幅画》扩关21-50关关卡设计蓝图.md) | `v0.1.1` |

## 早期原型

- [多米诺连锁早期原型](demo/domino_pixel_demo.html)（立项期 6 关单文件 HTML5 原型）
