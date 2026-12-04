# Project Instructions for AI Coding Agents

请先完整阅读根目录 [`AGENTS.md`](./AGENTS.md) 作为唯一开发与交接规范，并严格遵守以下版本号同步与资产压缩铁律：

1. **当前目标版本**：`v1.0.0`（尚未正式上线，所有首发需求与验收进度统一维护在 [`docs/releases/v1.0.0.md`](./docs/releases/v1.0.0.md)）。
2. **严禁擅自修改版本号**：在项目负责人明确下达「升级版本至 `x.y.z`」指令之前，禁止修改 `package.json`、`package-lock.json`、`cloudfunctions/gameApi/package.json` 或 `minigame/src/core/constants.js` 中的 `GAME_VERSION`。
3. **版本变更唯一方式**：仅通过 `npm run set:version -- <x.y.z>` 同步修改 4 处版本号，并运行 `npm run verify:all` 通过四级门禁（含 4 处版本号与双份 `project.config.json` 强一致校验）。
4. **图片素材强制无损/防失真压缩**：新增或修改任何 `minigame/` 内的光栅图片素材后，**必须**执行 `npm run compress:assets` 完成防失真压缩并更新 `design/asset_compression_manifest.json`（由 `npm run verify:all` 按 SHA-256 强校验）。
5. **关卡像素画与玩法统一遵循《风格圣经》与棘轮硬门禁**：新增或重绘任何关卡必须先阅读 [`docs/specs/art-and-level-style-guide.md`](./docs/specs/art-and-level-style-guide.md)（`level-art-scheme-b-pipeline.md` 已废弃严禁参考），严格满足纯色亮面 `1×1`（`<=16×16`）、色数 `<= 7`、浑浊接缝 `<= 10%`、非生物去意外人脸、分岔占比 `<= 25%` 与 `src.mjs` ↔ JSON 强一致；**改关严禁跑全量 `npm run gen:levels`**，统一走 `npm run regen:levels -- --ids=<id>` 并清理 `design/level_style_baseline.json` 对应豁免，改画后刷新总览图（`npm run render:sheets`）并做去名盲测。
6. **功能修改必须兼容全部皮肤**：修改任何渲染、布局、棋盘尺寸、交互手势、HUD、特效或音频功能时，必须逐一核对全部 4 套皮肤（暖木绿呢 / 星海小鲸鱼 / 粉樱猫猫屋 / 翠竹熊猫院）的专属骨牌徽章与配色、边框屋檐、顶部动态萌宠留白与互动、呢布槽位、粒子及音效，严禁覆盖、拉平或按尺寸禁用任意皮肤的专属样式，并确保与皮肤预览及回归单测一致。
