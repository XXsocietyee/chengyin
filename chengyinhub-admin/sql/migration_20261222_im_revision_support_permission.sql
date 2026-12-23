-- 客服查看群消息修改记录(GET /business/im/messages/{messageId}/revisions)的按钮权限 business:im:revision。
-- 类别:③ 数据迁移(sys_menu 一行 F 按钮权限)。挂在「审核工作台」(perms business:audit:list)下;
--   父菜单缺失或不唯一时不写(回读失败,fail-closed)。
-- 故意不写 sys_role_menu:授予 0 个角色,超管走通配;由负责人授给处理举报的角色(见 ops/chat-change-records.md)。
-- 可重复执行:已有同 perms 的行时不再插入。不执行生产 DDL / DML,须走 chengyin-db-migrate 只读预检 + 用户确认。
-- 回滚(先撤掉授出的角色,再删按钮):
--   DELETE FROM sys_role_menu WHERE menu_id IN (SELECT menu_id FROM (SELECT menu_id FROM sys_menu WHERE perms = 'business:im:revision') m);
--   DELETE FROM sys_menu WHERE perms = 'business:im:revision';

SET @imRevisionParentCount := (
    SELECT COUNT(1) FROM sys_menu WHERE menu_type = 'C' AND perms = 'business:audit:list');
SET @imRevisionParent := (
    SELECT MIN(menu_id) FROM sys_menu WHERE menu_type = 'C' AND perms = 'business:audit:list');
SET @imRevisionExisting := (
    SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:im:revision');

INSERT INTO sys_menu
  (menu_name, parent_id, order_num, path, component, `query`, route_name,
   is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '查看消息修改记录', @imRevisionParent, 20, '', '', '', '',
       1, 0, 'F', '0', '0', 'business:im:revision', '#', 'migration', NOW(),
       '客服查看群消息编辑/撤回前的原文'
FROM dual
WHERE @imRevisionParentCount = 1 AND @imRevisionExisting = 0;

-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:im:revision' AND menu_type = 'F') = 1
  AND (SELECT COUNT(1) FROM sys_role_menu rm JOIN sys_menu m ON m.menu_id = rm.menu_id
        WHERE m.perms = 'business:im:revision') = 0
) AS im_revision_permission_ready;
