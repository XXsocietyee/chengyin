-- 回滚 migration_20261210_external_game.sql。会删除全部外部小游戏投稿、包与举报数据;执行前先导出备份。
-- 先删权限的角色授予(若负责人已授予),再删权限行,最后删表。
DELETE rm FROM sys_role_menu rm JOIN sys_menu m ON m.menu_id = rm.menu_id
WHERE m.perms = 'business:externalGame:review';
DELETE FROM sys_menu WHERE perms = 'business:externalGame:review' AND menu_type = 'F';
DROP TABLE IF EXISTS app_external_game_report;
DROP TABLE IF EXISTS app_external_game_package;
DROP TABLE IF EXISTS app_external_game_submission;
