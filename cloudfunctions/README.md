# 微信云开发后端部署指南（`cloudfunctions/gameApi`）

本目录提供《推倒一幅画》完整的微信云开发后端服务，涵盖：
- **跨设备云存档同步**（按关取最优合并、换机不丢进度，服务端按通关第 30 关权威校验「翠竹熊猫院」皮肤解锁）
- **服务端权威签到**（按北京时间 `UTC+8` 校验自然日，防改设备时间刷签到）
- **全服真实排行榜**（通关榜 + 连锁榜 Top 50 与实时排名，展示已授权头像昵称）
- **头像昵称资料保存**
- **礼包兑换码核验**（纯云端 `redeem_codes` 集合校验，代码仓库与客户端均不包含任何硬编码兑换码）

---

## 三步完成部署（约 3 分钟）

1. **开通云开发**
   - 用微信开发者工具打开本仓库根目录（根目录 `project.config.json` 已同时指向 `minigame/` 与 `cloudfunctions/`）。
   - 点击工具栏「云开发」开通环境；若账号下有多个云环境，请将目标环境 ID 填入 `minigame/src/core/constants.js` 的 `CLOUD_ENV_ID`（留空则自动使用默认环境）。
2. **创建云数据库集合**
   - 在云开发控制台 →「数据库」中创建集合（权限选**「所有用户不可读写，仅云函数可读写」**最安全）：
     - `users`（必建，玩家档案与存档）
     - `redeem_codes`（按需创建，用于配置活动或测试兑换码；切勿将任何线上/测试兑换码提交至代码仓库）
       - 记录格式示例：`{ "_id": "<自定义大写兑换码>", "type": "unlock_all_skins", "rewardDesc": "已解锁全部皮肤", "enabled": true }`
       - 也可按指定皮肤发放：`{ "_id": "<自定义大写兑换码>", "unlockSkins": ["sakura_cat"], "rewardDesc": "已解锁粉樱猫猫屋", "enabled": true }`
   - 建议在 `users` 集合建立复合索引提升全服排行查询速度：
     - 通关榜索引：`clearedCount (-1), goldFrames (-1), globalBestChain (-1)`
     - 连锁榜索引：`globalBestChain (-1), clearedCount (-1), goldFrames (-1)`
3. **部署 `gameApi` 云函数**
   - 在微信开发者工具左侧目录右键 `cloudfunctions/gameApi` → 点击 **「上传并部署：云端安装依赖」**，等待部署完成即可！
