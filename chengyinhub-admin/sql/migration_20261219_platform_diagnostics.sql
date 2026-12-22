-- be-platform L09:iOS MetricKit 诊断上报表 app_diagnostic_report + 开关 feature.flag.appDiagnostics。
-- 接口合同见 docs/api/diagnostics.md。
--
-- 为什么新建表:仓内没有承载客户端崩溃/卡顿诊断的表。biz_event_log 是行为事件(properties 限 4000 字、
-- 敏感键拦截、365 天留存),MetricKit 调用栈单条可达数百 KB、需要更短留存且不与会员行为画像混用,故单列一表。
-- 本表不存 member_id / openid / IP:诊断与账号解耦,注销不需要额外清理;按 create_time 由
-- dataRetentionCleanupTask 分批删除(chengyin.retention.diagnostics-days,默认 90 天)。
--
-- 幂等:CREATE TABLE IF NOT EXISTS;配置行 NOT EXISTS 才插。
-- 执行:按 chengyin-db-migrate 流程只读预检 + 用户确认后执行,必须先于新 jar。push 不等于落库。
-- 回滚(确认新 jar 已回退或开关关闭后):
--   DROP TABLE IF EXISTS app_diagnostic_report;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.appDiagnostics';

CREATE TABLE IF NOT EXISTS app_diagnostic_report (
  id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  payload_sha256 CHAR(64) NOT NULL COMMENT '归一后单个 payload JSON 的 SHA-256;重复上报幂等',
  platform VARCHAR(16) NOT NULL COMMENT '客户端平台 ios/android',
  app_version VARCHAR(32) NULL COMMENT '客户端版本号',
  os_version VARCHAR(64) NULL COMMENT '系统版本原文',
  device_model VARCHAR(32) NULL COMMENT '硬件型号码(如 iPhone16,1),不含设备名',
  region VARCHAR(8) NULL COMMENT '发行区域 CN/US',
  test_build TINYINT NOT NULL DEFAULT 0 COMMENT '1=测试包(TestFlight/开发版)',
  crash_count INT NOT NULL DEFAULT 0 COMMENT 'crashDiagnostics 条数',
  hang_count INT NOT NULL DEFAULT 0 COMMENT 'hangDiagnostics 条数',
  cpu_exception_count INT NOT NULL DEFAULT 0 COMMENT 'cpuExceptionDiagnostics 条数',
  disk_write_exception_count INT NOT NULL DEFAULT 0 COMMENT 'diskWriteExceptionDiagnostics 条数',
  app_launch_count INT NOT NULL DEFAULT 0 COMMENT 'appLaunchDiagnostics 条数',
  time_begin_utc DATETIME NULL COMMENT 'payload timeStampBegin(UTC);无法解析为 NULL',
  time_end_utc DATETIME NULL COMMENT 'payload timeStampEnd(UTC);无法解析为 NULL',
  payload_bytes INT NOT NULL COMMENT '归一后 payload JSON 字节数',
  payload_json MEDIUMTEXT NOT NULL COMMENT '归一后 payload JSON(只保留 MetricKit 已知顶层键)',
  received_at_utc DATETIME(3) NOT NULL COMMENT '服务端接收时刻(UTC)',
  create_time DATETIME NOT NULL COMMENT '服务端写入时刻(库时区);留存清理锚点',
  PRIMARY KEY (id),
  UNIQUE KEY uk_app_diagnostic_payload (payload_sha256),
  KEY idx_app_diagnostic_create_time (create_time),
  KEY idx_app_diagnostic_version (platform, app_version, received_at_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='客户端 MetricKit 诊断上报(L09)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT 'App 诊断上报', 'feature.flag.appDiagnostics', 'false', 'N', 'migration', NOW(),
       'be-platform L09:开=接收 POST /api/app/diagnostics;关=拒收,客户端保留本地缓冲'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.appDiagnostics');
