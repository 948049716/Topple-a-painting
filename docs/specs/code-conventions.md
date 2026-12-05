# 《推出一幅画》代码架构与工程开发规范（Code Conventions）

> **生效状态**：**唯一有效**的模块化架构、代码分层、JSDoc 类型检查与文件行数棘轮规范。
> 零构建依赖（原生 ES Module + 外置 `tsc -p jsconfig.json --noEmit` 强校验），所有规范由 `npm run verify:all`（L1～L4）自动守护。

---

## 1. 五层目录架构与单向依赖铁律

```text
minigame/src/
├── core/        # L0 纯逻辑内核（constants / simulator / hint / engine / save / leaderboard / daily-challenge）
├── services/    # L1 云同步与外设服务（cloud-sync）— 仅依赖 core & platform 接口
├── audio/       # L1 音频引擎（sound-engine）— 仅依赖 core/constants & platform
├── platform/    # L1 微信/浏览器平台适配（wx-adapter）— 封装全部 wx.* API 特性检测
├── renderer/    # L2 纯 Canvas 2D 渲染层（ui-tokens / ui-atlas / ui-widgets / board-* / screens/* / overlays/*）
└── app/         # L3 输入与动作编排（input-controller / action-dispatcher）+ 入口 main.js
```

### 依赖方向红线
1. **`core/` 严禁导入 `renderer/`、`app/`、`audio/` 或 `platform/`**（保持纯 JS 可在 Node `node --test` 零 Mock 直接运行）。
2. **`renderer/` 严禁直接修改游戏业务存档或直接调用 `wx.*`**；所有点击命中框通过 `r.registerHitBox(action, payload, x, y, w, h)` 注册，由 `app/action-dispatcher.js` 统一分发处理。
3. **所有相对导入必须写明 `.js` 扩展名**（微信原生 ES Module 强要求，L4 门禁校验文件存在性）。
4. **开放数据域隔离**：`minigame/openDataContext/index.js` 运行于独立沙箱，严禁导入 `minigame/src/`，严禁修改 `sharedCanvas.width`/`height`（仅主域 `syncOpenDataCanvasSize` 可写）。

---

## 2. 模块行数棘轮硬门禁（L4 自动拦截）

为防止 AI 连续追加代码导致单文件膨胀成千行「上帝文件」，[`tools/verify-minigame.mjs`](../../tools/verify-minigame.mjs) 对 `minigame/src/**/*.js` 实行**文件行数棘轮**：

- **默认上限（所有新文件与常规文件）**：**`<= 500` 行**。
- **存量超长文件冻结名单**（`LEGACY_FILE_LINE_LIMITS`）：历史已超 500 行的文件（如 `canvas-renderer.js`、`board-renderer.js`、`wx-adapter.js` 等）按当前精确行数冻结——**只许减或拆、严禁新增净行数**（纯令牌表 `ui-tokens.js` 上限 `900` 行）。
- 触发拦截时的唯一正解：**按职责拆分新子模块**（例如从 `overlays/`、`screens/`、`core/` 抽独立模块），严禁私自调高 `LEGACY_FILE_LINE_LIMITS` 绕过门禁。

---

## 3. 五类高频需求的标准开发 Recipe

### Recipe A：新增弹窗（Overlay）
1. 在 `minigame/src/renderer/overlays/<name>-overlay.js` 新建文件（`// @ts-check`，`<= 500` 行）；
2. 使用 [`drawModalBackdrop`](../../minigame/src/renderer/ui-widgets.js) + `UI_COLORS` / `UI_TYPOGRAPHY` / `UI_RADII`（零硬编码颜色）；
3. 在 `CanvasRenderer` 的 `overlay` 联合类型（[`types/domain.d.ts`](../../types/domain.d.ts)）注册名称，并在 `canvas-renderer.js` 调度绘制；
4. 在 `app/action-dispatcher.js` 注册打开/关闭与内部按钮 action；
5. 若弹窗含可滚动列表，复用 [`ScrollPhysics`](../../minigame/src/renderer/scroll-physics.js)；若新增中文文案，跑 `npm run build:font`。

### Recipe B：新增按钮动作（Action + HitBox）
1. 在渲染层绘制按钮时调用 `r.registerHitBox('<action_name>', payload, x, y, w, h)`（支持 `hitActiveKey` 按压态视觉回弹）；
2. 在 [`minigame/src/app/action-dispatcher.js`](../../minigame/src/app/action-dispatcher.js) 的路由分发中添加对应分支，先播放 `sound.playTap()` 再执行状态变更与轻提示 `renderer.showToast(...)`。

### Recipe C：新增云函数接口（CloudBase `gameApi`）
1. 在 [`cloudfunctions/gameApi/core.js`](../../cloudfunctions/gameApi/core.js) 实现纯业务逻辑（严格依赖注入 `db`/`nowMs`/`openid` 以便离线单测）；
2. **安全底线**：以微信服务端 `OPENID` 为唯一身份真源；对客户端上报数据一律做范围限幅（如 `levelId ∈ [1, 100]`、`bestChain ≤ 244`）；对外绝不返回他人原始 `OPENID`（必须 `anonymizeOpenId`）；
3. 在 [`minigame/src/services/cloud-sync.js`](../../minigame/src/services/cloud-sync.js) 封装异步调用与**离线优雅降级**；
4. 在 [`tests/cloud.test.mjs`](../../tests/cloud.test.mjs) 补充正常、异常与防作弊单测。

### Recipe D：新增核心玩法 / 关卡特性
- 遵循 [`mechanics-spec.md`](mechanics-spec.md) §4 与 [`art-and-level-style-guide.md`](art-and-level-style-guide.md) §4；定向改关唯一命令为 `npm run regen:levels -- --ids=...`，**严禁**运行全量 `npm run gen:levels`。

### Recipe E：新增或修改渲染视觉
1. 全部颜色/圆角/间距/动效走 [`ui-tokens.js`](../../minigame/src/renderer/ui-tokens.js)；
2. 逐项确认全 4 套皮肤（`warm_wood` / `starlight_whale` / `sakura_cat` / `bamboo_panda`）无一遗漏；
3. 运行 `npm run test:visual` 验证视觉回归截图。

---

## 4. 类型标注与微信真机编码红线

1. **每个 `.js` 模块首行必须带 `// @ts-check`**，跨模块共享数据结构定义在 [`types/domain.d.ts`](../../types/domain.d.ts)，微信 API 声明补在 [`types/wx-minigame.d.ts`](../../types/wx-minigame.d.ts)。
2. **微信小游戏零禁用 API**（全部由 L4 自动拦截）：
   - 禁 `window.`、`document.`、`eval(`、`new Function`；
   - 禁 `wx.createOffscreenCanvas`（离屏画布统一二次调用 `wx.createCanvas()`）；
   - 禁 `createRadialGradient(` 与 `shadowBlur`；
   - 禁 AudioNode 链式 `.connect(b).connect(c)`（iOS 微信返回 `undefined`，必须逐行 `.connect()` 并包 `try/catch`）；
   - 所有 `drawImage` 宽高参数须保证严格 `> 0`。
3. **测试规范**：使用 Node 原生 `node:test` + `node:assert/strict`（零第三方测试框架依赖），新增测试文件放于 `tests/*.test.mjs`，由 `npm test` 自动加载执行。
