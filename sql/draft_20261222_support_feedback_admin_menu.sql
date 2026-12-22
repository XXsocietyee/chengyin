-- r17-L16 §7 后台「客服工单」「完局反馈」菜单与按钮权限（RuoYi sys_menu）。
-- 页面：business/supportTicket/index（列表 + 处理中/关闭），business/playFeedback/index（只读）。
-- 权限：business:supportTicket:list / business:supportTicket:edit / business:playFeedback:list，与 Controller @PreAuthorize 一致。
-- 父菜单取现有「客诉工单」所在目录，取不到挂顶级(0)，可按实际菜单树调整。按 perms 幂等，重复执行不重复插入。
-- 角色授权不在本文件：如需给客服角色开放，按 migration_web_admin_roles_20260719.sql 的矩阵另行评审。
-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认。

-- 预检（只读）
SELECT menu_id, menu_name, perms FROM sys_menu
WHERE perms IN ('business:supportTicket:list', 'business:supportTicket:edit', 'business:playFeedback:list');

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache,
                      menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '客服工单',
       COALESCE((SELECT p.parent_id FROM (SELECT parent_id FROM sys_menu WHERE perms = 'business:coopcomplaint:list' LIMIT 1) p), 0),
       51, 'supportTicket', 'business/supportTicket/index', 1, 0,
       'C', '0', '0', 'business:supportTicket:list', 'message', 'admin', NOW(), 'r17-L16 §7 客服工单'
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:supportTicket:list' LIMIT 1) e);

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache,
                      menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '工单处理',
       (SELECT p.menu_id FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:supportTicket:list' LIMIT 1) p),
       1, '#', '', 1, 0,
       'F', '0', '0', 'business:supportTicket:edit', '#', 'admin', NOW(), 'r17-L16 §7 改工单状态'
FROM dual
WHERE EXISTS (SELECT 1 FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:supportTicket:list' LIMIT 1) parent_ok)
  AND NOT EXISTS (SELECT 1 FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:supportTicket:edit' LIMIT 1) e);

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache,
                      menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '完局反馈',
       COALESCE((SELECT p.parent_id FROM (SELECT parent_id FROM sys_menu WHERE perms = 'business:coopcomplaint:list' LIMIT 1) p), 0),
       52, 'playFeedback', 'business/playFeedback/index', 1, 0,
       'C', '0', '0', 'business:playFeedback:list', 'list', 'admin', NOW(), 'r17-L16 §7 完局问题反馈（只读）'
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:playFeedback:list' LIMIT 1) e);
