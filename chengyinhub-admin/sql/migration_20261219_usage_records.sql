-- routes-v11 usage-records(2026-12-19):iOS 设置「同意记录」只读接口 GET /api/compliance/usage-records(/request)的功能开关。
-- 类别:③ 数据迁移(sys_config 一行功能开关,默认 false)。无表结构改动:读的是既有 consent_record 与 agreement_doc,
--   只按登录会员 member_id 读 app_launch 场景记录,不读 ip_address。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚:DELETE FROM sys_config WHERE config_key = 'feature.flag.usageRecords';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-同意记录读取', 'feature.flag.usageRecords', 'false', 'N', 'admin', NOW(),
       'GET /api/compliance/usage-records(/request);关时返回 403 且不查库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.usageRecords');
