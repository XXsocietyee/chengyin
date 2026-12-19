-- cloud-1219 业主 12-19 #16 / #50:外部游戏既能上传包，也能链接外部游戏;种类模型支持多种外部游戏。
-- 类别:② 既有表加列(可重复执行:先查 information_schema)。存量行 source_kind=PACKAGE / game_kind=HTML_PACKAGE,行为不变。
-- 依赖:migration_20261210_external_game.sql(建表)、migration_20261219_ar_model_import.sql(AR 模型，ar_model_id 只存 id 不加外键)。
-- 生产执行须负责人另行授权(走 chengyin-db-migrate 只读预检)。回退:保留列(新代码按 NULL/默认值兼容);禁止 DROP。

SET @eg_sourcekind_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'source_kind');
SET @eg_sourcekind_sql := IF(@eg_sourcekind_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN source_kind VARCHAR(16) NOT NULL DEFAULT ''PACKAGE'' COMMENT ''PACKAGE/LINK/AR_MODEL'' AFTER template_id',
    'SELECT 1');
PREPARE eg_sourcekind_stmt FROM @eg_sourcekind_sql;
EXECUTE eg_sourcekind_stmt;
DEALLOCATE PREPARE eg_sourcekind_stmt;

SET @eg_gamekind_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'game_kind');
SET @eg_gamekind_sql := IF(@eg_gamekind_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN game_kind VARCHAR(24) NOT NULL DEFAULT ''HTML_PACKAGE'' COMMENT ''HTML5_LINK/WEBGL_LINK/HTML_PACKAGE/STORY_GAME/AR_SCENE'' AFTER source_kind',
    'SELECT 1');
PREPARE eg_gamekind_stmt FROM @eg_gamekind_sql;
EXECUTE eg_gamekind_stmt;
DEALLOCATE PREPARE eg_gamekind_stmt;

SET @eg_linkurl_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'link_url');
SET @eg_linkurl_sql := IF(@eg_linkurl_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN link_url VARCHAR(2048) NULL COMMENT ''LINK:https 白名单链接'' AFTER game_kind',
    'SELECT 1');
PREPARE eg_linkurl_stmt FROM @eg_linkurl_sql;
EXECUTE eg_linkurl_stmt;
DEALLOCATE PREPARE eg_linkurl_stmt;

SET @eg_linkhost_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'link_host');
SET @eg_linkhost_sql := IF(@eg_linkhost_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN link_host VARCHAR(255) NULL AFTER link_url',
    'SELECT 1');
PREPARE eg_linkhost_stmt FROM @eg_linkhost_sql;
EXECUTE eg_linkhost_stmt;
DEALLOCATE PREPARE eg_linkhost_stmt;

SET @eg_sandboxjson_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'sandbox_json');
SET @eg_sandboxjson_sql := IF(@eg_sandboxjson_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN sandbox_json VARCHAR(1024) NULL COMMENT ''投稿时记录的沙箱声明'' AFTER link_host',
    'SELECT 1');
PREPARE eg_sandboxjson_stmt FROM @eg_sandboxjson_sql;
EXECUTE eg_sandboxjson_stmt;
DEALLOCATE PREPARE eg_sandboxjson_stmt;

SET @eg_linkmetadatajson_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'link_metadata_json');
SET @eg_linkmetadatajson_sql := IF(@eg_linkmetadatajson_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN link_metadata_json VARCHAR(4096) NULL COMMENT ''链接元数据抓取结果'' AFTER sandbox_json',
    'SELECT 1');
PREPARE eg_linkmetadatajson_stmt FROM @eg_linkmetadatajson_sql;
EXECUTE eg_linkmetadatajson_stmt;
DEALLOCATE PREPARE eg_linkmetadatajson_stmt;

SET @eg_armodelid_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission' AND column_name = 'ar_model_id');
SET @eg_armodelid_sql := IF(@eg_armodelid_exists = 0,
    'ALTER TABLE app_external_game_submission ADD COLUMN ar_model_id BIGINT NULL COMMENT ''AR_MODEL:app_ar_model_import.id'' AFTER link_metadata_json',
    'SELECT 1');
PREPARE eg_armodelid_stmt FROM @eg_armodelid_sql;
EXECUTE eg_armodelid_stmt;
DEALLOCATE PREPARE eg_armodelid_stmt;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'app_external_game_submission'
      AND column_name IN ('source_kind', 'game_kind', 'link_url', 'link_host', 'sandbox_json', 'link_metadata_json', 'ar_model_id')) = 7
   AS external_game_link_ready;
