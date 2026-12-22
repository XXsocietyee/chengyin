-- ============================================================================
-- 回滚 migration_content_i18n_20261209.sql / migration_content_i18n_preset_tables_20261222.sql:
-- 删除 8 张内容表的 i18n 列(译文随之丢失,中文不受影响)。
-- 1222 更正:后 3 张是 preset_route / preset_route_node / preset_theme_style(原写成 cms_preset_*,那 3 张表不存在)。
-- 某张表没有 i18n 列时对应那条 DROP 会报 1091,跳过那条即可。
-- 先回滚 jar 与否都可以:列不存在时后端对「要英文」的请求按中文返回。
-- 执行前若要保留译文,先导出:
--   SELECT 'cms_topic' t, id, i18n FROM cms_topic WHERE i18n IS NOT NULL
--   UNION ALL SELECT 'cms_topic_chapter', id, i18n FROM cms_topic_chapter WHERE i18n IS NOT NULL
--   UNION ALL SELECT 'cms_topic_node', id, i18n FROM cms_topic_node WHERE i18n IS NOT NULL
--   UNION ALL SELECT 'cms_member_template', id, i18n FROM cms_member_template WHERE i18n IS NOT NULL;
-- ============================================================================
ALTER TABLE cms_topic              DROP COLUMN i18n;
ALTER TABLE cms_topic_chapter      DROP COLUMN i18n;
ALTER TABLE cms_topic_node         DROP COLUMN i18n;
ALTER TABLE cms_member_template    DROP COLUMN i18n;
ALTER TABLE growth_badge           DROP COLUMN i18n;
ALTER TABLE preset_route       DROP COLUMN i18n;
ALTER TABLE preset_route_node  DROP COLUMN i18n;
ALTER TABLE preset_theme_style DROP COLUMN i18n;
