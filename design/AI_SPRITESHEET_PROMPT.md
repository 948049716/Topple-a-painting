# 单次生成全量 UI 精灵图 Prompt & 自动裁切工作流（最少生成次数原则）

> 遵循**最少生成次数原则**：仅需 **1 次**生图即可覆盖全游戏木质 UI 部件与骨牌，再通过 [`tools/slice_ui_atlas.py`](../tools/slice_ui_atlas.py) 一键完成白底泛洪去背（不伤内部白色高光/白瓷砖）与连通域自动裁切。

## 1. 单张超级精灵图推荐 Prompt（配合参考图 `design/ui-screens/00_style_reference.jpeg`）

* **画幅比例**：`4:3`
* **参考图**：`design/ui-screens/00_style_reference.jpeg`
* **提示词**：

```text
Create ONE ultra-clean, tightly organized 2D mobile game UI master sprite sheet strictly matching the exact carved brown wood, red-and-cream striped scalloped awning, olive-sage felt, and chunky matte-glossy 3D domino art style of the reference image, with every single sprite cleanly separated by wide margins on a pure flat solid white background (#FFFFFF) for automatic cropping (NO overlapping items, NO grid lines, NO text, NO letters, NO numbers, NO watermarks). Arrange into 4 neat horizontal rows:
Row 1: blank carved brown wooden hanging signboard suspended by two vertical wooden ropes with golden brass rings; horizontal red-and-cream striped scalloped cafe awning strip (7 scallops); blank carved wooden square game board frame with olive-sage center; blank carved wooden horizontal header banner.
Row 2: nine evenly spaced circular carved wooden icon buttons with cream icons (trophy, artist palette, speaker sound, speaker muted, gear, back left arrow, X close, share icon, question mark).
Row 3: three blank horizontal rounded pill buttons (carved brown wood pill, bright tangerine orange pill, forest green pill), small glossy red notification dot, three shiny circular medals (gold, silver, bronze, blank centers), green toggle switch ON, gray toggle switch OFF, blank cream undo arrow icon, glowing yellow lightbulb icon, cream circular reset arrow icon.
Row 4: chunky square 1x1 rounded 3D game blocks matching the reference: cream vertical two-pip domino, sky-blue UP arrow block, sky-blue RIGHT arrow block, sky-blue DOWN arrow block, sky-blue LEFT arrow block, bright orange four-way cross arrow block, small muted blue square token, small cream square token, and glossy rounded square pixel tiles in coral red, bright orange, sunny yellow, leaf green, sky blue, soft pink, warm cream, tan, brown, dark espresso, and ivory white. Crisp dark-brown outlines, flat pure #FFFFFF background only.
```

## 2. 一键自动抠图 + 裁切命令

### 模式 A：从当前确定性主精灵图精准裁切全部 61 个透明 PNG（已执行）

```bash
node tools/build-ui-spritesheet.mjs
python3 tools/slice_ui_atlas.py --mode manifest
# 输出至 design/ui-assets/slices/（含 slices_manifest.json 与 _slices_contact_sheet.png）
```

### 模式 B：对 AI 生成的白底超级精灵图自动去背 + 连通域裁切

```bash
python3 tools/slice_ui_atlas.py \
  --mode auto-cut \
  --sheet design/ui-assets/ai-raw/ai_ui_mega_spritesheet.jpg \
  --out design/ui-assets/slices-ai
# 自动输出：全部透明底 sprite_01.png ... sprite_NN.png + _debug_boxes.png 核验图 + auto_cut_manifest.json
```
