# [DEPRECATED / 已废弃] 方案 B（`4×4` 精品像素画）工业化美术生产与渲染规范

> [!CAUTION]
> **本文档已于 `v1.0.0` 正式废弃，仅作历史归档参考，严禁再按本文档执行！**
> 原因：`4×4` AI 缩图贴图方案会引入过渡脏色与发糊感，已由纯色亮面 `1×1`（`<= 16×16`）架构全面取代，L4 门禁已明确禁止打包 `level_art_4x4.png` / `level_art_4x4.json`。
> **当前唯一有效规范请阅读**：[`docs/specs/art-and-level-style-guide.md`](./art-and-level-style-guide.md)。

---

> ~~本文档为《推出一幅画》永久有效的关卡像素画生产、切图、打包与渲染技术规范。~~（历史文档，已失效）

---

## 1. 核心架构原则：骨牌网格与像素画解耦

| 维度 | 规范口径 | 原因 |
| :--- | :--- | :--- |
| **可推骨牌网格（玩法层）** | 保持 **`8×8 ~ 12×12`**（单块触控宽 `>= 24px`，竖屏 360px 逻辑宽零误触） | 保障单指滑动手感、转向箭头/分岔星芒清晰可读及 L3 BFS 紧界验证可行 |
| **成画像素密度（表现层）** | 每块骨牌固定对应 **`4×4` 子像素**（整画 **`32×32 ~ 48×48`**） | 达到 GBA /《星露谷物语》级精致绘本像素质感，且每关独立色板（不再受 34 色限制） |
| **先构图、后卡骨牌** | **严禁强套丑陋或带空洞的旧剪影**；先按题材比例选好最舒服的 `W×H` 骨牌比例（如城堡用 `10×12` 竖构图、风景用 `12×9` 横构图），再对齐骨牌生成谜题 | 构图比例决定了「好不好看」的上限，不能只加像素不改造型 |
| **运行时载体与包体预算** | 所有已升级关卡打包为单一**矢量 RLE 像素清单 `minigame/assets/level_art_4x4.json`**（`schemaVersion: 2`，`renderMode: "vector-rle"`，**严禁发小图 PNG 放大**） | 微信真机（iOS CoreGraphics / Android Skia）普遍忽略 `imageSmoothingEnabled = false`，`drawImage` 放大 `36×32` PNG 会严重双线性发糊；改为原生 Retina `fillRect` 水平游程实绘，**绝对零发糊**且单关仅 **`~1.3 KB`**（全 100 关 `~130 KB`，比无损 RGBA PNG 更省空间） |
| **优雅降级** | 未收录进 `level_art_4x4.json` 或尺寸不匹配的关卡，渲染器自动无缝回退至 `2×2` `hdArt` | 支持分批渐进升级，零线上风险 |

---

## 2. 按复杂度分层 + `4×4` 拼盘批量生图管线

严禁对全部关卡逐一单独生图，按题材复杂度分 3 档生产：

| 分层 (`tier`) | 占比 | 适用题材示例 | 生产方式 |
| :--- | :---: | :--- | :--- |
| **`simple`**（简单几何/图标） | ~30% | 爱心、星星、彩虹、樱桃、柠檬、冰棍、气球、钻石、月亮等 | 纯脚本程序化绘制 `4×4` 像素画（带彩色细描边 + 3 阶明暗 + 高光点），**0 次生图** |
| **`sheet_4x4`**（中复杂/复杂具象） | ~60% | 动物、美食甜品、载具、建筑、花卉、风景小景等 | **4×4（16 宫格）拼盘批量生图** → 一张图产出 16 关画风高度统一的底稿 → 跑 `tools/extract-level-art-sheet.py` 自动切图量化 |
| **`hero`**（里程碑招牌关） | ~10% | Lv.10、Lv.20、Lv.50、Lv.54 城堡、Lv.99 海上日出、Lv.100 独角兽等 | 单独生图定构图 + 逐像素手工精修细节，树立全游戏画质标杆 |

> 全 100 关按此分层，实际仅需约 **4～5 张 4×4 拼盘总图** + 少量招牌关即可全部升级，且同一批拼盘内光线、色温、描边粗细天然统一。

---

## 3. `4×4` 拼盘生图 Prompt 标准模板（必遵守）

生成 `4×4`（16 宫格）批量像素画底稿时，统一采用 **1:1 比例**并强制锁定以下视觉要素：

```text
A clean 4x4 uniform grid spritesheet (16 separate icons arranged in 4 rows and 4 columns)
of cozy Japanese storybook pixel art objects, centered in each cell on a flat solid pale
sage-green background (#dce6cc), 48x48 pixel art game sprite aesthetic in the style of
Stardew Valley, MapleStory, and classic GBA RPGs.
Row 1 (left to right): [1: ...], [2: ...], [3: ...], [4: ...].
Row 2 (left to right): [5: ...], [6: ...], [7: ...], [8: ...].
Row 3 (left to right): [9: ...], [10: ...], [11: ...], [12: ...].
Row 4 (left to right): [13: ...], [14: ...], [15: ...], [16: ...].
Strict requirements:
- Warm top-left key sunlight, soft pastel shadows, crisp hue-matched selective colored outlines (NEVER harsh pure black).
- Single cohesive connected silhouette per icon (NO detached floating clouds, sparkles, or stray dots).
- Generous empty #dce6cc margin inside every cell so adjacent icons never touch.
- NO grid border lines, NO cell frames, NO text, NO numbers, NO watermarks, NO drop shadows outside the object.
```

---

## 4. 目录结构与标准制作命令（5 步闭环）

```text
design/level-art/
├── manifest.json                 # 全量升级登记表（记录 tier / gridW / gridH / 来源说明）
├── sheets/                       # 4x4 批量 AI 源图与对应 *.spec.json（仅留存 design/，不进小游戏包）
│   └── template_4x4.spec.json
├── sprites/                      # 标准化单关成品 PNG：`lv001.png` ~ `lv100.png`（严格 W*4 × H*4，<=64 色）
└── qa/                           # 自动导出的前后对比 + 骨牌格网验收图与掩码 JSON
```

### 标准迭代操作流程

1. **生成/准备单关 `4×4` 精灵图**：
   - 若为 `sheet_4x4` 批次：把生图放进 `design/level-art/sheets/batch_XX_4x4.jpg`，复制 `template_4x4.spec.json` 填好 16 关的 `levelId / row / col / gridW / gridH`，执行：
     ```bash
     python3 tools/extract-level-art-sheet.py design/level-art/sheets/batch_XX.spec.json
     ```
   - 肉眼核验自动生成的 `design/level-art/qa/batch_XX_qa.png`（确认无锯齿杂点、无剪影断联、内部镂空干净、视觉清晰可爱）。
2. **若调整了关卡剪影（重构图）**：
   - 将 `design/level-art/qa/batch_XX_masks.json` 里提取出的 `art` 掩码同步回关卡源稿并更新 `design/level-art/manifest.json`；
   - 执行重新生成紧界谜题（`npm run gen:levels` 或 `generateOneLevel`）。
3. **编译并校验方案 B 零模糊矢量 RLE 图集**：
   ```bash
   npm run build:level-art
   ```
   该命令自动执行：
   - 校验每张 `lvXXX.png` 尺寸严格等于 `(W * 4) × (H * 4)`、独立色数 `<= 64`；
   - 校验所有空白骨牌格内 **0 不透明像素**（零越界溢色）；
   - 校验所有有效骨牌格内 **`>= 4 / 16` 不透明像素**（零近空骨牌）；
   - 编码为单字节游程压缩（1-byte RLE）+ 紧凑十六进制色板并自检往返解码 100% 精确，输出 `minigame/assets/level_art_4x4.json`（自动清理遗留 `level_art_4x4.png`）。
4. **全量四级门禁验收（提交前必跑）**：
   ```bash
   npm run verify:all
   ```

---

## 5. 运行时渲染架构与微信真机防模糊铁律

- **图集模块**：[`minigame/src/renderer/level-art-atlas.js`](../../minigame/src/renderer/level-art-atlas.js)（`LevelArtAtlas`），在 [`minigame/src/main.js`](../../minigame/src/main.js) 启动 `Promise.all` 并发预加载；
- **防模糊铁律（真机实测验证）**：**严禁**将 `32×32 ~ 48×48` 小像素 PNG 直接用 `drawImage` 放大（微信真机忽略 `imageSmoothingEnabled = false` 会双线性糊成色斑）；运行时一律通过纯 JS 解码 `level_art_4x4.json` 的 RLE 像素流，直接调用原生 Retina 物理分辨率的 **`ctx.fillRect()`** 水平游程绘制；
- **全场景自动生效**：
  - 局内逐块翻牌与静态缓存：[`drawCellTile`](../../minigame/src/renderer/board-renderer.js) → `LevelArtAtlas.drawCell`（直接 `fillRect` 写入 Retina `settledCache`，绝不发糊）；
  - 通关波浪融合与成画定格：[`ensureFusedCache`](../../minigame/src/renderer/board-renderer.js) → `LevelArtAtlas.drawFull`（整数像素对齐 `fillRect` 烘焙至 Retina `fusedCache`）；
  - 选关画廊、启动加载页、全家福海报：[`drawMiniArt`](../../minigame/src/renderer/ui-widgets.js) → `LevelArtAtlas.drawMini`（按真实设备 `dpr * scale` 一次性用 `fillRect` 烘焙原生清晰离屏缩略图缓存，滚动 60 FPS 零模糊零掉帧）。
- **L4 门禁守护**：[`tools/verify-minigame.mjs`](../../tools/verify-minigame.mjs) 自动拦截任何残留的 `level_art_4x4.png`，并强校验 `level_art_4x4.json` 中每关 `schemaVersion === 2`、`renderMode === "vector-rle"`、`scale === 4`、尺寸匹配且 RLE 解码完整无损。
