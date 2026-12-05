# 《推出一幅画》AI 美术资产提示词与入库规范（AI Asset Prompt & Pipeline Guide）

> **生效状态**：**唯一有效**的 AI 图像生成、抠图提取、图集打包与无损压缩流水线规范。
> 适用范围：UI 部件、皮肤屋檐与角饰、动态萌宠多帧精灵表、图标与分享图。
> *注*：关卡像素画（`1×1` 纯色亮面 `<= 16×16`）由纯代码色码手工/算法绘制，**严禁**使用 AI 缩图贴图（见 [ADR-001](../DECISIONS.md#adr-001) 与 [`art-and-level-style-guide.md`](art-and-level-style-guide.md)）。

---

## 1. 风格锚点（每次出图必须引用）

所有新生成的 AI 美术部件在构图、线稿、笔触与高光上**必须锚定**以下两张核心参考图（调用 `generate_image` 时优先传入 `ImagePaths` 作为参考）：

1. **主 UI 基准图**：[`design/ui-screens/00_style_reference.jpeg`](../../design/ui-screens/00_style_reference.jpeg)
   - 核心特征：温暖绘本手绘质感（Studio Ghibli × Animal Crossing 治愈暖光）、深暖可可棕闭合外描边（约 `#3b1f0e` ~ `#472414`）、柔和手绘水彩/厚涂渐变、顶部柔光高光与圆润边角。
2. **4 皮肤全集对照图**：[`design/ui-screens/skins_design_sheet_4in1.jpg`](../../design/ui-screens/skins_design_sheet_4in1.jpg)
   - 确保新增皮肤的材质、色温饱和度、屋檐高度比例、萌宠头身比与现有 4 套皮肤严格同宇宙。

### 通用正向风格词（英文，可直接复用）
```text
Cozy Japanese storybook hand-painted game UI art, warm sunlit gouache and soft cel-shading,
crisp closed warm dark-cocoa ink outlines (#3b1f0e), rounded tactile wooden/ceramic craft feel,
consistent with Studio Ghibli and Animal Crossing cozy puzzle aesthetic, pure solid #FFFFFF
background, zero cast drop shadows on the background, no text, no watermark.
```

### 通用负向避坑约束（每次 Prompt 末尾必加）
```text
STRICTLY NO text, NO numbers, NO letters, NO watermark, NO checkerboard background,
NO soft grey floor shadow on white background, NO photorealistic noise, NO neon cyberpunk glow.
```

---

## 2. 分类资产提示词模板与最省 Token 策略

### 2.1 动态萌宠：3×4 单张 12 帧网格精灵表（强制最省 Token 方案）

- **为什么用 3×4 精灵表**：一次性在一张图内生成 3 套皮肤 × 4 种表情姿态（`idle` 待机 / `watch` 专注看牌 / `combo` 欢呼连倒 / `pet` 摸头撒娇）的同相位关键帧，共生成 4 张同构图（Frame A/B/C/D → `ai_skin_mascots_sheet{,_b,_c,_d}.jpg`）即可拼出 **48 帧**流畅手绘动画，大幅降低 AI 生图调用次数且天然保证角色造型一致。
- **单皮肤新增（第 5 套皮肤起）**：改为 **1×4 或 2×4 单表**（一行 4 姿态 × 4 相位 = 16 帧，仅需 2 张 `2×4` 网格图），参考既有 `design/ui-assets/mascots_48frames_sheet.png` 保持相同头身比与描边粗细。
- **Prompt 模板**：
```text
A clean 2x4 sprite sheet grid (2 rows x 4 columns, generous equal white margins between cells,
strictly pure #FFFFFF background, zero grid lines) of ONE adorable chibi storybook mascot:
[<MASCOT_DESCRIPTION>, e.g., cream Shiba Inu wearing a red knit scarf].
Columns left-to-right are 4 poses: (1) idle cozy sitting blink, (2) curious lean-forward watching,
(3) joyful celebrating paws up, (4) blushing happy head-pat closed eyes.
Row 1 is animation phase A; Row 2 is animation phase B (subtle bouncy ear/tail/body motion,
identical character proportions, colors, and closed dark-cocoa outline #3b1f0e).
Square 1:1 framing per character, centered, NO cast shadow, NO background props, NO text.
```

### 2.2 洁净屋檐遮阳棚（动物分离红线）
- **铁律**：屋檐底图**严禁画任何动物角色**（动物必须分离成 1:1 动态帧叠加在屋檐上方，严禁连体绘制导致拉宽压扁变形，见 [ADR-008](../DECISIONS.md#adr-008)）。
- **Prompt 模板**：
```text
Top decorative storybook awning / wooden roof eaves for a cozy mobile puzzle board header,
horizontal banner proportions (width:height ≈ 4.5:1), centered on pure #FFFFFF background.
Theme: [<THEME>, e.g., autumn maple wood eaves with warm lantern scallops and red maple leaves].
STRICTLY NO animals, NO characters, NO faces, NO text, NO board below it.
Crisp closed dark-cocoa outline (#3b1f0e), warm gouache shading matching reference image.
```

### 2.3 骨牌专属徽章 & 画框四角饰件（合图一次生成）
- 将新皮肤的 **2 枚骨牌徽章**（普通牌柔雾底徽章 + 分岔牌特殊徽章）与 **1 枚画框角饰**拼入单张 1×3 白底网格图，保证小尺寸（`18px` 逻辑格内 `0.84~0.90` 占比）下轮廓一眼清晰、无细碎噪点。
- **关键约束**：内部图形简洁高对比、粗暖棕描边、高光集中在左上角，避免 1px 细线在小屏缩糊。

### 2.4 UI 图标与按钮（圆形钮图标 / 徽章 / 奖牌）
- 采用「居中正视 + 略带 15° 立体厚度 + 清晰闭合描边 + 纯白底无投射阴影」，确保自动泛洪抠图零白边、零误抠内部白色高光。

---

## 3. 抠图、打包与强制无损压缩流水线

所有 AI 原图与裁切产物的存放位置与执行顺序如下（严禁把原图直接丢进 `minigame/`）：

```text
1. 原始 AI 出图    → design/ui-assets/ai-raw/         （不打入小游戏包）
2. 泛洪抠图 & 裁切 → design/ui-assets/ai-sprites/     （透明 RGBA PNG，不打入小游戏包）
   - python3 tools/extract_ai_ui_sprites.py           （基础 UI 部件）
   - python3 tools/extract_skin_sprites.py            （皮肤角饰 & 骨牌徽章）
   - python3 tools/extract_mascot_sprites.py          （48 帧萌宠 + 4 张洁净屋檐）
3. 紧凑合图与同步  → minigame/assets/ui_master_spritesheet.png + ui_master_atlas.json
                   → minigame/assets/open_data_icons.png
   - node tools/build-ui-spritesheet.mjs
4. 防失真强制压缩  → 更新 design/asset_compression_manifest.json（SHA-256 强校验）
   - npm run compress:assets
5. 视觉与包体门禁  → npm run test:visual && npm run verify:all
```

### 抠图防白边与压缩防失真机制
- **抠图算法**：使用四边边界泛洪（`remove_white_bg_floodfill` / `matte_region`），保留闭合描边内部的白色皮毛与高光，并对 2px 抗锯齿边缘做颜色去污染。
- **防失真压缩（[`tools/compress-assets.mjs`](../../tools/compress-assets.mjs)）**：PNG 默认无损 `optipng`；仅当 `pngquant` 满足 `RGBA PSNR >= 42 dB`、`maxErr <= 10` 且体积下降 `>= 20%` 时启用视觉无损；任何进入 `minigame/` 的 `.png/.jpg/.jpeg/.webp` 未登记 SHA-256 会被 L4 门禁直接阻断。

---

## 4. 新资产入库前 QA 自检清单

- [ ] 原始图存于 `design/ui-assets/ai-raw/`，未误提交进 `minigame/`；
- [ ] 在深色夜空背景（`#2a2f57`）与浅色羊皮纸背景（`#faf0dc`）下均无白边/灰晕（Halo）；
- [ ] 动态萌宠按 `1:1` 纵横比渲染，屋檐无残留静态动物；
- [ ] 小尺寸骨牌徽章在 `16×16` 棋盘（`18px` 逻辑格）与皮肤弹窗预览中完全一致且可辨识；
- [ ] 已运行 `npm run compress:assets`、`npm run test:visual`、`npm run verify:all` 且主包体积仍满足 [`package-capacity-plan.md`](package-capacity-plan.md) 预算（`<= 4096 KB`）。
