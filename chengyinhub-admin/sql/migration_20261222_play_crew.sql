-- 一起玩的队伍(免费私密队,最多 4 人,建队 12 小时后结束)。说明见 docs/api/play-crew.md。
-- 类别:① 新表 1 张(IF NOT EXISTS)+ ③ 数据迁移(sys_config 一行开关,默认 false,已有则不动)。可重复执行。
-- 成员、人数、到期与群聊仍在 play_team(owner_type=91,owner_id=-队长 id)/ play_team_member / team_<id> 会话;
-- 本表不存成员 id:create_key = SHA-256(成员 id + requestId),只用于建队重试幂等。
-- 上线前走 chengyin-db-migrate 只读预检 + 用户确认;迁移先于 jar 落库。开关在 #453 年龄门禁上线前必须保持关闭。
-- 回滚(先把开关关掉或确认未开,再执行;play_team 里 owner_type=91 的行留着无害,活动队伍入口都不认它们):
--   UPDATE sys_config SET config_value = 'false' WHERE config_key = 'feature.flag.playTogether';
--   DROP TABLE IF EXISTS play_crew;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.playTogether';

CREATE TABLE IF NOT EXISTS play_crew (
  team_id BIGINT NOT NULL COMMENT 'play_team.id(owner_type=91)',
  create_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA-256(成员 id + requestId),建队幂等',
  join_code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '10 位邀请码,只有队长看得到',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (team_id),
  UNIQUE KEY uk_play_crew_create (create_key),
  UNIQUE KEY uk_play_crew_join (join_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='一起玩的免费私密队,不是活动或票务凭证';

INSERT INTO sys_config
  (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-一起玩的队伍', 'feature.flag.playTogether', 'false', 'N', 'admin', NOW(),
       '默认关闭。关着时不能新建或加入,已在队里的人仍可查看与退出。#453 年龄门禁上线前不得打开。'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.playTogether');

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'play_crew' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_crew'
         AND column_name IN ('team_id','create_key','join_code','created_at')) = 4
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_crew') = 4
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_crew' AND index_name = 'uk_play_crew_create'
         AND non_unique = 0) = 'create_key'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_crew' AND index_name = 'uk_play_crew_join'
         AND non_unique = 0) = 'join_code'
  AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.playTogether') = 1
  AS assertion_ok;
