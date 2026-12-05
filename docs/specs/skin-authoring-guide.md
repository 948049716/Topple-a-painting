# 《推出一幅画》新增主题皮肤 10 步全链路指南（Skin Authoring Guide）

> **生效状态**：新增第 5 套及以后主题皮肤（或调整既有 4 套皮肤资产）的**唯一标准作业流程**。
> 核心红线：**全皮肤兼容铁律**——每套皮肤必须完整打通数据、令牌、贴图、框饰、动态萌宠、骨牌、音效、云端核验与单测，严禁做「半残皮肤」。

---

## 0. 既有 4 套皮肤口径对照

| `id` | 名称 | 解锁方式 (`unlockType`) | 音效风格 (`soundStyle`) | 萌宠动画 |
| :--- | :--- | :--- | :--- | :--- |
| `warm_wood` | 暖木绿呢 | `default`（默认拥有） | `wood`（清脆木牌） | 无（经典红白遮阳棚） |
| `starlight_whale` | 星海小鲸鱼 | `free_gift`（限时免费领） | `musicbox`（清澈八音盒） | 16 帧（4 姿态 × 4 相位） |
| `sakura_cat` | 粉樱猫猫屋 | `checkin`（云端累计签到 3 天） | `marimba`（温润木琴） | 16 帧（4 姿态 × 4 相位） |
| `bamboo_panda` | 翠竹熊猫院 | `level_clear`（通关第 30 关） | `bamboo`（空灵竹韵） | 16 帧（4 姿态 × 4 相位） |

> **合规红线**：新增皮肤的 `unlockType` **严禁**绑定分享/转发/邀请奖励；只允许 `free_gift`、`checkin`、`level_clear`、`gold_frames` 或云端 `redeem_codes` 兑换。

---

## 1. 新增一套主题皮肤的 10 步必检清单

### Step 1：类型定义（`types/domain.d.ts`）
- 检查 [`types/domain.d.ts`](../../types/domain.d.ts) 中 `SkinDef` 的 `soundStyle`、`slotMotif`、`unlockType` 联合类型；如新增音效风格或槽位压纹，在此扩展类型，保证 `npm run check:types` 零报错。

### Step 2：核心皮肤注册表（`minigame/src/core/constants.js`）
- 在 `SKINS` 数组中追加新皮肤条目，完整填写：
  - `id`、`name`、`soundName`、`unlockType`、`unlockTarget`、`unlockDesc`
  - 画室背景 `bgTop`/`bgBottom`、外框主色 `frameOuter`/`frameShadow`、桌布绿呢 `feltBg`/`feltBgBot`/`feltDot`
  - 槽位压纹 `slotFill` + `slotMotif`
  - 图集精灵名 `frameSprite`、`awningSprite`、`normalEmblem`、`splitEmblem`
  - 骨牌渐变三色组：`normalTop/Bot/Edge` + `pipColor`、`turnTop/Bot/Edge/Icon`、`splitTop/Bot/Edge/Icon`
  - 粒子色组 `particleColors`（4 色）与 `soundStyle`

### Step 3：UI 设计令牌注册（`minigame/src/renderer/ui-tokens.js`）
- 在以下 **6 个强制对象**中同步添加新皮肤 `id`（由 [`tests/governance.test.mjs`](../../tests/governance.test.mjs) 自动校验全覆盖）：
  1. `SKIN_PANEL_PAPER[id]`（局内 HUD 羊皮纸底色）
  2. `WIN_MAT_COLORS[id]`（过关完画装裱纸面衬底）
  3. `SPECIAL_TILE_PALETTES[id]`（重骨牌 `2`/`2c` 与桥牌 `=` 专属 15 色组）
  4. `SKIN_FRAME_PALETTES[id]`（棋盘/弹窗外框材质色阶）
  5. `SKIN_AMBIENT_PALETTES[id]`（氛围雾层 `veil` 与漂浮微粒颜色）
  6. `UI_COLORS.mascot.fxColors[id]`（萌宠互动特效 3 色，有萌宠的皮肤必填）

### Step 4：AI 美术资产生产、抠图与图集打包
- 严格按 [`ai-asset-prompt-guide.md`](ai-asset-prompt-guide.md) 生产并提取：
  - 洁净无动物屋檐 `skin_awning_<id>`（宽横幅）
  - 2 枚骨牌徽章 `domino_<short>_normal`、`domino_<short>_split`
  - 1 枚画框四角饰件 `ornament_<short>`
  - 若带动态萌宠：16 帧（`idle`/`watch`/`combo`/`pet` × 4 帧）`mascot_<id>_<pose>_{0,1,2,3}`（1:1 比例）
- 跑完 `extract_*.py` → `node tools/build-ui-spritesheet.mjs` → `npm run compress:assets`。
- **包体容量检查**：见 [`package-capacity-plan.md`](package-capacity-plan.md)。若主包剩余裕量 `< 400 KB`，须先请示负责人启用 `subpackages/skin_packs/` 懒加载分包，切勿硬塞超 4 MB 红线。

### Step 5：棋盘框饰、槽位压纹与氛围层（`minigame/src/renderer/board-decor.js`）
- 在 `drawRecessedSlotMotif` 中为新的 `slotMotif` 补充压纹路径（若复用已有 motif 可跳过）；
- 在 `drawSkinFrameDecor`、`drawBoardFrame` 与 `drawSkinAmbientBackdrop` 中接入新皮肤的角饰、屋檐与氛围微粒，严禁引入硬编码色值（全部读 `ui-tokens.js`）。

### Step 6：骨牌缓存与皮肤弹窗预览一致（`domino-cache.js` & `skins-overlay.js`）
- 验证 [`DominoCache`](../../minigame/src/renderer/domino-cache.js) 在小格（`18px`）与大格（`48px`）下均正确绘制 `normalEmblem`、`splitEmblem`、3D 转向箭头、重骨牌与桥牌；
- 验证 [`drawSkinsOverlay`](../../minigame/src/renderer/overlays/skins-overlay.js) 的试听按钮、解锁进度条与预览骨牌与局内 100% 一致（并确认皮肤弹窗纵向滚动可顺畅浏览新卡片）。

### Step 7：动态萌宠物理联动（`minigame/src/renderer/mascot-controller.js`）
- 若新皮肤含动态萌宠：在 `mascot-controller.js` 中注册其锚点偏移/呼吸微摆参数与点击互动特效类型（爱心/星芒/竹叶/新特效），确认拖拽、连倒、过关、失败、撤回、提示、摸头 7 类事件均有响应且严格保持 `1:1` 纵横比。

### Step 8：G 调五声音阶治愈音效（`minigame/src/audio/sound-engine.js`）
- 为新 `soundStyle` 编写 `playClack` 音色分支与 `playMascotSound` 萌宠互动叫声，音高锁定 **G 大调五声音阶**与 BGM《微风画室》和谐共振；
- **iOS WebAudio 铁律**：所有 `.connect()` 逐行独立调用并包 `try/catch`，严禁链式 `.connect().connect()`。

### Step 9：云函数白名单与存档同步（`cloudfunctions/gameApi/core.js` & `save.js`）
- 在 [`cloudfunctions/gameApi/core.js`](../../cloudfunctions/gameApi/core.js) 的 `ALL_SKIN_IDS` 中加入新皮肤 `id`；
- 若采用服务端校验的解锁条件（签到/通关/兑换），同步在 `core.js` 的 `mergeUserDoc` / 对应 action 与 `tests/cloud.test.mjs` 中补齐防篡改校验。

### Step 10：字库、回归单测与视觉基线验收
1. 运行 `npm run build:font` 确认新皮肤名称/说明文字 `MISSING_CJK=0`；
2. 在 [`tests/core.test.mjs`](../../tests/core.test.mjs) 皮肤回归测试与 [`tests/readability.test.mjs`](../../tests/readability.test.mjs) 中确认新皮肤全覆盖；
3. 在 [`tools/visual-regression.py`](../../tools/visual-regression.py) 中追加新皮肤局内截图场景，跑 `npm run test:visual:update` 并肉眼验收后执行 `npm run verify:all` 全绿。
