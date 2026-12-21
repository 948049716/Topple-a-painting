# GitHub Copilot Instructions — 《推出一幅画》

Before making any code, UI, art, or level changes in this repository, read and strictly follow:
1. [`AGENTS.md`](../AGENTS.md) — concise engineering, compliance, version-lock, decision boundaries & spec index.
2. [`docs/DECISIONS.md`](../docs/DECISIONS.md) — locked ADRs (do not re-introduce rejected schemes).
3. Task-specific specs under `docs/specs/`: [`ui-design-system.md`](../docs/specs/ui-design-system.md), [`art-and-level-style-guide.md`](../docs/specs/art-and-level-style-guide.md), [`copywriting-guide.md`](../docs/specs/copywriting-guide.md), [`skin-authoring-guide.md`](../docs/specs/skin-authoring-guide.md), [`ai-asset-prompt-guide.md`](../docs/specs/ai-asset-prompt-guide.md), [`mechanics-spec.md`](../docs/specs/mechanics-spec.md), [`code-conventions.md`](../docs/specs/code-conventions.md).
4. [`docs/releases/v1.0.0.md`](../docs/releases/v1.0.0.md) — current release checklist.

Follow sections 4–5 of `docs/specs/art-and-level-style-guide.md` for pixel art. Start with `npm run review:art -- --ids=4,13 --out=before` (replace the IDs). Compare the final pack with `--base=before --out=final`. Use the third-round examples. Report independent blind review as pending until performed.

Non-negotiable guardrails (enforced by `npm run verify:all` + `npm run test:visual`):
- **Never bump versions** without explicit owner instruction (only via `npm run set:version -- <X.Y.Z>`). Ask the owner first before adding new mechanics, skins, subpackages, changing monetization/compliance, or reversing any ADR.
- **UI Tokens & Visual Parity**: no literal `#hex` or `rgb()/rgba()` in `minigame/src/renderer/**` (use `ui-tokens.js`; only `ui-tokens.js` and `art-contour.js` are exempt); no raw `★` in `fillText()` (use `drawRichText`). Run `npm run test:visual` after renderer edits.
- **Art & Level Consistency**: pure `1×1` (`<= 16×16`) solid pixels only, `<= 7` colors, `<= 10%` muddy seams, `0` exemptions in `design/level_style_baseline.json`, `splitRatio <= 25%`, `Lv.1–50` core mechanics only. Never run full-pack `npm run gen:levels` — edit `design/levels/*.src.mjs` and run `npm run regen:levels -- --ids=<id1,id2>`, update `seed`, and run `npm run render:sheets`.
- **Full 4-skin compatibility**: every renderer/HUD/board/audio change must preserve `warm_wood`, `starlight_whale`, `sakura_cat`, and `bamboo_panda`.
- **WeChat safety & architecture**: zero `window.`/`document.`/`eval`/`createRadialGradient`/`shadowBlur`/`wx.createOffscreenCanvas`; no chained WebAudio `.connect()`; zero incentivized-share copy; new `minigame/src` modules `<= 500` lines; compress new raster images via `npm run compress:assets`; rebuild font via `npm run build:font` after Chinese text edits; keep main package `<= 4096 KB`.
- Always finish with `npm run verify:all` passing all 4 gates.
