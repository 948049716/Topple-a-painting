# 《推出一幅画》核心机关与确定性物理状态机规范（Mechanics Spec）

> **生效状态**：**唯一有效**的骨牌牌型规则、BFS 级联状态机与后续新机关准入规范。
> 唯一算法真源：[`minigame/src/core/simulator.js`](../../minigame/src/core/simulator.js)（运行时、残局提示 [`hint.js`](../../minigame/src/core/hint.js)、关卡定向生成器 [`tools/regen-levels.mjs`](../../tools/regen-levels.mjs) 与紧界验证器 [`tools/verify-levels.mjs`](../../tools/verify-levels.mjs) 100% 共享同一纯函数）。

---

## 1. 棋盘状态编码（`fallen: Uint8Array`）

| 值 | 状态含义 | 是否计入剩余站立数 (`countStanding`) | 是否阻挡后续冲击波 | 可否直接滑推 |
| :-: | :--- | :---: | :---: | :---: |
| `0` | 站立未受损（或桥牌待机） | 是（桥牌 `=` 除外） | 否（可触发） | 是（桥牌 `=` 除外） |
| `1` | 已倒下（翻出底部像素画砖块） | 否 | **是**（波至此终止） | 否 |
| `2` | 重骨牌 `'2'` 受第 1 次撞击出现裂纹 | **是**（仍站立，剩 1 击） | 否（第 2 击可推倒） | **是**（推裂牌即直接倒下并传波） |

---

## 2. 现有 5 类骨牌牌型交互矩阵（`v1.0.0` 全 100 关）

| 符号 | 名称 | 首次出场 | 可直接推？ | 计入 `total`？ | 触发规则与出射方向（入波方向记为 `d`） | 完画融合表现 |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| `.` | **普通牌** | Lv.1 | 是（4 向） | 是 | `0 → 1`，事件 `fall`，沿原方向 `[d]` 推进 1 格 | 倒下即露底色，过关无缝融合 |
| `^` `>` `v` `<` | **转向牌** | Lv.3 | 是（**仅限自身箭头向**） | 是 | `0 → 1`，事件 `fall`，强制改沿自身朝向 `[tp]` 推进 1 格；玩家滑推任意方向或点击均吸附至其自身箭头向 | 同普通牌 |
| `+` | **分岔牌** | Lv.5 | 是（4 向） | 是 | `0 → 1`，事件 `fall`，同时向 **3 方向** `[d, turnLeft(d), turnRight(d)]` 推进 1 格（前/左/右，不回弹） | 同普通牌 |
| `2` | **重骨牌** | Lv.55 | 是（4 向） | 是 | ① `fallen=0` 受击：`0 → 2`，事件 `crack`，**吸收本次分支不再传播**（即使被玩家直接推也是先裂）；② `fallen=2` 受击：`2 → 1`，事件 `fall`，沿 `[d]` 正常传播 | 裂纹渲染态为 `'2c'`；第 2 击倒下露底色 |
| `=` | **桥牌** | Lv.75 | **否**（禁直推） | **否** | 永不倒下（`fallen` 保持 `0`），事件 `bridge`，无损耗沿 `[d]` 穿过并推向对岸下一格；可被多次正交或同向穿过 | 局内立于棋盘并泛金光闪烁；**过关波启动时自动无缝融入完画底色** |

### 2.1 确定性 BFS 队列边界规则
1. **纯函数无副作用**：`simulatePush(H, W, present, types, fallen, y0, x0, d0)` 永远复制 `new Uint8Array(fallen)` 返回 `{ nextFallen, events, maxLayer }`，不篡改入参。
2. **同一推内双支同击重骨牌**：因 BFS 按层展开，若同一推内有两路波先后（不同或同层队列顺序）击中同一枚未裂重骨牌 `'2'`，第 1 路将其置为 `2` 并停止，第 2 路将其置为 `1` 并继续传播（例如 `Lv.55 紫葡萄` 一推清屏即利用此特性）。
3. **桥牌死循环防护**：桥牌仅直线传波不改向，网格有界（`<= 16×16`），因此任意合法波必然在有限步内出界或遇到已倒牌终止。
4. **连通分量下界剪枝**：`countStandingComponents` 将桥牌 `=` 视为可通行连桥但不单独计入必清连通块，保证 BFS 紧界证明与残局提示的下界严格可采纳（Admissible），绝不漏解。

---

## 3. 与引擎/撤回/提示/渲染的联动契约

| 子系统 | 强制契约 |
| :--- | :--- |
| **撤回（Undo）** | `GameEngine` 压栈保存完整 `Uint8Array(fallen)` 快照（含 `0/1/2` 三态），撤回时重骨牌可准确从倒下恢复至裂纹或从裂纹恢复至完好；`undoAnims` 仅对状态由 `1 → 0/2` 的格播放弹起动画。 |
| **残局提示（`hint.js`）** | 共享 `simulatePush` 与 `listLegalPushes`；若在开局零步状态直接返回 `def.sol[0]`，若已有中途操作则基于当前 `fallen` 实时求最短剩余解，并能正确处理已裂重骨牌与跳过不可直推的桥牌。 |
| **音频与触感** | `kind === 'fall'` 播放皮肤五声音阶 `playClack`；`kind === 'crack'` 播放重骨牌低沉木石裂击声并触发裂纹碎屑粒子；`kind === 'bridge'` 播放清越桥铃声并触发 `bridgeFlashes` 金环。 |
| **关卡分段铁律** | `Lv.1～50` **严禁**引入 `'2'` 与 `'='`（L3 门禁强校验）；`Lv.55+` 渐进引入并在 `design/levels/*.src.mjs` 中显式声明 `heavies` / `bridges` 数量。 |

---

## 4. `Lv.101+` 新机关准入清单（扩展前必须先请示负责人）

未来规划引入新机关（如弹簧反弹牌、双向限流门、同色连锁牌等）前，**必须完整走完以下 7 项准入核对**，缺一不可：

1. **先评审再动码**：输出简短设计提案并经项目负责人确认玩法价值与教学关号，严禁 AI 擅自发明新符号写入关卡。
2. **字符与类型扩展**：在 [`types/domain.d.ts`](../../types/domain.d.ts) 的 `DominoCellType` 中注册单字符码（避开 `.` `^` `>` `v` `<` `+` `2` `=` 及空白符），并明确其 `fallen` 状态值编码。
3. **确定性 & 终止性证明**：在 [`simulator.js`](../../minigame/src/core/simulator.js) 中更新 `compileLevel`、`simulatePush`、`countStanding`、`listLegalPushes`、`countStandingComponents`（保证剪枝下界依然 Admissible）与 `isSolvableWithin`，并证明**不存在无限循环波**。
4. **全 4 套皮肤视觉覆盖**：在 [`ui-tokens.js`](../../minigame/src/renderer/ui-tokens.js)（`SPECIAL_TILE_PALETTES`）与 [`domino-cache.js`](../../minigame/src/renderer/domino-cache.js) 中为**全部 4 套皮肤**设计清晰可辨识的贴图/矢量样式，并确认 `18px` 最小格下零歧义。
5. **新手引导与图例同步**：在 [`play-hud.js`](../../minigame/src/renderer/screens/play-hud.js) 的 `getLevelOnboardingTip` 与底部图例中为首次出场关补充单行引导与缩略图标。
6. **生成器 & 验证器同步**：在 `tools/verify-levels.mjs`、`tools/regen-levels.mjs` 与 `tools/lib/level-style.mjs` 中补齐源稿字段校验（类似 `heavies`/`bridges`）。
7. **单测与视觉基线**：在 [`tests/core.test.mjs`](../../tests/core.test.mjs) 补充至少 3 条边界单测（正常触发、撤回回滚、残局提示求解）及 1 个视觉回归场景。
