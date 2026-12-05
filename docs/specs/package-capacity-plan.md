# 《推出一幅画》主包容量分析与长线扩容方案（P2-5 / P3-8 已落地分包）

> 归属版本口径：**`v1.0.0`**（`audio_bgm` 音频独立分包已正式落地，主包裕量 `> 1.2 MB`）  
> 微信小游戏主包硬上限：**`4096 KB`（4 MB）**，单分包上限 `4096 KB`，总包上限 `30720 KB`（30 MB）。精确字节数以 `npm run verify:wx` 实时输出为准。

---

## 1. 当前 `v1.0.0` 主包与分包实测构成（`minigame/`）

以 `npm run verify:wx`（`tools/verify-minigame.mjs`，自动排除 `project.config.json`）实测为准：

### 1.1 主包构成（上限 `4096 KB`）

| 资产分类 | 核心文件 | 实测体积 | 主包占比 | 说明 |
| :--- | :--- | ---: | ---: | :--- |
| **UI 与皮肤图集** | `assets/ui_master_spritesheet.png`（103 精灵，`1488×1616`）<br>`assets/ui_master_atlas.json`、`assets/open_data_icons.png`<br>`assets/bg_night_village.jpg`、`assets/share_cover.jpg` | **1977.3 KB** | **69.3%** | 经 `npm run compress:assets` 防失真压缩（PSNR ≥ 42 dB）；重骨牌/桥牌采用零位图矢量预烘 |
| **治愈 BGM 音频** | 已迁入独立分包 `subpackages/audio_bgm/` | **0.0 KB** | **0.0%** | L4 门禁禁止将 `bgm_sunny_atelier.mp3` 放回 `minigame/assets/` |
| **圆体子集字库** | `assets/game_font.ttf`（ChillRoundGothic Bold 子集） | **240.3 KB** | **8.4%** | 由 `npm run build:font` 自动裁剪，保证 `MISSING_CJK=0` |
| **100 关纯色像素包** | `levels/levels_001_020.json` / `021_050.json` / `051_100.json` | **98.6 KB** | **3.5%** | 纯 `1×1` 字符画 + 布局 + 进阶机关编码，平均 `< 1.0 KB / 关` |
| **零依赖 ES 源码** | `src/**/*.js`（含 `ui-tokens.js`、重骨牌/桥牌/每日一画/云同步）+ `openDataContext/` | **537.4 KB** | **18.8%** | 纯原生 ES Module，零运行时第三方依赖 |
| **当前主包合计** | — | **~2853.7 KB** | **69.7%** | **剩余安全裕量：`~1242.3 KB`（绿灯健康区）** |

### 1.2 独立分包构成（总包上限 `30720 KB`）

| 分包名 | 路径 | 实测体积 | 加载策略 |
| :--- | :--- | ---: | :--- |
| **`audio_bgm`**（已上线 `v1.0.0`） | `minigame/subpackages/audio_bgm/` | **1094.4 KB** | 启动静默非阻塞 `wx.loadSubpackage`，加载后无缝淡入，离线优雅降级为纯 SFX 并自动重试 |
| **全包合计** | 主包 + 分包 | **~3948.1 KB** | 仅占 30 MB 总包上限的 **12.9%** |

---

## 2. `bgm_sunny_atelier.mp3` 音频保真与分包决策结论

`bgm_sunny_atelier.mp3`（《微风画室》，G 大调 72 BPM，6 乐章 186.7 秒无缝循环，平均约 `48.0 kbps`）已通过 **独立微信分包 `audio_bgm`** 实现**零听感损耗**与**主包释放 `+1094 KB`** 的双赢：
- 保留完整 `48 kbps` 尼龙吉他/竖琴/风铃高频空气感，不做单声道或低码率妥协；
- L4 门禁强校验 `minigame/assets/bgm_sunny_atelier.mp3` 不存在且 `minigame/subpackages/audio_bgm/bgm_sunny_atelier.mp3` 存在。

---

## 3. `v1.1+` 后续长线分包演进蓝图（支持 5+ 皮肤 & 200+ 关卡）

当后续扩充至 **第 5 套及以上主题皮肤、200+ 关卡或季节限定 BGM** 时，在现有 `audio_bgm` 基础上平滑追加以下分包（零改动核心引擎）：

```json
"subpackages": [
  { "name": "audio_bgm", "root": "subpackages/audio_bgm/" },
  { "name": "skin_packs", "root": "subpackages/skin_packs/" },
  { "name": "levels_s2", "root": "subpackages/levels_s2/" }
]
```

1. **主题皮肤分包 `subpackages/skin_packs/`**：新增第 5 套皮肤起，优先将新皮肤 16 帧萌宠、洁净屋檐与角饰拆入独立子图集按需懒加载，经 `UIAtlas` 热挂载，避免主图集持续膨胀。
2. **关卡扩展包与云存储热更**：每 50 关纯色 `1×1` JSON 仅约 `50 KB`，常规扩关包可放 `subpackages/levels_s2/`；节日限定题库可托管至微信云开发静态存储 + SHA-256 本地缓存免发版热更。

---

## 4. 主包警戒线与日常开发守则

- **绿灯区（`< 3500 KB`）**：当前处于 **`~2854 KB` 深度绿灯区**，正常开发迭代。
- **黄灯区（`3500 KB ~ 3900 KB`）**：新增任意光栅位图前必须先审计 `ui_master_spritesheet.png` 冗余精灵或启用 `skin_packs` 分包。
- **红灯门禁（`> 4096 KB`）**：`npm run verify:all`（L4 `verify-minigame.mjs`）强制阻断构建与自动上传。
