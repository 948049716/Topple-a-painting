## 变更摘要

<!-- 简要说明本次 PR 的目标、关联需求（如 docs/releases/v1.0.0.md 某条目）及核心改动 -->

- 变更类型：`[ ] 功能` / `[ ] 美术与关卡` / `[ ] UI与皮肤` / `[ ] 缺陷修复` / `[ ] 文档与治理`
- 关联文档/ADR：

---

## AI 与开发者提交前必检清单（严禁跳过）

### 1. 版本号与决策边界
- [ ] **未擅自改动版本号**（`package.json` / `package-lock.json` / `cloudfunctions/gameApi/package.json` / `GAME_VERSION` 保持一致；仅在负责人明确指示发版时使用 `npm run set:version`）
- [ ] **未触碰受保护文件**（未修改 `demo/domino_pixel_demo.html`；未无故修改 `design/level_style_baseline.json` 放宽豁免）
- [ ] 所有涉及商业化、云端结构、新机关、大改构图或分包的变更均已提前请示项目负责人确认，且未违背 [`docs/DECISIONS.md`](../docs/DECISIONS.md)

### 2. UI 统一、全皮肤兼容与文案合规
- [ ] 所有新增/修改的渲染颜色、圆角、字号均走 [`minigame/src/renderer/ui-tokens.js`](../minigame/src/renderer/ui-tokens.js)（零硬编码 `#hex`/`rgba()`，零裸画 `★`）
- [ ] 已验证全部 **4 套皮肤**（`warm_wood` / `starlight_whale` / `sakura_cat` / `bamboo_panda`）的骨牌、框饰、屋檐、萌宠与完画衬纸均正常兼容
- [ ] 顶部布局遵循安全区红线（第一行 `x < 198`，第二行胶囊底边下移 `>= 10px`）
- [ ] 零诱导分享、零违禁词、零硬编码兑换码/密钥；若改动了 `minigame/` 或 `cloudfunctions/gameApi/core.js` 内中文文案，已运行 `npm run build:font` 确认 `MISSING_CJK=0`

### 3. 资产、关卡与自动化门禁
- [ ] 若新增/修改 `minigame/` 内光栅图片，已运行 `npm run compress:assets` 更新 `design/asset_compression_manifest.json`
- [ ] 涉及像素画时，按[画稿验收规范](../docs/specs/art-and-level-style-guide.md)附 `review:art` 对比图、稿件哈希、起手变化和去名测试结果。未做独立测试时写明待盲测
- [ ] 若改动关卡画稿/布局，仅使用 `npm run regen:levels -- --ids=...` 并同步回填 `design/levels/*.src.mjs` 与 `npm run render:sheets`
- [ ] 若改动 `minigame/src/renderer/`，已运行 `npm run test:visual`（预期变更加注截图说明并刷新黄金基线）
- [ ] 已本地通过完整四级门禁 `npm run verify:all`（L1 `tsc` + L2 全量单测 + L3 全 100 关门禁 + L4 微信/包体/令牌/文案/行数门禁）
- [ ] 已同步勾选/更新 [`docs/releases/v1.0.0.md`](../docs/releases/v1.0.0.md) 与相关规格文档
