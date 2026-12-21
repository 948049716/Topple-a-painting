# Project Instructions for AI Coding Agents

请先完整阅读根目录 [**`AGENTS.md`**](./AGENTS.md)（精简总纲 `< 10 KB`）与 [**`docs/DECISIONS.md`**](./docs/DECISIONS.md)（已锁定 ADR 决策），按任务类型查阅 `docs/specs/` 对应唯一规范：

1. **版本锁与决策边界**：当前版本 `v1.0.0`（进看板见 [`docs/releases/v1.0.0.md`](./docs/releases/v1.0.0.md)），**严禁擅自修改版本号**（仅负责人明确发版时走 `npm run set:version -- <x.y.z>`）；涉及商业化、新机关、推翻 ADR、存档/云表破坏性变更或新增分包须**先请示负责人**。
2. **UI 设计系统与视觉回归**：渲染改动必须先读 [`docs/specs/ui-design-system.md`](./docs/specs/ui-design-system.md)，所有颜色/字阶/圆角/动效走 `minigame/src/renderer/ui-tokens.js`（L4 强拦截硬编码 `#hex`/`rgba()` 与裸 `★`），完成后运行 `npm run test:visual` 验证 14 场景截图。
3. **像素画与关卡硬门禁**：新增/重绘关卡必读 [`docs/specs/art-and-level-style-guide.md`](./docs/specs/art-and-level-style-guide.md)（废弃 `4×4` 方案 B 已归档于 `docs/archive/` 严禁参考）；纯色 `1×1`（`<=16×16`、`<=7` 色、`<=10%` 浑浊接缝、0 豁免、分岔 `<=25%`）；**禁跑全量 `gen:levels`**，改关统一走 `npm run regen:levels -- --ids=<id>` 并刷新 `npm run render:sheets`。
   画稿任务按 `docs/specs/art-and-level-style-guide.md` §4～5 对照第三轮样例。改前跑 `npm run review:art -- --ids=4,13 --out=before`（换成目标关号）。先审去名小图，再审剪影和放大图，改后用 `--base=before --out=final` 对照。没做独立盲测就标待盲测。
4. **全 4 套皮肤兼容与文案合规**：任何渲染/布局/交互/音效改动必须完整兼容 4 套皮肤（新增第 5+ 套走 [`docs/specs/skin-authoring-guide.md`](./docs/specs/skin-authoring-guide.md)）；文案遵循 [`docs/specs/copywriting-guide.md`](./docs/specs/copywriting-guide.md)（L4 拦截诱导分享与违禁词），改中文后必跑 `npm run build:font`（`MISSING_CJK=0`）。
5. **资产、架构与门禁**：新光栅图必跑 `npm run compress:assets`；代码遵循 [`docs/specs/code-conventions.md`](./docs/specs/code-conventions.md)（新模块 `<=500` 行，L4 棘轮拦截）；提交前必跑 `npm run verify:all` 全绿。
