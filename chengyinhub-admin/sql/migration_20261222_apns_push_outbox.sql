-- be-apns-sender(2026-12-22):iOS APNs 推送发件箱 + 会员推送开关 + 功能开关 + 发送任务(默认暂停)。
-- 类别:① 新表 app_push_outbox、app_push_preference(IF NOT EXISTS)+ ③ 数据迁移(sys_config 一行开关 false、sys_job 一行暂停)。
-- 依赖:20261219_device_push_token(发送读 app_device_push_token)。
-- 为什么新表:
--   app_push_outbox —— 业务事务只写一行"要推什么、推给谁",苹果网络调用在事务外由发送任务做;event_key 唯一,
--     同一事件不会推两次。现有 im_notification_intent / committed_official_notice_wx 是站内信与微信的原意图账本,
--     语义(一次投递、UNKNOWN 不重发)与 APNs(按设备多令牌、429/5xx 退避重试、过期丢弃)不同,不能合并。
--   app_push_preference —— community_notification_preference 只管社区互动/提及/关注三类站内通知,不是推送类型;
--     不同业务合同不合并。无行 = 全部开启。
-- 时间一律 UTC(写入用 UTC_TIMESTAMP(3);starts_at_ms 为开始时刻 epoch 毫秒);不存消息正文、设备令牌或手机号。
-- 出发前提醒的「今天/明天 HH:mm 开始 · 集合点」在发送时按活动时区现算,所以只存开始时刻与集合点名称。
-- 生产执行须负责人另行授权(push ≠ 部署);须在 jar 部署前执行(账号注销会删除本表中该会员的行)。
-- 回滚(仅在开关仍为 false、发送任务仍暂停时):
--   DELETE FROM sys_job WHERE CAST(invoke_target AS BINARY) = CAST('apnsPushSenderTask.run()' AS BINARY) AND status = '1';
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.apnsPush';
--   DROP TABLE IF EXISTS app_push_preference;
--   DROP TABLE IF EXISTS app_push_outbox;

CREATE TABLE IF NOT EXISTS app_push_outbox (
  id BIGINT NOT NULL AUTO_INCREMENT,
  event_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id BIGINT NOT NULL,
  push_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(64) NOT NULL DEFAULT '',
  body VARCHAR(200) NOT NULL DEFAULT '',
  page VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  conversation_id BIGINT NULL,
  message_id BIGINT NULL,
  collapse_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  activity_id BIGINT NULL,
  ticket_id BIGINT NULL,
  starts_at_ms BIGINT NULL,
  place_name VARCHAR(64) NULL,
  state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'PENDING',
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  claim_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  claimed_until DATETIME(3) NULL,
  sent_token_ids VARCHAR(400) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
  last_error VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  create_time DATETIME(3) NOT NULL,
  update_time DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_push_outbox_event (event_key),
  KEY idx_push_outbox_due (state, next_attempt_at),
  KEY idx_push_outbox_member_conv (member_id, conversation_id, create_time),
  KEY idx_push_outbox_update (state, update_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='APNs 推送发件箱(UTC,不存消息正文)';

CREATE TABLE IF NOT EXISTS app_push_preference (
  member_id BIGINT NOT NULL,
  event_enabled TINYINT(1) NOT NULL DEFAULT 1,
  order_enabled TINYINT(1) NOT NULL DEFAULT 1,
  chat_enabled TINYINT(1) NOT NULL DEFAULT 1,
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='会员推送开关(无行=全开,UTC)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-APNs 推送发送', 'feature.flag.apnsPush', 'false', 'N', 'admin', NOW(),
       '关时业务不写推送发件箱、发送任务不调用苹果;与 feature.flag.devicePushToken(令牌登记)分开,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.apnsPush');

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT 'APNs 推送发送','DEFAULT','apnsPushSenderTask.run()','4/15 * * * * ?','3','1','1','system',NOW(),
 '默认暂停；触发时机:每15秒领取到期的推送发件箱行并发往苹果;负责人:后端负责人;启用前须配置 APNs 密钥并打开 feature.flag.apnsPush'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('apnsPushSenderTask.run()' AS BINARY));

-- runner: assert=scalar-true
SELECT COUNT(*)=1 AND MAX(status='1' AND concurrent='1')=1 FROM sys_job
WHERE CAST(invoke_target AS BINARY)=CAST('apnsPushSenderTask.run()' AS BINARY);
