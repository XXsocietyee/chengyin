-- ============================================================================
-- content-en 补正(1222):8 张可译内容表都要有可空 JSON 列 `i18n`,缺哪张补哪张。
--
-- 为什么有这份:migration_content_i18n_20261209.sql 把 3 张表名写错了
--   (cms_preset_route / cms_preset_route_node / cms_preset_theme_style,仓库里没有任何 SQL 建过它们;
--    真表是 preset_route / preset_route_node / preset_theme_style,见 migration_preset_route.sql 与
--    sql/base_schema_20260818.sql)。那份文件跑到第 6 条 ALTER 报 1146 Table doesn't exist 停下,
--   前 5 列已加;再跑一次在第 1 条 ALTER 报 1060 Duplicate column name 'i18n'。
--
-- ★ 发布:跳过 migration_content_i18n_20261209.sql,只跑本文件。
--   仓库里没有「把旧迁移标成已替代、不再执行」的通用机制(ci/release_migration_rehearsal.py 的
--   REPLACED_UNAPPLIED 只属于 10-29 发布包),旧文件按规矩不改不删,所以只能在这里写明。
--   万一照旧跑了 20261209:库里尚无 i18n 列时它在第 6 条 ALTER 报 1146 停下(前 5 列已加,无害);
--   已有 i18n 列时在第 1 条 ALTER 报 1060 停下(什么都没改)。两种情况接着跑本文件即可补齐。
--   不要为了让 20261209「跑通」去手工建 cms_preset_* 表。
--
-- 三种起点都安全、可重复执行任意次:
--   ① 20261209 从没跑过 → 8 列全加;② 跑到一半 → 只补缺的;③ 前 5 列已在 → 只补 3 张 preset 表。
--   每张表先查 information_schema 再决定 ALTER 还是 SELECT 1(MySQL 8 没有 ADD COLUMN IF NOT EXISTS)。
--   ADD COLUMN ... NULL 加在表尾,ALGORITHM=INSTANT,不重建表、不锁写;存量行全部为 NULL,不迁不写。
-- 依赖:preset_route(建 3 张 preset 表)、p3_phase_b_player_world_creator(growth_badge);
--   cms_topic / cms_topic_chapter / cms_topic_node / cms_member_template 来自 base schema。
-- jar 先发也安全:列不存在时只有「要英文」的请求降级为中文(日志 warn 一次),其它查询不读这一列。
--
-- 回滚(手工执行,不进迁移批;译文随列丢失,中文不受影响。要保留译文先导出 i18n IS NOT NULL 的行):
--   ALTER TABLE cms_topic           DROP COLUMN i18n;
--   ALTER TABLE cms_topic_chapter   DROP COLUMN i18n;
--   ALTER TABLE cms_topic_node      DROP COLUMN i18n;
--   ALTER TABLE cms_member_template DROP COLUMN i18n;
--   ALTER TABLE growth_badge        DROP COLUMN i18n;
--   ALTER TABLE preset_route        DROP COLUMN i18n;
--   ALTER TABLE preset_route_node   DROP COLUMN i18n;
--   ALTER TABLE preset_theme_style  DROP COLUMN i18n;
--   (bak_content_i18n_20261209_rollback.sql 已同步改成这 8 张真表。)
-- ============================================================================

-- 1/8 cms_topic
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'cms_topic' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE cms_topic ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 2/8 cms_topic_chapter
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'cms_topic_chapter' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE cms_topic_chapter ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 3/8 cms_topic_node
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'cms_topic_node' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE cms_topic_node ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 4/8 cms_member_template
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'cms_member_template' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE cms_member_template ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 5/8 growth_badge
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'growth_badge' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE growth_badge ADD COLUMN i18n JSON NULL COMMENT ''内容多语言(name_en 仍有效):{"en":{列名:译文}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 6/8 preset_route
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'preset_route' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE preset_route ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 7/8 preset_route_node
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'preset_route_node' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE preset_route_node ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 8/8 preset_theme_style
SET @i18n_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'preset_theme_style' AND column_name = 'i18n');
SET @i18n_sql := IF(@i18n_exists = 0,
    'ALTER TABLE preset_theme_style ADD COLUMN i18n JSON NULL COMMENT ''内容多语言:{"en":{列名:译文}};空=仅中文'', ALGORITHM=INSTANT',
    'SELECT 1');
PREPARE i18n_stmt FROM @i18n_sql;
EXECUTE i18n_stmt;
DEALLOCATE PREPARE i18n_stmt;

-- 回读断言:8 张表都有 i18n,且都是可空 JSON。
-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = DATABASE() AND column_name = 'i18n'
           AND data_type = 'json' AND is_nullable = 'YES'
           AND table_name IN ('cms_topic', 'cms_topic_chapter', 'cms_topic_node', 'cms_member_template',
                              'growth_badge', 'preset_route', 'preset_route_node', 'preset_theme_style')) = 8
       AS content_i18n_eight_tables_ready;
