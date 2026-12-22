-- routes-v11 club-notify-level(2026-12-19):iOS 俱乐部默认通知级别 GET/POST /api/club/settings/notify-level。
-- 类别:① 新表 club_notify_default、club_notify_default_request(IF NOT EXISTS)+ ③ 数据迁移(sys_config 一行功能开关,默认 false)。
-- 为什么新表:club 表与 IM 表里都没有俱乐部级默认通知设置;写接口要版本号 CAS 与 (会员, request_id) 幂等回执,
--   不能塞进 club 表(会把 club 行的 update_time / 乐观并发和其他开放设置搅在一起)。
-- 只存级别(0 所有消息 / 1 仅提及我)、版本、操作人;不存任何消息内容或设备信息。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚(仅在接口未开放、表内无需保留的数据时):
--   DROP TABLE IF EXISTS club_notify_default_request;
--   DROP TABLE IF EXISTS club_notify_default;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.clubNotifyLevel';

CREATE TABLE IF NOT EXISTS club_notify_default (
  club_id BIGINT NOT NULL,
  level TINYINT NOT NULL COMMENT '0=所有消息 1=仅提及我',
  version BIGINT NOT NULL COMMENT '版本号,首次配置为 1,每次修改 +1(CAS)',
  update_by BIGINT NOT NULL COMMENT '最后修改的主理人会员 id',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (club_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部默认通知级别';

CREATE TABLE IF NOT EXISTS club_notify_default_request (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  request_id VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  club_id BIGINT NOT NULL,
  level TINYINT NOT NULL,
  base_version BIGINT NOT NULL COMMENT '客户端提交时看到的版本',
  status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'APPLIED / REJECTED',
  result_version BIGINT NOT NULL COMMENT 'APPLIED=新版本;REJECTED=当时的当前版本',
  rejection_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  create_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_club_notify_request (member_id, request_id),
  KEY idx_club_notify_request_club (club_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部默认通知级别写请求幂等回执';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-俱乐部默认通知级别', 'feature.flag.clubNotifyLevel', 'false', 'N', 'admin', NOW(),
       'GET/POST /api/club/settings/notify-level;关时返回 403 FEATURE_DISABLED 且不读写库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.clubNotifyLevel');
