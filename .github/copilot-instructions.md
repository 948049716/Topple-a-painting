# GitHub Copilot Instructions — 《推出一幅画》

Before making any code, art, or level changes in this repository, read and strictly follow:
1. [`AGENTS.md`](../AGENTS.md) — engineering, WeChat Mini-Game compliance, version sync, asset compression & 4-skin compatibility redlines.
2. [`docs/specs/art-and-level-style-guide.md`](../docs/specs/art-and-level-style-guide.md) — the **sole authoritative** pixel-art & level-design style guide (replaces retired `4×4` Scheme B).
3. [`docs/releases/v1.0.0.md`](../docs/releases/v1.0.0.md) — current release checklist.

Non-negotiable guardrails (enforced by `npm run verify:all`):
- **Never bump versions** without explicit owner instruction (only via `npm run set:version -- <X.Y.Z>`).
- **Art & Level Consistency (Style Ratchet Gate)**: pure `1×1` (`<= 16×16`) solid pixels only, `<= 7` `ART_PALETTE` colors, `<= 10%` muddy seams, `<= 40%` outer `K` border, 0 islands, no accidental faces on inanimate objects, `splitRatio <= 25%`, `Lv.1–50` core mechanics only.
- **Never run full-pack `npm run gen:levels` to edit levels** — edit `design/levels/*.src.mjs` and run `npm run regen:levels -- --ids=<id1,id2>`, update `seed`, prune `design/level_style_baseline.json` when redrawing legacy levels, and run `npm run render:sheets`.
- **Full 4-skin compatibility**: every renderer/HUD/board/audio change must keep `warm_wood`, `starlight_whale`, `sakura_cat`, and `bamboo_panda` intact.
- **WeChat safety**: zero `window.`/`document.`/`eval`/`createRadialGradient`/`shadowBlur`/`wx.createOffscreenCanvas`; no chained WebAudio `.connect()`; compress new raster images via `npm run compress:assets`; rebuild font via `npm run build:font` after Chinese text edits; keep main package `<= 4096 KB`.
- Always finish with `npm run verify:all` passing all 4 gates.
