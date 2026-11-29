# 《推倒一幅画》UI 美术素材与资产构建目录

本目录存放《推倒一幅画》当前正式版本使用的风格基准图、AI 生图 UI 精灵部件、微信提审图标/分享图、圆体子集字库清单与主精灵图产物（已清理早期过渡设计稿与旧切图）。

## 一、目录结构

| 路径 | 说明 |
| :--- | :--- |
| `ui-screens/00_style_reference.jpeg` | 核心星夜童话暖木风格基准原图 |
| `ui-screens/skins_design_sheet_3in1.jpg` | 三套非默认皮肤（粉樱猫猫屋 / 星海小鲸鱼 / 翠竹熊猫院）三联设计定稿图 |
| `ui-screens/skin_01_sakura_cat.jpg` / `skin_02_starlight_whale.jpg` / `skin_03_bamboo_panda.jpg` | 三套主题皮肤独立高清概念设计图 |
| `ui-assets/ai-raw/` | AI 生图母版（星夜背景、应用图标、分享封面、圆形木质按钮、操作图标与奖牌、骨牌符号、三套皮肤顶棚萌宠与角饰/骨牌徽记） |
| `ui-assets/ai-sprites/` | 自动提取的 36 枚透明 PNG 精灵部件（基础 UI 23 枚 + 皮肤专属 13 枚，由 `tools/build-ui-spritesheet.mjs` 打包进主精灵图） |
| `ui-assets/ui_master_spritesheet.png` & `ui_master_atlas.json` | 当前正式版单张全量 83 部件 UI 主精灵图与坐标表（自动同步至 `minigame/assets/`） |
| `ui-assets/wechat_icon_1024.png` / `512.png` / `144.png` / `app_icon_512.png` | 微信公众平台提审标准图标与缩略规格（含 `wechat_icon_preview_sheet.png` 圆形安全区验收图） |
| `ui-assets/bg_night_village_750x1334.png` | 全屏星夜童话背景源图 |
| `ui-assets/share_cover_500x400.png` | 微信转发 5:4 分享封面源图 |
| `fonts/OFL_ChillRoundGothic.txt` & `fonts/used_chars.txt` | 寒蝉圆黑体（SIL OFL）开源协议与自动扫描生成的当前字库子集字符清单 |

## 二、可复现资产构建命令

```bash
# 1. 从 AI 源图重新提取基础 23 枚透明精灵部件与 13 枚主题皮肤精灵部件
python3 tools/extract_ai_ui_sprites.py
python3 tools/extract_skin_sprites.py

# 2. 重新打包主精灵图并同步至 minigame/assets/
node tools/build-ui-spritesheet.mjs

# 3. 扫描 minigame/ 全部文案并重新生成最小圆体字库子集 minigame/assets/game_font.ttf
npm run build:font

# 4. 重新合成 98 秒实录风背景音乐 minigame/assets/bgm_sunny_atelier.mp3
python3 tools/compose-bgm.py

# 5. 重新导出微信小游戏 1024 / 512 / 144 提审图标
node tools/render-wechat-icon.mjs
```
