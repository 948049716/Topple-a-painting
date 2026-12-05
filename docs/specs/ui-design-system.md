# 《推出一幅画》UI 设计系统规范（UI Design System）

> **生效状态**：**唯一有效**的 UI 视觉与组件规范，与代码唯一真源 [`minigame/src/renderer/ui-tokens.js`](../../minigame/src/renderer/ui-tokens.js) 1:1 映射。
> 视觉基准图：[`design/ui-screens/00_style_reference.jpeg`](../../design/ui-screens/00_style_reference.jpeg) 与 4 皮肤合集 [`design/ui-screens/skins_design_sheet_4in1.jpg`](../../design/ui-screens/skins_design_sheet_4in1.jpg)。

---

## 1. 核心美学锚点与铁律

- **整体气质**：**午后暖木画室 + 手绘童话绘本**（深靛夜空画布 `#2a2f57 → #3d4476 → #2b3059` 衬托暖羊皮纸 `#faf0dc` 与栗木/胡桃木画框、红白遮阳棚、3D 枕状糖果胶囊按钮与金边圆徽章）。
- **硬门禁（L4 静态拦截）**：
  1. [`minigame/src/renderer/`](../../minigame/src/renderer/) 下所有 `.js` 文件（仅豁免真源 [`ui-tokens.js`](../../minigame/src/renderer/ui-tokens.js) 与动态色板接缝 [`art-contour.js`](../../minigame/src/renderer/art-contour.js)）**严禁硬编码任何 `#hex` 或 CSS `rgb(...)` / `rgba(...)` 颜色字面量**；动态透明度统一调用 `rgba(UI_RGB.<key>, alpha)`。
  2. **严禁**裸写 `ctx.fillText('...★...')`，所有含星星图标的文案必须走 [`drawRichText`](../../minigame/src/renderer/ui-widgets.js) 渲染 AI 金星精灵 `icon_star_gold`（开放数据域从 `open_data_icons.png` 裁取）。
  3. **严禁**使用 `ctx.shadowBlur` 与 `ctx.createRadialGradient`（微信 iOS/低端机性能与兼容红线，L4 拦截）。
- **开放数据域例外**：[`minigame/openDataContext/index.js`](../../minigame/openDataContext/index.js) 运行于微信隔离沙箱，无法导入主域 ES Module，允许自包含少量与 `UI_COLORS` 对齐的羊皮纸/木框色值，修改主域弹窗配色时须人工同步该文件。

---

## 2. 设计令牌体系（映射 `ui-tokens.js`）

### 2.1 核心色板（`UI_COLORS` & `UI_RGB`）

| 语义分组 | 令牌路径 | 关键色值 | 使用场景 |
| :--- | :--- | :--- | :--- |
| **画室背景** | `UI_COLORS.backdrop.*` | `skyTop #2a2f57` / `skyMid #3d4476` / `skyBot #2b3059` / `modalScrim rgba(14,16,36,0.64)` | 主屏夜空渐变、物理清屏底色、弹窗暗幕 |
| **羊皮纸底面** | `UI_COLORS.surface.*` | `parchment #faf0dc` / `parchmentCard #f5e8d0` / `parchmentRow #f4e6ce` / `parchmentRowMe #fff0cf` | 弹窗面板底纸、排行行卡、设置卡片、信息条 |
| **深暖棕墨水** | `UI_COLORS.ink.*` | `primary #4a2b17` / `secondary #8b6340` / `body #855c39` / `muted #a07953` / `woodStroke #3a1e0e` | 羊皮纸上所有主标题、正文、次级说明与粗描边 |
| **浅色反白字** | `UI_COLORS.ink.inverse*` | `inverse #ffffff` / `inverseCream #fffaf0` / `inverseGold #ffe1a6` / `inverseFooter #cfd4f2` | 彩色胶囊钮文字、木牌标题、夜空底部版本号 |
| **状态与强调** | `UI_COLORS.status.*` | `success #43a858` / `warning #d6932b` / `accentOrange #e87c1e` / `accentGold #f3c368` / `dangerRedDot #e63329` | 开关开态、已通关/签到印章、红点提醒、高亮标签 |
| **枕状胶囊按钮** | `PILL_PALETTES.{orange,green,wood,disabled}` | 橙 `#f7a542→#d16310` / 绿 `#6cbd71→#3a8241` / 木 `#a56748→#8a503a` / 灰 `#8a786b→#645449` | 主 CTA（下一关/开始/回到进度）、积极确认（保存/领奖）、次级木钮、禁用态 |
| **皮肤联动令牌** | `SKIN_PANEL_PAPER` / `WIN_MAT_COLORS` / `SPECIAL_TILE_PALETTES` / `SKIN_FRAME_PALETTES` / `SKIN_AMBIENT_PALETTES` | 全部覆盖 `warm_wood` / `starlight_whale` / `sakura_cat` / `bamboo_panda` | 局内卡片底纸、完画装裱衬纸、重骨牌与桥牌配色、木框/竹框/星空框与氛围微粒 |

### 2.2 字阶与字体（`UI_TYPOGRAPHY`）

全局唯一字体：**ChillRoundGothic Bold**（寒蝉圆黑体，`minigame/assets/game_font.ttf`），经 [`fontSpec(size, weight)`](../../minigame/src/renderer/ui-atlas.js) 输出，严禁混入系统默认衬线或黑体字族。

| 令牌名 | 逻辑字号 (`px`) | 典型场景 |
| :--- | :---: | :--- |
| `heroTitle` | `38` | 启动页 3D 浮空圆体主标题（无木板底） |
| `comboHigh` / `comboBase` | `25` / `23` | 局内爽快连锁大横幅（`×N 连倒!`） |
| `winName` | `19` | 过关面板画作正式名 |
| `modalTitle` | `17` | 弹窗顶部悬挂木牌标题 |
| `signTitle` | `14` | 局内/选关顶部木牌标题（超长时由 `fitSingleLine` 自动缩字号，绝不溢出） |
| `buttonLg` / `buttonMd` / `buttonSm` | `13` / `12` / `11` | 大/中/小 3D 胶囊按钮文案 |
| `body` / `sub` / `caption` | `12` / `10.5` / `10` | 卡片标题、正文说明、辅助标签 |
| `micro` / `badge` / `footer` | `9` / `8.5` / `9.5` | 编号徽章、提示角标、底部轻量版本号 |

### 2.3 圆角、间距与动效节奏（`UI_RADII` / `UI_SPACING` / `UI_MOTION`）

| 类别 | 关键令牌与数值 |
| :--- | :--- |
| **圆角 (`UI_RADII`)** | `pill: 14`（胶囊按钮）、`card: 12`（主卡片/面板）、`row: 10` / `galleryCard: 10`（列表行/选关卡片）、`badge: 8`（小徽章）、`frame: 6`（完画香槟金画框）、`scrollbar: 2` |
| **间距与安全区 (`UI_SPACING`)** | `screenPadX: 12`、`modalPadX: 14`、`modalInnerPadX: 16`、`row1SafeRightMax: 198`、`row2CapsuleGap: 10`、`toolbarGap: 8`、`cardGap: 6` |
| **动效 (`UI_MOTION`)** | `splashDurationMs: 1850`、`modalPopMs: 195`、`endPanelPopMs: 190`、`toastDurationMs: 1650`、`boardIntroMs: 340`、`undoBounceMs: 260`、`winSettleMs: 460` |

---

## 3. 微信真机布局与安全区红线

1. **顶部双行防遮挡布局**（见 [ADR-005](../DECISIONS.md#adr-005)）：
   - 微信真机会在系统胶囊左侧动态叠加约 `82px` 宽的「🎮 更多游戏」胶囊，该宽度**不在** `wx.getMenuButtonBoundingClientRect()` 返回值内。
   - **第一行（标题行）**：严格限制在左半屏 **`x < 198`**（`UI_SPACING.row1SafeRightMax`），右侧完全留空。
   - **第二行（功能行）**：所有圆形功能钮（排行 / 皮肤 / 音效 / 设置）与推力牌指示统一排布于系统胶囊底边向下 `>= 10px`（`UI_SPACING.row2CapsuleGap`）。
2. **底部合规页脚分工**：
   - 启动页（`splash-screen.js`）：底部 2 行 32 字《健康游戏忠告》+ 版本号。
   - 选关页 & 局内页（`drawComplianceFooter`）：**仅保留**居中轻量版本号 `v${GAME_VERSION}`，严禁堆叠适龄标或忠告长文。
   - 设置与关于弹窗（`info-overlay.js`）：保留完整 `CADPA 8+` 与《健康游戏忠告》卡片；底部三钮坐标与原生透明 `wx.createFeedbackButton` / `wx.createUserInfoButton` 严格 1:1 对齐。
3. **自适应视口覆盖**：
   - 必须同时兼容小屏 `360×640`、主流全面屏 `390×844` 与宽屏 iPad `768×1024`（见视觉回归基线第 02、04、14 号场景）；棋盘保证 `MIN_CELL_PX = 18`，16×16 网格在 `360px` 逻辑宽下自适应间隙 `1.5~3px` 零溢出。

---

## 4. 标准组件目录（禁止重复造轮子）

新增任意界面或弹窗，必须优先复用 [`minigame/src/renderer/ui-widgets.js`](../../minigame/src/renderer/ui-widgets.js) 与 [`board-decor.js`](../../minigame/src/renderer/board-decor.js) 提供的标准组件：

| 组件函数 | 所在模块 | 用途与约束 |
| :--- | :--- | :--- |
| `drawModalBackdrop` | `ui-widgets.js` | 全屏统一弹窗容器（暗幕 + 羊皮纸主框 + 顶部悬挂木牌 + 右上角圆形关闭钮 + `modalPopMs` 弹出缓动） |
| `drawWoodBtn` / `drawStorybookPill` | `ui-widgets.js` | 3D 枕状立体胶囊按钮，仅允许 `orange` / `green` / `wood` / `disabled` 四种变体，内置按压回弹位移 |
| `drawWoodCircleBtn` | `ui-widgets.js` | 圆形木质功能钮（AI 图集图标优先、矢量回退 + 红点提醒位） |
| `drawHangingWoodSign` | `ui-widgets.js` | 顶部悬挂木牌标题，内部已接入 `fitSingleLine` 自动缩字号防溢出 |
| `drawRichText` / `drawOutlinedText` | `ui-widgets.js` / `ui-atlas.js` | 带 `★ → icon_star_gold` 富文本渲染与描边圆体文字 |
| `drawBoardFrame` / `drawSkinAmbientBackdrop` | `board-decor.js` | 4 皮肤棋盘外框、屋檐遮阳棚、四角饰件、槽位压纹与氛围微粒层 |
| `drawMiniArt` / `drawMiniSilhouette` | `ui-widgets.js` | 画廊卡片、全家福海报与未通关剪影预览（含自动细可可轮廓 `#3b2216`） |

---

## 5. 全 4 套皮肤视觉和谐原则

1. **皮肤层级梯度**：
   - `warm_wood`（默认）：朴素经典暖木 + 红白条纹遮阳棚 + 四角黄铜铆钉，**不放动态萌宠**。
   - `starlight_whale` / `sakura_cat` / `bamboo_panda`：各自独立屋檐底图 + 顶部 `mascotGap` 预留位 + 1:1 比例 16 帧动态萌宠 + 专属骨牌徽章（普通/分岔）+ 专属重骨牌/桥牌配色 + 专属氛围微粒 + 专属完画装裱衬纸。
2. **禁止「一刀切降级」**：修改任何画幅、HUD 或交互功能时，严禁按棋盘尺寸条件关闭皮肤徽章或强行拉平为默认木框。

---

## 6. UI 视觉回归测试流程

修改 [`minigame/src/renderer/`](../../minigame/src/renderer/) 下任意文件后，**必须**执行视觉截图回归：

```bash
# 比对全部 14 个核心场景（4 皮肤 + 4 弹窗 + 启动页 + 360/390/768 视口）
npm run test:visual

# 仅当负责人确认视觉改版为预期变更后，刷新黄金基线图（design/visual-baselines/*.png）
npm run test:visual:update
```

- 验收门槛：重构/修 Bug 类变更应保持 **14/14 场景 `0.0000%` 像素差异**；有意识的 UI 改版须人工肉眼核对 `tmp-visual-diffs/` 中差异图后再执行 `test:visual:update` 提交新基线。
