-- cloud-1209 backend-routes:外部小游戏(H5 / Cocos Web 构建)投稿 → 审核 → 发布 → 目录。
-- 类别:① 新表(3 张,均 IF NOT EXISTS)+ ③ 数据迁移(sys_menu 一行 F 按钮权限)。生产执行须负责人另行授权。
-- 包体按 JSON 文本整包存 app_external_game_package.archive(解码后 ≤10MB,原始 JSON ≤14MB);
-- 生产 MySQL 的 max_allowed_packet 须 ≥ 16MB,否则大包写入会被库拒(接口报错、整笔回滚,不会写半截)。
-- 回滚:bak_external_game_20261210_rollback.sql。

CREATE TABLE IF NOT EXISTS app_external_game_submission (
  id BIGINT NOT NULL AUTO_INCREMENT,
  author_member_id BIGINT NOT NULL,
  game_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(160) NOT NULL,
  author_name VARCHAR(255) NULL,
  summary VARCHAR(2000) NULL,
  content_rating VARCHAR(8) NOT NULL,
  entry VARCHAR(255) NOT NULL,
  permissions_json VARCHAR(512) NOT NULL,
  allowed_domains_json VARCHAR(4096) NOT NULL,
  package_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  archive_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  package_bytes INT NOT NULL,
  file_count INT NOT NULL,
  status VARCHAR(16) NOT NULL,
  reject_reason VARCHAR(1000) NULL,
  reviewer VARCHAR(64) NULL,
  reviewed_at DATETIME NULL,
  published TINYINT NOT NULL DEFAULT 0,
  published_at DATETIME NULL,
  template_id BIGINT NULL,
  review_due_at DATETIME NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ext_game_author (author_member_id, id),
  KEY idx_ext_game_game (game_id, published, status),
  KEY idx_ext_game_status (status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS app_external_game_package (
  submission_id BIGINT NOT NULL,
  archive LONGTEXT NOT NULL,
  PRIMARY KEY (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS app_external_game_report (
  id BIGINT NOT NULL AUTO_INCREMENT,
  reporter_member_id BIGINT NOT NULL,
  request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  game_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version VARCHAR(32) NULL,
  sha256 CHAR(64) NULL,
  reason_code VARCHAR(32) NOT NULL,
  detail VARCHAR(2000) NULL,
  blocked TINYINT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ext_game_report_request (reporter_member_id, request_id),
  KEY idx_ext_game_report_game (game_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 后台审核权限:挂在「官方主题」菜单下,一行 F 按钮;父菜单缺失或不唯一时不写(回读失败,fail-closed)。
-- 故意不写 sys_role_menu:授予 0 个角色,超管走通配,其他角色由负责人单独授予。
SET @extGameParentCount := (
    SELECT COUNT(1) FROM sys_menu
    WHERE menu_type = 'C' AND component = 'business/topic/index' AND route_name = 'OfficialTopic');
SET @extGameParent := (
    SELECT MIN(menu_id) FROM sys_menu
    WHERE menu_type = 'C' AND component = 'business/topic/index' AND route_name = 'OfficialTopic');
SET @extGameExisting := (
    SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:externalGame:review');

INSERT INTO sys_menu
  (menu_name, parent_id, order_num, path, component, `query`, route_name,
   is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '外部小游戏审核', @extGameParent, 96, '', '', '', '',
       1, 0, 'F', '0', '0', 'business:externalGame:review', '#', 'migration', NOW(),
       'cloud-1209:外部小游戏投稿列表/通过/驳回/下架'
FROM dual
WHERE @extGameParentCount = 1 AND @extGameExisting = 0;

-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('app_external_game_submission', 'app_external_game_package', 'app_external_game_report')) = 3
  AND (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:externalGame:review' AND menu_type = 'F') = 1
  AND (SELECT COUNT(1) FROM sys_role_menu rm JOIN sys_menu m ON m.menu_id = rm.menu_id
        WHERE m.perms = 'business:externalGame:review') = 0
) AS external_game_ready;
