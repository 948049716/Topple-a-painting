# 《推倒一幅画》全套 UI 设计图与切图素材库

本目录严格参照风格基准图 [`ui-screens/00_style_reference.jpeg`](ui-screens/00_style_reference.jpeg)（星夜童话木屋背景 + 悬挂倾斜木牌 + 红白条纹遮阳棚雕刻木框 + 橄榄绿呢凹格棋盘 + 奶油/冰蓝/亮橙圆润立体骨牌），完整交付《推倒一幅画》`v1.0.0`（首发 20 关）全部 **10 张真实游戏页面设计图** 与 **8 份独立透明切图/商店素材**。

> 所有设计图中的棋盘盘面、20 幅像素画、推力预算、排行榜单、皮肤配色与合规文案均直接读取自正式工程 [`minigame/levels/levels_001_020.json`](../minigame/levels/levels_001_020.json) 与核心模拟器 [`minigame/src/core/simulator.js`](../minigame/src/core/simulator.js)，确保与实际运行页面 100% 严格一致。

---

## 一、全套 UI 页面设计图（`design/ui-screens/`，统一 `750×1334` 竖屏 2x）

| 文件名 | 对应实际页面 | 核心要点 |
| :--- | :--- | :--- |
| `00_style_reference.jpeg` | 风格基准图（图 1） | 视觉基准原图 |
| `01_splash_health_advice.png` | 启动加载 & 健康游戏忠告页 | 星夜童话底图 + 悬挂木质主标题 + 加载条 + 完整 32 字《健康游戏忠告》+ `CADPA 8+`（提审 `C01`） |
| `02_level_select_initial.png` | 选关画廊主界面（初入 `0/20`） | 游戏加载后默认进入；第 1 关亮橙高亮「待完成」+ 骨牌标识，第 2～20 关统一展示「待完成」 |
| `03_level_select_progress.png` | 选关画廊主界面（通关 `5/20`） | 已通过第 1～5 关展示**完成的彩色像素画**（小花/爱心/蘑菇/小猫/蝴蝶）与完美金框 `★`，未通过关展示「待完成」 |
| `04_gameplay_active.png` | 核心局内对局界面（第 4 关·小猫） | 1:1 承接图 1 风格与真实第 4 关第 1 推后盘面；左上返回选关 + 悬挂木牌 + 右上圆木钮与推力方块 + 底部三木钮 |
| `05_gameplay_win.png` | 过关结算界面（局内非遮挡） | 完整亮显推倒后的像素画与礼花星点，棋盘正下方内嵌木质结算牌（`选关` / `重玩` / `下一关 →` + 分享） |
| `06_gameplay_fail.png` | 推力耗尽挽留界面（局内非遮挡） | 保持剩余立起骨牌可见，下方内嵌木质挽留面板（`撤销` / 亮橙 `+1推力` / `重摆`） |
| `07_leaderboard_modal.png` | 画师排行榜弹窗 | 红白棚木框弹窗 + 三切页（`通关画师榜` / `最强连锁榜` / `微信好友`）+ 金银铜奖牌 + 玩家高亮 + 置底排名条 |
| `08_skins_modal.png` | 骨牌皮肤与音色弹窗 | 4 套正式皮肤与音色卡（暖木绿呢 / 原木马林巴 / 八音盒水晶 / 青竹静心），含真实材质与骨牌预览 |
| `09_collage_poster_modal.png` | 首版 20 画全家福海报弹窗 | 金边绿呢展墙一次性呈现全部 20 幅真实像素画 + `保存海报到相册` & `分享全家福战绩` |
| `10_settings_info_modal.png` | 设置与适龄提示弹窗 | 音效与震动木质滑动开关 + `CADPA 8+` 说明与完整《健康游戏忠告》 |

---

## 二、独立切图与商店素材库（`design/ui-assets/`）

| 文件名 | 尺寸与格式 | 用途 |
| :--- | :--- | :--- |
| `bg_night_village_750x1334.png` | `750×1334` PNG | **AI 生图绘本厚涂版**全屏星夜童话木屋夜景底图（已合入全部 10 张 UI 设计图） |
| `frame_board_awning.png` | `740×840` RGBA 透明 PNG | 带红白条纹遮阳棚的雕刻木框棋盘容器 |
| `frame_modal_awning.png` | `740×1140` RGBA 透明 PNG | 带红白遮阳棚的羊皮纸弹窗木框底板 |
| `sign_hanging_wood.png` | `420×210` RGBA 透明 PNG | 双绳铜环倾斜悬挂木牌（无字模板） |
| `sprites_buttons_sheet.png` | `1024×700` RGBA 透明 PNG | 圆形木质图标钮、木质/亮橙/绿色胶囊钮、红点角标、金银铜奖牌、「待完成」标签与 `8+` 标切图集 |
| `sprites_domino_tiles_sheet.png` | `1024×760` RGBA 透明 PNG | 立起普通/四向转向/十字分岔骨牌、推力方块、绿呢凹格与 11 色落定立体像素瓷砖切图集 |
| `wechat_icon_1024.png` | `1024×1024` PNG（满铺零白角） | **微信公众平台上传标准图标**（严格对齐图 1 星夜暖木风格；红白遮阳篷与木框四角完整落于微信圆形裁切安全区内） |
| `wechat_icon_512.png` / `app_icon_512.png` | `512×512` PNG | 商店展示 / 宣传标准图标（与 `wechat_icon_1024.png` 同源无损下采样） |
| `wechat_icon_144.png` | `144×144` PNG | 微信小程序最小标准规格与工具栏缩略图标 |
| `wechat_icon_preview_sheet.png` | `1400×760` PNG | 微信圆形裁切、下拉最近使用（64px/48px）与搜索结果页实景验收总览图 |
| `share_cover_500x400.png` | `500×400` PNG (5:4) | **AI 生图彩虹云倒牌插画 + 高清中文字效**合成微信转发分享封面图 |
| `ui_master_spritesheet.png` | `1600×1360` RGBA 透明 PNG | **单张全量 UI 主精灵图**（严格按最少生成次数原则，1 张图一次性打包全部 **61 个**独立 UI 部件 + 9-slice 坐标 `ui_master_atlas.json`） |
| `slices/` | 61 个独立 RGBA PNG + `slices_manifest.json` | 由主精灵图自动裁切出的全部 61 个独立透明游戏素材（含总览验收图 `_slices_contact_sheet.png`） |
| `ai-raw/` | 3 份高清 JPG | 生图模型直出的原始母版（`ai_bg_night_village.jpg`、`ai_app_icon_raw.jpg`、`ai_share_cover_raw.jpg`） |

---

## 三、可复现导出与自动精灵图裁切

```bash
# 1. 重新合成全部 10 张 UI 设计图与商店素材
node tools/render-ui-design.mjs

# 2. 重新导出微信小程序全套图标（1024 / 512 / 144 + 圆形安全区验收总览）
node tools/render-wechat-icon.mjs

# 3. 重新构建单张 61 部件主精灵图 + 一键自动裁切为 61 个独立透明 PNG
node tools/build-ui-spritesheet.mjs
python3 tools/slice_ui_atlas.py --mode manifest

# 4. 对后续 AI 生图产出的单张白底超级精灵图自动去背 + 连通域裁切（详见 AI_SPRITESHEET_PROMPT.md）
python3 tools/slice_ui_atlas.py --mode auto-cut --sheet <ai_sheet.jpg> --out design/ui-assets/slices-ai
```



