# Project Instructions for AI Coding Agents

请先完整阅读根目录 [`AGENTS.md`](./AGENTS.md) 作为唯一开发与交接规范，并严格遵守以下版本号同步与资产压缩铁律：

1. **当前目标版本**：`v1.0.0`（尚未正式上线，所有首发需求与验收进度统一维护在 [`docs/releases/v1.0.0.md`](./docs/releases/v1.0.0.md)）。
2. **严禁擅自修改版本号**：在项目负责人明确下达「升级版本至 `x.y.z`」指令之前，禁止修改 `package.json`、`package-lock.json`、`cloudfunctions/gameApi/package.json` 或 `minigame/src/core/constants.js` 中的 `GAME_VERSION`。
3. **版本变更唯一方式**：仅通过 `npm run set:version -- <x.y.z>` 同步修改 4 处版本号，并运行 `npm run verify:all` 通过四级门禁（含 4 处版本号与双份 `project.config.json` 强一致校验）。
4. **图片素材强制无损/防失真压缩**：新增或修改任何 `minigame/` 内的光栅图片素材后，**必须**执行 `npm run compress:assets` 完成防失真压缩并更新 `design/asset_compression_manifest.json`（由 `npm run verify:all` 按 SHA-256 强校验）。
5. **关卡像素画统一遵循纯色亮面 `1×1`（`<=16×16`）规范**：全 100 关严格保持「1 块骨牌 = 1 颗纯色亮面像素」（使用 `ART_PALETTE` 纯色，严禁打包发糊的 `level_art_4x4.png` / `level_art_4x4.json` 缩图贴图），通过 `npm run verify:all` 全量校验 100 关紧界、D4 去重、零模糊渲染与云端 `MAX_SINGLE_PUSH_CHAIN` 一致性。
