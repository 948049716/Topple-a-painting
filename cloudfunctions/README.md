# 微信云开发后端部署指南（`cloudfunctions/gameApi`）

本目录提供《推倒一幅画》完整的微信云开发后端服务，涵盖：
- **跨设备云存档同步与防作弊限幅**（按关取最优单调合并、换机不丢进度；服务端约束 `levelId ∈ [1, 50]`、`bestChain ≤ 112`、`bestPushes ∈ [1, 10]`，并权威校验通关第 30 关解锁「翠竹熊猫院」皮肤）
- **强制联网服务端权威签到**（按北京时间 `UTC+8` 校验自然日，拒绝离线签到并忽略客户端上报的 `skinCheckInDates`，彻底防改设备时间刷签到）
- **隐私脱敏全服真实排行榜**（通关榜 + 连锁榜 Top 50 与 Top 50 之外的数据库精确全服名次；对外仅下发脱敏玩家标识 `p_<sha256前12位>`，严禁暴露其他玩家原始微信 `OPENID`）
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
   - 建议在 `users` 集合建立复合索引提升全服排行与精确排名查询速度：
     - 通关榜索引：`clearedCount (-1), goldFrames (-1), globalBestChain (-1)`
     - 连锁榜索引：`globalBestChain (-1), clearedCount (-1), goldFrames (-1)`
3. **部署 `gameApi` 云函数**
   - 在微信开发者工具左侧目录右键 `cloudfunctions/gameApi` → 点击 **「上传并部署：云端安装依赖」**，等待部署完成即可！
