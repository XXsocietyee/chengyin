-- be-missing-routes(2026-12-19):iOS APNs 设备推送令牌登记,供 POST /api/device/push-token 使用。
-- 类别:① 新表 app_device_push_token(IF NOT EXISTS)+ ③ 数据迁移(sys_config 一行功能开关,默认 false)。
-- 为什么新表:现有表里没有任何设备/推送令牌存储(全仓无 apns / push_token / device_token);令牌按
--   (token, environment, bundle_id) 唯一,同一台设备换账号登录时改挂到新账号,不能塞进会员表或 IM 表。
-- 时间一律 UTC(写入用 UTC_TIMESTAMP())。不存设备型号、IP 等额外个人信息。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚(仅在接口未开放、表内无需保留的数据时):
--   DROP TABLE IF EXISTS app_device_push_token;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.devicePushToken';

CREATE TABLE IF NOT EXISTS app_device_push_token (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  platform VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'IOS',
  bundle_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  environment VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'ACTIVE',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_device_push_token (token, environment, bundle_id),
  KEY idx_device_push_member (member_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='APNs 设备推送令牌(UTC)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-设备推送令牌登记', 'feature.flag.devicePushToken', 'false', 'N', 'admin', NOW(),
       'POST /api/device/push-token;关时接口拒收且不写库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.devicePushToken');
