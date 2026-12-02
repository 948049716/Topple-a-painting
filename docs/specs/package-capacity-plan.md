# 《推出一幅画》主包容量分析与长线扩容方案（P2-5）

> 归属版本口径：**`v1.0.0`**（首发主包容量基线与 `v1.1+` 赛季扩容架构设计）  
> 微信小游戏主包硬上限：**`4096 KB`（4 MB）**，单分包/总包上限：`30 MB`（支持 `wx.loadSubpackage` 并行预载与云开发 CDN 懒加载）。

---

## 1. 当前 `v1.0.0` 主包实测构成（`minigame/`）

以 `npm run verify:wx`（`tools/verify-minigame.mjs`，自动排除 `project.config.json`）实测为准：

| 资产分类 | 核心文件 | 实测体积 | 主包占比 | 说明 |
| :--- | :--- | ---: | ---: | :--- |
| **UI 与皮肤图集** | `assets/ui_master_spritesheet.png`（103 精灵，`1488×1616`）<br>`assets/ui_master_atlas.json`、`assets/open_data_icons.png`<br>`assets/bg_night_village.jpg`、`assets/share_cover.jpg` | **1977.3 KB** | **50.6%** | 经 `npm run compress:assets` 防失真压缩（PSNR ≥ 42 dB）；已于 P0-6 移除 11 张废弃 `tile_*` 释放 ~109 KB；重骨牌/桥牌采用零位图矢量预烘 |
| **治愈 BGM 音频** | `assets/bgm_sunny_atelier.mp3`（《微风画室》，186.7 秒） | **1094.2 KB** | **28.0%** | G 大调 6 乐章无钢琴无缝循环，当前实测平均码率约 **48.0 kbps** |
| **圆体子集字库** | `assets/game_font.ttf`（ChillRoundGothic Bold 子集，722 字形） | **240.3 KB** | **6.1%** | 由 `npm run build:font` 按运行期实际文案自动裁剪，保证 `MISSING_CJK=0` |
| **100 关纯色像素包** | `levels/levels_001_020.json` / `021_050.json` / `051_100.json` | **98.0 KB** | **2.5%** | 纯 `1×1` 字符画 + 布局 + 进阶机关编码，平均不足 **1.0 KB / 关** |
| **零依赖 ES 源码** | `src/**/*.js`（31 个 ES 模块，含重骨牌/桥牌/每日一画/云同步）+ `openDataContext/` | **499.3 KB** | **12.8%** | 纯原生 ES Module，零运行时第三方依赖，未压缩便于微信开发者工具增量编译 |
| **当前主包合计** | — | **3909.1 KB** | **95.4%** | **剩余安全裕量：186.9 KB**（足以覆盖 `v1.0.0` 全部修复与文案增长） |

> 监控门禁：`tools/verify-minigame.mjs` 每次执行 `npm run verify:all` 时均会自动打印分项体积与剩余裕量，一旦新增素材导致主包超过 `4096 KB` 或低于警戒线，将在 CI 阶段立刻暴露。

---

## 2. `bgm_sunny_atelier.mp3` 听感无损码率评估

当前 `bgm_sunny_atelier.mp3` 为 **186.7 秒（3 分 07 秒）**、实测 `1120436 B`（`1094.2 KB`，平均约 `48.0 kbps`），已属于非常克制的轻量 MP3 编码：

| 方案 | 目标编码 / 参数 | 预估体积 | 释放空间 | 听感与兼容性评估 | 推荐度 |
| :--- | :--- | ---: | ---: | :--- | :--- |
| **现状保留（v1.0.0 默认）** | MP3 `48 kbps`（FluidSynth + ffmpeg） | `1094 KB` | `0 KB` | 尼龙吉他/竖琴/风铃高频空气感保留完整，iOS/Android 微信 `InnerAudioContext` 零兼容风险 | **首发推荐** |
| **方案 A：MP3 40 kbps VBR + 16 kHz 低通** | `ffmpeg -c:a libmp3lame -b:a 40k -ac 1 -ar 32000` | `~915 KB` | **~179 KB** | 单声道在手机外放几乎无差异，但佩戴耳机时竖琴/风铃立体声场收窄，高频微降 | 备选（仅主包临时应急） |
| **方案 B：AAC-LC / HE-AAC (`m4a`) `36 kbps` 立体声** | `ffmpeg -c:a aac -b:a 36k -ar 44100` | `~825 KB` | **~269 KB** | 同码率下高频保真显著优于 MP3；**注意**：部分旧 Android 微信机型在 `m4a` 无缝循环首尾可能出现 ~40ms 静默帧，需真机实测验证 | 中期备选 |
| **方案 C：BGM 迁入微信分包或云存储缓存** | 主包仅留元数据；启动异步加载分包 `subpackages/audio/` | **主包 0 KB** | **+1094 KB** | **零听感损失**，一步把主包压降至 `~2776 KB`（释放 > 1.3 MB 空间），彻底解决未来 10+ 套皮肤与季节主题容量瓶颈 | **v1.1+ 强烈推荐** |

**结论**：`v1.0.0` 首发阶段主包仍有 `> 200 KB` 裕量，**保持 `48 kbps` 完整听感不做有损降质**；一旦 `v1.1+` 新增第 5 套皮肤或新 BGM，优先采用 **方案 C（微信独立分包）** 零损耗一次性释放 `~1.1 MB` 主包空间。

---

## 3. `v1.1+` 微信小游戏分包架构蓝图（释放 `> 2.0 MB` 主包）

当后续扩充至 **5+ 套主题皮肤、200+ 关卡或赛季 BGM** 时，按以下三层分包拆分，**零改动核心玩法引擎**：

### 3.1 `minigame/game.json` 分包声明草案
```json
{
  "deviceOrientation": "portrait",
  "showStatusBar": false,
  "openDataContext": "openDataContext",
  "subpackages": [
    { "name": "audio_bgm", "root": "subpackages/audio_bgm/" },
    { "name": "skin_packs", "root": "subpackages/skin_packs/" },
    { "name": "levels_s2", "root": "subpackages/levels_s2/" }
  ],
  "networkTimeout": {
    "request": 5000
  }
}
```

### 3.2 各分包职责与加载时机
1. **主包（`< 2.1 MB`，极速首屏）**
   - 保留全部核心代码、默认皮肤「暖木绿呢」+ 公共 UI 精灵、`game_font.ttf`、第 1～100 关基础包（仅 64 KB）。
   - 启动加载页（1.85s）即可 100% 同步就绪，首帧零白屏。
2. **音频分包 `subpackages/audio_bgm/`（`~1.1 MB`）**
   - 存放 `bgm_sunny_atelier.mp3` 及后续夜间/季节 BGM。
   - 在启动页展示期间后台静默调用 `wx.loadSubpackage({ name: 'audio_bgm' })`，加载完成后由 `SoundEngine.startBgm()` 自动淡入，失败时静默降级为纯治愈 SFX（完全不阻塞游戏）。
3. **主题皮肤分包 `subpackages/skin_packs/`（`~0.9 MB ~ 4 MB`）**
   - 将可解锁的 3 套及后续新增萌宠皮肤的 16 帧精灵表、角饰与屋檐底图独立打包为按套子图集（`skin_sakura.png` / `skin_whale.png` / `skin_panda.png` 等）。
   - 若玩家当前已装备主题皮肤，则在启动阶段并行预加载该皮肤分包；未装备皮肤仅在打开皮肤弹窗或切换装备时懒加载，并由 `UIAtlas.mergePack()` 热挂载。
4. **关卡扩展包与云存储热更（`101+` 关 / 每日一画专属赛季题库）**
   - 每 50 关纯色 `1×1` JSON 仅约 `32 KB`（gzip 后 `< 10 KB`）。
   - 常规扩展包可放 `subpackages/levels_s2/`；节日限定或每日一画特别题库可托管至微信云开发静态存储（CloudBase Storage），经本地 `wx.getFileSystemManager()` 缓存 + SHA-256 校验实现免发版热更。

---

## 4. 主包警戒线与日常开发守则

- **绿灯区（`< 3850 KB`）**：正常开发迭代。
- **黄灯区（`3850 KB ~ 3980 KB`）**：新增任意光栅位图前必须先审计 `ui_master_spritesheet.png` 冗余精灵，优先用 Canvas 2D 矢量绘制图标（如重骨牌 `×2` / 桥牌 `=` 零新增位图）或启动 `audio_bgm` 分包拆分。
- **红灯门禁（`> 4096 KB`）**：`npm run verify:all`（L4 `verify-minigame.mjs`）强制阻断构建与自动上传。
