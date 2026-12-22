-- routes-v11 support-tickets(2026-12-19):iOS「我的工单」只读接口 POST /api/support/tickets/list|detail 的功能开关。
-- 类别:③ 数据迁移(sys_config 一行功能开关,默认 false)。无表结构改动:读的是既有 cms_support_ticket
--   (migration_20261203_support_ticket.sql),只按 member_id 取本人工单,不读 contact / source_ip。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚:DELETE FROM sys_config WHERE config_key = 'feature.flag.supportTickets';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-我的工单读取', 'feature.flag.supportTickets', 'false', 'N', 'admin', NOW(),
       'POST /api/support/tickets/list|detail;关时返回 409 CS_CAPABILITY_NOT_ENABLED 且不查库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.supportTickets');
