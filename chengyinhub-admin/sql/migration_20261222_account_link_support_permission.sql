-- 账号合并(客服处理)的后台接口权限(2026-12-22)。未执行。
-- 类别:③ 数据迁移(sys_menu,仅 4 行 F 按钮权限)。页面尚未获批,不注册 C 菜单。
-- 挂在「用户管理」菜单(business/member/index)下;父菜单不存在或不唯一时不写入,回读断言随即失败(fail-closed)。可重复执行。
-- 提交与复核是两个权限点;服务端另用 MakerCheckerGuard 强制两人不同。
-- 故意不写 sys_role_menu:授予 0 个角色,由负责人另行授予。
-- 回滚:DELETE FROM sys_menu WHERE perms LIKE 'business:accountLink:%';

SET @accountLinkParentCount := (
    SELECT COUNT(1) FROM sys_menu WHERE menu_type = 'C' AND component = 'business/member/index');
SET @accountLinkParent := (
    SELECT MIN(menu_id) FROM sys_menu WHERE menu_type = 'C' AND component = 'business/member/index');

INSERT INTO sys_menu
  (menu_name, parent_id, order_num, path, component, `query`, route_name,
   is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT item.menu_name, @accountLinkParent, item.order_num, '', '', '', '',
       1, 0, 'F', '0', '0', item.perms, '#', 'migration', NOW(), item.remark
FROM (
    SELECT '账号合并查询' AS menu_name, 91 AS order_num, 'business:accountLink:list' AS perms,
           '查看合并申请与只读预览，标识只显示掩码' AS remark
    UNION ALL SELECT '账号合并提交', 92, 'business:accountLink:prepare', '选定保留账号并提交复核'
    UNION ALL SELECT '账号合并复核', 93, 'business:accountLink:approve', '复核并执行，复核人不能是提交人'
    UNION ALL SELECT '账号合并驳回', 94, 'business:accountLink:reject', '不转移任何内容,关闭申请'
) item
WHERE @accountLinkParentCount = 1
  AND NOT EXISTS (SELECT 1 FROM sys_menu existing WHERE existing.perms = item.perms);

-- 回读:恰好四行 F 权限挂在「用户管理」下。
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(1) FROM sys_menu WHERE perms IN ('business:accountLink:list', 'business:accountLink:prepare',
      'business:accountLink:approve', 'business:accountLink:reject')) = 4
  AND (SELECT COUNT(1) FROM sys_menu WHERE perms LIKE 'business:accountLink:%' AND menu_type = 'F'
          AND parent_id <=> @accountLinkParent AND @accountLinkParentCount = 1) = 4
) AS account_link_support_permission_ready;
