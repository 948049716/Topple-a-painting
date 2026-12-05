# 《推出一幅画》UI 美术素材与资产构建目录

本目录存放《推出一幅画》当前正式版本使用的风格基准图、全 4 套皮肤设计图、AI 生图 UI 精灵部件与 48 帧动态萌宠精灵表、微信提审图标/分享图、图片压缩校验清单、风格棘轮基线、14 场景 UI 视觉回归黄金基线、圆体子集字库清单与第 21～100 关像素源稿（运行态产物仅输出至 `minigame/`，不在此重复保留副本）。

## 一、目录结构

| 路径 | 说明 |
| :--- | :--- |
| `asset_compression_manifest.json` | `minigame/` 全部光栅图片的无损/防失真压缩 SHA-256 校验清单（由 `npm run compress:assets` 生成并由 `npm run verify:all` 强校验） |
| `level_style_baseline.json` | L3 像素画风格棘轮基线清单（当前 **`0` 豁免**，全 100 关 100% 满足 `<= 7` 色与 `<= 10%` 浑浊接缝，永不回退） |
| `visual-baselines/` | 14 张确定性 UI 视觉回归黄金基线 PNG（由 `npm run test:visual` 对比、经确认变更后由 `npm run test:visual:update` 刷新） |
| `ui-screens/00_style_reference.jpeg` | 核心星夜童话暖木风格基准原图 |
| `ui-screens/skins_design_sheet_4in1.jpg` | 全 4 套皮肤（0 暖木绿呢默认版 / 1 粉樱猫猫屋 / 2 星海小鲸鱼 / 3 翠竹熊猫院）四联设计定稿总图 |
| `ui-screens/skin_00_warm_wood.jpg` | 默认皮肤「暖木绿呢」朴素经典版高清设计图（无萌宠、低矮暖木檐板 + 红白圆弧绒布棚 + 栗木雕花框四枚铜钉 + 细凹点绿呢桌面） |
| `ui-screens/skin_01_sakura_cat.jpg` / `skin_02_starlight_whale.jpg` / `skin_03_bamboo_panda.jpg` | 三套动态萌宠主题皮肤独立高清概念设计图 |
| `ui-assets/ai-raw/` | AI 生图母版（星夜背景、应用图标、分享封面、圆形木质按钮、操作图标与奖牌、绘本木铜锁、骨牌符号、三套皮肤顶棚与角饰/骨牌徽记、以及 4 张最省 Token 3×4 动态萌宠母版 `ai_skin_mascots_sheet{,_b,_c,_d}.jpg`） |
| `ui-assets/ai-sprites/` | 自动提取的 **89 枚**透明 PNG 精灵部件（含 4 套洁净无动物屋檐底图与 3 只萌宠各 16 帧共 **48 枚** `1:1` 动态帧；由 `tools/build-ui-spritesheet.mjs` 紧凑排布打包为 **103 枚**活跃精灵输出至 `minigame/assets/ui_master_spritesheet.png`（`1488×1616`）及开放数据域专用图标条 `minigame/assets/open_data_icons.png`（`308×80`）） |
| `ui-assets/mascots_48frames_sheet.png` | 3 只主题皮肤萌宠 × 16 帧（`待机 / 盯牌 / 连击 / 抚摸` × A/B/C/D 四相位手绘帧，共 48 帧）1:1 原比例验收总表 |
| `ui-assets/wechat_icon_1024.png` / `512.png` / `144.png` / `app_icon_512.png` | 微信公众平台提审标准图标与缩略规格（含 `wechat_icon_preview_sheet.png` 圆形安全区验收图） |
| `ui-assets/bg_night_village_750x1334.png` | 全屏星夜童话背景源图 |
| `ui-assets/share_cover_500x400.png` | 微信转发 5:4 分享封面源图 |
| `fonts/OFL_ChillRoundGothic.txt` & `fonts/used_chars.txt` | 寒蝉圆黑体（SIL OFL）开源协议与自动扫描生成的当前字库子集字符清单 |
| `levels/levels_021_050.src.mjs` & `levels/levels_051_100.src.mjs` | 第 21～100 关纯色 `1×1` 像素画源稿、机关配置与确定性随机种子（与 `minigame/levels/*.json` 受 L3 真源同步硬门禁校验） |

## 二、可复现资产构建命令

```bash
# 1. 从 AI 源图重新提取基础 UI 精灵、主题角饰/骨牌精灵，以及 48 枚动态萌宠 + 4 张洁净屋檐底图
python3 tools/extract_ai_ui_sprites.py
python3 tools/extract_skin_sprites.py
python3 tools/extract_mascot_sprites.py

# 2. 重新紧凑打包 103 精灵主图集 + 开放数据域专用图标条 open_data_icons.png，并自动无损压缩同步至 minigame/assets/
node tools/build-ui-spritesheet.mjs

# 3. 单独校验并无损压缩 minigame/ 内全部光栅图片素材（更新 design/asset_compression_manifest.json）
npm run compress:assets

# 4. 扫描 minigame/ 与云函数文案并重新生成最小圆体字库子集 minigame/assets/game_font.ttf
npm run build:font

# 5. 重新合成 3 分 07 秒无钢琴治愈背景音乐《微风画室》至独立音频分包 minigame/subpackages/audio_bgm/bgm_sunny_atelier.mp3
python3 tools/compose-bgm.py

# 6. 重新导出微信小游戏 1024 / 512 / 144 提审图标
node tools/render-wechat-icon.mjs

# 7. 重建全部三张关卡画册总览图（docs/assets/levels_*_art_sheet.png）
npm run render:sheets
```
