-- 2026-12-22 一起玩·在场名单(/api/play/presence):每个玩家对每个游戏「让别人看到我在玩」的回答。
-- 一个会员 × 一个游戏(scope_kind + scope_id,不分城市)一行;visible 0 = 不让看,1 = 让看。没有行 = 还没问过。
-- 不存位置、进度、时间线或任何定位授权;与定位授权互不读写。在场本身只在 Redis(150 秒过期),不进库。
-- 账号注销时按 member_id 整行删除(AccountDeregistrationServiceImpl → IPlayPresenceService.eraseMember)。
--
-- 同时登记开关 feature.flag.playTogether(默认 false)。并行 PR feature/play-crew-1222 用同一个键、同一个默认值:
-- 只在缺行时插入,已存在不改值、不改 remark。
--
-- 可重复执行:CREATE TABLE IF NOT EXISTS + NOT EXISTS 插入。
-- 回滚(先回退读这张表的 jar 再执行;会丢弃玩家已给出的回答,回退后在场名单接口不再存在):
--   DROP TABLE IF EXISTS play_presence_choice;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.playTogether' AND config_value = 'false';
--   (开关行若已被 feature/play-crew-1222 依赖,只删表,保留开关行。)
CREATE TABLE IF NOT EXISTS play_presence_choice (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  member_id BIGINT NOT NULL COMMENT '会员ID',
  scope_kind VARCHAR(16) NOT NULL COMMENT 'TOPIC / EVENT / CITY_GAME',
  scope_id VARCHAR(32) NOT NULL COMMENT 'topicId / activityId / monopoly|mist|orienteering',
  visible TINYINT NOT NULL COMMENT '0 不让别人看到 1 让别人看到',
  update_time DATETIME NOT NULL COMMENT '最后一次回答时间',
  UNIQUE KEY uk_play_presence_choice (member_id, scope_kind, scope_id),
  KEY idx_play_presence_choice_scope (scope_kind, scope_id, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='一起玩:在场名单可见性回答(每人每游戏一行)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-一起玩', 'feature.flag.playTogether', 'false', 'N', 'admin', NOW(),
       '一起玩(在场名单 / 小队)。默认关;关着时 /api/play/presence 返回 404 PLAY_TOGETHER_OFF'
FROM DUAL WHERE NOT EXISTS (
  SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.playTogether'
);
