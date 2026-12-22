-- be-platform B06:行为事件归因列 + 测试/内部账号标记 + Questify 指标视图(questify_metrics_v1)。
-- 口径与公式见 docs/questify-2026/METRICS.md;接口合同见 docs/api/platform-metrics.md。
--
-- 1) biz_event_log 增加 platform / app_version / region / revision_no / entry_channel / is_test_account。
--    全部可空或带默认值:旧 jar 的 INSERT 不写这些列也照常成功;新 jar 只在 feature.flag.platformMetrics 打开时写。
-- 2) ums_member 增加 test_account_type(0 真实 1 测试 2 内部),由后台「测试账号标记」接口维护;
--    指标视图按它实时排除,事后补标的账号其历史数据也一并排除。
-- 3) 新建只读视图 v_qm_*(SQL SECURITY INVOKER,不带 DEFINER),只读服务端事实表,不写任何数据。
-- 4) 写入 sys_config 'feature.flag.platformMetrics' = 'false'(已有则不动)。
--
-- 幂等:列 / 索引已存在则跳过;视图用 CREATE OR REPLACE;配置行 NOT EXISTS 才插。
-- 执行:按 chengyin-db-migrate 流程只读预检 + 用户确认后执行,必须先于新 jar。push 不等于落库。
-- 回滚(确认新 jar 已回退或开关关闭后):
--   DROP VIEW IF EXISTS v_qm_second_completion_cohort, v_qm_second_signup_cohort, v_qm_second_completion,
--     v_qm_second_signup, v_qm_valid_signup, v_qm_refund, v_qm_completion, v_qm_real_start, v_qm_client_event;
--   ALTER TABLE biz_event_log DROP INDEX idx_biz_event_test_name_time, DROP COLUMN platform, DROP COLUMN app_version,
--     DROP COLUMN region, DROP COLUMN revision_no, DROP COLUMN entry_channel, DROP COLUMN is_test_account;
--   ALTER TABLE ums_member DROP COLUMN test_account_type;
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.platformMetrics';

SET @qm_platform := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'platform');
SET @qm_platform_ddl := IF(@qm_platform = 0,
  'ALTER TABLE biz_event_log ADD COLUMN platform VARCHAR(16) NULL DEFAULT NULL COMMENT ''客户端平台 ios/android/wechat_mp/web;NULL=未上报''',
  'SELECT 1');
PREPARE qm_platform_stmt FROM @qm_platform_ddl;
EXECUTE qm_platform_stmt;
DEALLOCATE PREPARE qm_platform_stmt;

SET @qm_app_version := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'app_version');
SET @qm_app_version_ddl := IF(@qm_app_version = 0,
  'ALTER TABLE biz_event_log ADD COLUMN app_version VARCHAR(32) NULL DEFAULT NULL COMMENT ''客户端版本号(如 1.4.0 或 1.4.0+212)''',
  'SELECT 1');
PREPARE qm_app_version_stmt FROM @qm_app_version_ddl;
EXECUTE qm_app_version_stmt;
DEALLOCATE PREPARE qm_app_version_stmt;

SET @qm_region := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'region');
SET @qm_region_ddl := IF(@qm_region = 0,
  'ALTER TABLE biz_event_log ADD COLUMN region VARCHAR(8) NULL DEFAULT NULL COMMENT ''发行区域 ISO 3166-1 alpha-2(CN/US)''',
  'SELECT 1');
PREPARE qm_region_stmt FROM @qm_region_ddl;
EXECUTE qm_region_stmt;
DEALLOCATE PREPARE qm_region_stmt;

SET @qm_revision := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'revision_no');
SET @qm_revision_ddl := IF(@qm_revision = 0,
  'ALTER TABLE biz_event_log ADD COLUMN revision_no INT NULL DEFAULT NULL COMMENT ''内容修订号(主题/模板发布修订);NULL=与修订无关''',
  'SELECT 1');
PREPARE qm_revision_stmt FROM @qm_revision_ddl;
EXECUTE qm_revision_stmt;
DEALLOCATE PREPARE qm_revision_stmt;

SET @qm_entry := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'entry_channel');
SET @qm_entry_ddl := IF(@qm_entry = 0,
  'ALTER TABLE biz_event_log ADD COLUMN entry_channel VARCHAR(40) NULL DEFAULT NULL COMMENT ''入口渠道码(如 share_link/push/search/home_feed)''',
  'SELECT 1');
PREPARE qm_entry_stmt FROM @qm_entry_ddl;
EXECUTE qm_entry_stmt;
DEALLOCATE PREPARE qm_entry_stmt;

SET @qm_test := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND column_name = 'is_test_account');
SET @qm_test_ddl := IF(@qm_test = 0,
  'ALTER TABLE biz_event_log ADD COLUMN is_test_account TINYINT NOT NULL DEFAULT 0 COMMENT ''写入时快照:1=测试/内部账号或测试包,指标视图排除''',
  'SELECT 1');
PREPARE qm_test_stmt FROM @qm_test_ddl;
EXECUTE qm_test_stmt;
DEALLOCATE PREPARE qm_test_stmt;

SET @qm_test_index := (SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'biz_event_log' AND index_name = 'idx_biz_event_test_name_time');
SET @qm_test_index_ddl := IF(@qm_test_index = 0,
  'ALTER TABLE biz_event_log ADD INDEX idx_biz_event_test_name_time (is_test_account, event_name, occurred_at)',
  'SELECT 1');
PREPARE qm_test_index_stmt FROM @qm_test_index_ddl;
EXECUTE qm_test_index_stmt;
DEALLOCATE PREPARE qm_test_index_stmt;

SET @qm_member_flag := (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND column_name = 'test_account_type');
SET @qm_member_flag_ddl := IF(@qm_member_flag = 0,
  'ALTER TABLE ums_member ADD COLUMN test_account_type TINYINT NOT NULL DEFAULT 0 COMMENT ''指标排除标记 0真实 1测试账号 2内部账号''',
  'SELECT 1');
PREPARE qm_member_flag_stmt FROM @qm_member_flag_ddl;
EXECUTE qm_member_flag_stmt;
DEALLOCATE PREPARE qm_member_flag_stmt;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_client_event AS
SELECT e.id AS event_id, e.event_name, e.member_id, e.biz_type, e.biz_id, e.city_code,
       e.platform, e.app_version, e.region, e.revision_no, e.entry_channel, e.occurred_at
  FROM biz_event_log e
 WHERE e.is_test_account = 0
   AND NOT EXISTS (SELECT 1 FROM ums_member m WHERE m.id = e.member_id AND m.test_account_type <> 0);

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_real_start AS
SELECT s.id AS session_id, s.member_id, s.topic_id, s.activity_id,
       s.create_time AS session_created_at, MIN(a.create_time) AS real_started_at
  FROM topic_route_session s
  JOIN topic_route_action a ON a.session_id = s.id AND a.member_id = s.member_id
 WHERE NOT EXISTS (SELECT 1 FROM ums_member m WHERE m.id = s.member_id AND m.test_account_type <> 0)
 GROUP BY s.id, s.member_id, s.topic_id, s.activity_id, s.create_time;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_completion AS
SELECT s.id AS session_id, s.member_id, s.topic_id, s.activity_id, s.completed_at
  FROM topic_route_session s
 WHERE s.status = 1
   AND s.completed_at IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM ums_member m WHERE m.id = s.member_id AND m.test_account_type <> 0);

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_refund AS
SELECT f.id AS refund_id, f.source_id AS registration_id, r.member_id, r.owner_type, r.owner_id,
       f.refund_amount, COALESCE(r.payable_amount, r.total_amount, 0) AS paid_base,
       COALESCE(f.reviewed_at, f.create_time) AS refunded_at, f.payout_status,
       CASE WHEN f.payout_status IN (1, 4) THEN 1 ELSE 0 END AS settled
  FROM refund_application f
  JOIN cms_registration r ON r.id = f.source_id
 WHERE f.source_type = 'registration'
   AND f.del_flag = 0
   AND f.status = 1
   AND NOT EXISTS (SELECT 1 FROM ums_member m WHERE m.id = r.member_id AND m.test_account_type <> 0);

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_valid_signup AS
SELECT o.order_key, o.member_id, o.owner_type, o.owner_id, o.paid_at, o.pricing,
       ROW_NUMBER() OVER (PARTITION BY o.member_id ORDER BY o.paid_at, o.order_key) AS signup_rank
  FROM (
    SELECT COALESCE(NULLIF(r.parent_order_no, ''), CONCAT('registration:', r.id)) AS order_key,
           r.member_id AS member_id, MIN(r.owner_type) AS owner_type, MIN(r.owner_id) AS owner_id,
           MIN(r.payment_time) AS paid_at,
           CASE WHEN SUM(COALESCE(r.payable_amount, r.total_amount, 0)) > 0 THEN 'PAID' ELSE 'FREE' END AS pricing
      FROM cms_registration r
     WHERE r.member_id IS NOT NULL
       AND r.payment_time IS NOT NULL
       AND r.payment_status = 2
       AND r.registration_status = 2
       AND NOT EXISTS (SELECT 1 FROM ums_member m WHERE m.id = r.member_id AND m.test_account_type <> 0)
       AND NOT (COALESCE(r.payable_amount, r.total_amount, 0) > 0
                AND COALESCE((SELECT SUM(f.refund_amount) FROM refund_application f
                               WHERE f.source_type = 'registration' AND f.source_id = r.id AND f.del_flag = 0
                                 AND f.status = 1 AND f.payout_status IN (1, 4)), 0)
                    >= COALESCE(r.payable_amount, r.total_amount, 0))
     GROUP BY COALESCE(NULLIF(r.parent_order_no, ''), CONCAT('registration:', r.id)), r.member_id
  ) o;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_second_signup AS
SELECT f.member_id, f.order_key AS first_order_key, f.paid_at AS first_paid_at, f.pricing AS first_pricing,
       s.order_key AS second_order_key, s.paid_at AS second_paid_at, s.pricing AS second_pricing,
       TIMESTAMPDIFF(SECOND, f.paid_at, s.paid_at) AS seconds_after_first
  FROM v_qm_valid_signup f
  JOIN v_qm_valid_signup s ON s.member_id = f.member_id AND s.signup_rank = 2
 WHERE f.signup_rank = 1;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_second_completion AS
SELECT f.member_id, f.session_id AS first_session_id, f.topic_id AS first_topic_id, f.completed_at AS first_completed_at,
       s.session_id AS second_session_id, s.topic_id AS second_topic_id, s.completed_at AS second_completed_at,
       CASE WHEN s.topic_id = f.topic_id THEN 1 ELSE 0 END AS second_same_topic
  FROM (SELECT c.member_id, c.session_id, c.topic_id, c.completed_at,
               ROW_NUMBER() OVER (PARTITION BY c.member_id ORDER BY c.completed_at, c.session_id) AS completion_rank
          FROM v_qm_completion c) f
  JOIN (SELECT c.member_id, c.session_id, c.topic_id, c.completed_at,
               ROW_NUMBER() OVER (PARTITION BY c.member_id ORDER BY c.completed_at, c.session_id) AS completion_rank
          FROM v_qm_completion c) s
    ON s.member_id = f.member_id AND s.completion_rank = 2
 WHERE f.completion_rank = 1;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_second_signup_cohort AS
SELECT DATE(f.paid_at) AS cohort_date, w.window_days, f.pricing AS first_pricing,
       COUNT(*) AS denominator,
       SUM(CASE WHEN s.second_paid_at IS NOT NULL
                 AND s.second_paid_at <= f.paid_at + INTERVAL w.window_days DAY THEN 1 ELSE 0 END) AS numerator
  FROM v_qm_valid_signup f
  CROSS JOIN (SELECT 7 AS window_days UNION ALL SELECT 28 UNION ALL SELECT 56) w
  LEFT JOIN v_qm_second_signup s ON s.member_id = f.member_id
 WHERE f.signup_rank = 1
   AND DATE(f.paid_at) + INTERVAL (w.window_days + 1) DAY <= NOW()
 GROUP BY DATE(f.paid_at), w.window_days, f.pricing;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_qm_second_completion_cohort AS
SELECT DATE(f.completed_at) AS cohort_date, w.window_days,
       COUNT(*) AS denominator,
       SUM(CASE WHEN s.second_completed_at IS NOT NULL
                 AND s.second_completed_at <= f.completed_at + INTERVAL w.window_days DAY THEN 1 ELSE 0 END) AS numerator
  FROM (SELECT c.member_id, c.completed_at,
               ROW_NUMBER() OVER (PARTITION BY c.member_id ORDER BY c.completed_at, c.session_id) AS completion_rank
          FROM v_qm_completion c) f
  CROSS JOIN (SELECT 7 AS window_days UNION ALL SELECT 28 UNION ALL SELECT 56) w
  LEFT JOIN v_qm_second_completion s ON s.member_id = f.member_id
 WHERE f.completion_rank = 1
   AND DATE(f.completed_at) + INTERVAL (w.window_days + 1) DAY <= NOW()
 GROUP BY DATE(f.completed_at), w.window_days;

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT 'Questify 指标归因与指标读口', 'feature.flag.platformMetrics', 'false', 'N', 'migration', NOW(),
       'be-platform B06:开=事件写归因列+后台指标读口;关=保持旧行为'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.platformMetrics');
