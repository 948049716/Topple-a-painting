# Project Instructions for AI Coding Agents

请先完整阅读根目录 [`AGENTS.md`](./AGENTS.md) 作为唯一开发与交接规范，并严格遵守以下版本号同步铁律：

1. **当前目标版本**：`v1.0.0`（尚未正式上线，所有首发需求与验收进度统一维护在 [`docs/releases/v1.0.0.md`](./docs/releases/v1.0.0.md)）。
2. **严禁擅自修改版本号**：在项目负责人明确下达「升级版本至 `x.y.z`」指令之前，禁止修改 `package.json`、`package-lock.json` 或 `minigame/src/core/constants.js` 中的 `GAME_VERSION`。
3. **版本变更唯一方式**：仅通过 `npm run set:version -- <x.y.z>` 同步修改，并运行 `npm run verify:all` 通过四级门禁（含版本号强一致校验）。
