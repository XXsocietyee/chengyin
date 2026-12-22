-- be-missing-routes(2026-12-19):iOS Live Activity(灵动岛/锁屏卡)推送令牌登记,供 POST /api/live-activity/token 使用。
-- 类别:① 新表 app_live_activity_token(IF NOT EXISTS)+ ③ 数据迁移(sys_config 一行功能开关,默认 false)。
-- 为什么新表:全仓没有推送令牌存储;Live Activity 令牌按 (会员, scope, attributesType, planKey, activityId) 幂等、
--   新令牌覆盖旧令牌、ENDED 只改状态,与设备令牌的唯一键不同,不能共用一张表。
-- PUSH_TO_START 行的 plan_key / activity_id 存空串(不是 NULL),好让唯一键生效。时间一律 UTC。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚(仅在接口未开放、表内无需保留的数据时):
--   DROP TABLE IF EXISTS app_live_activity_token;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.liveActivityToken';

CREATE TABLE IF NOT EXISTS app_live_activity_token (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  scope VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  attributes_type VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  plan_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
  activity_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
  environment VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  bundle_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  locale VARCHAR(35) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
  token VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'ACTIVE',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_live_activity_token (member_id, scope, attributes_type, plan_key, activity_id, environment, bundle_id),
  KEY idx_live_activity_plan (plan_key, scope, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Live Activity 推送令牌(UTC)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-Live Activity 令牌登记', 'feature.flag.liveActivityToken', 'false', 'N', 'admin', NOW(),
       'POST /api/live-activity/token;关时接口拒收且不写库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.liveActivityToken');
