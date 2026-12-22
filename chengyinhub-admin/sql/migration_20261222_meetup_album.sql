-- backend-1222 S2:活动相册(仅参与者与主办方可见)。合同见 docs/api/meetup-album.md。
-- 类别:① 新表(7 张,均 IF NOT EXISTS,可重复执行)+ ③ 数据迁移(sys_config 开关一行、sys_menu 两行 F 按钮权限)。
-- 生产执行须负责人另行授权;本文件不授予任何角色(sys_role_menu 不写),超管走通配。
-- 开关 feature.flag.meetupAlbum 默认 false:建表后功能仍整体关闭,开启须负责人在后台改为 true。
--
-- 回滚(撤销步骤,按顺序;先把开关改回 false 或删掉,再部署旧 jar,最后执行):
--   UPDATE sys_config SET config_value = 'false' WHERE config_key = 'feature.flag.meetupAlbum';
--   DELETE FROM sys_role_menu WHERE menu_id IN (SELECT menu_id FROM sys_menu WHERE perms IN ('business:meetupAlbum:list','business:meetupAlbum:review'));
--   DELETE FROM sys_menu WHERE perms IN ('business:meetupAlbum:list','business:meetupAlbum:review') AND menu_type = 'F';
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.meetupAlbum';
--   -- 删表前先导出 meetup_album_file_purge 里 state<>'DONE' 的 object_key,按现有删除方式清掉存储对象,
--   -- 否则这些文件在存储里成为无人认领的孤儿:
--   DROP TABLE IF EXISTS meetup_album_file_purge;
--   DROP TABLE IF EXISTS meetup_album_retention;
--   DROP TABLE IF EXISTS meetup_album_share;
--   DROP TABLE IF EXISTS meetup_album_appeal;
--   DROP TABLE IF EXISTS meetup_album_takedown_quota;
--   DROP TABLE IF EXISTS meetup_album_takedown;
--   DROP TABLE IF EXISTS meetup_album_photo;
-- business_audit_event 里 domain_type='MEETUP_ALBUM' 的审计行是不可变留痕,回滚不删。

CREATE TABLE IF NOT EXISTS meetup_album_photo (
  id BIGINT NOT NULL AUTO_INCREMENT,
  activity_id BIGINT NOT NULL COMMENT '场次 cms_activity.id',
  photographer_member_id BIGINT NOT NULL COMMENT '拍摄者(上传者)',
  node_id BIGINT NULL COMMENT '拍摄于路线的哪一站 cms_topic_node.id;不存坐标',
  object_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '服务端生成的随机对象键;只存去元数据重编码后的副本',
  content_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  byte_size INT NOT NULL,
  width INT NOT NULL,
  height INT NOT NULL,
  state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'VISIBLE' COMMENT 'VISIBLE / HIDDEN',
  hidden_at DATETIME NULL,
  review_status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'NONE' COMMENT 'NONE / PENDING / KEPT_HIDDEN / RESTORED',
  review_reason VARCHAR(200) NULL COMMENT '客服给拍摄者看的简短理由',
  reviewed_by VARCHAR(64) NULL,
  reviewed_at DATETIME NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_meetup_album_photo_object (object_key),
  KEY idx_meetup_album_photo_activity (activity_id, state, id),
  KEY idx_meetup_album_photo_photographer (photographer_member_id, activity_id),
  KEY idx_meetup_album_photo_review (review_status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册照片';

CREATE TABLE IF NOT EXISTS meetup_album_takedown (
  id BIGINT NOT NULL AUTO_INCREMENT,
  photo_id BIGINT NOT NULL,
  activity_id BIGINT NOT NULL,
  requester_member_id BIGINT NOT NULL COMMENT '只给客服看;任何 App 回包、照片状态与日志都不带',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_meetup_album_takedown_once (photo_id, requester_member_id),
  KEY idx_meetup_album_takedown_requester (requester_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册下架请求(同人同图只记一次)';

CREATE TABLE IF NOT EXISTS meetup_album_takedown_quota (
  member_id BIGINT NOT NULL,
  activity_id BIGINT NOT NULL,
  used INT NOT NULL DEFAULT 0,
  PRIMARY KEY (member_id, activity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册下架请求每人每场计数';

CREATE TABLE IF NOT EXISTS meetup_album_appeal (
  photo_id BIGINT NOT NULL COMMENT '每张被隐藏的照片只有一条申诉',
  photographer_member_id BIGINT NOT NULL,
  appeal_text VARCHAR(500) NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_meetup_album_appeal_photographer (photographer_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册拍摄者申诉';

CREATE TABLE IF NOT EXISTS meetup_album_share (
  id BIGINT NOT NULL AUTO_INCREMENT,
  activity_id BIGINT NOT NULL,
  token_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '只存令牌哈希,原令牌只在创建回包出现一次',
  created_by_member_id BIGINT NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_meetup_album_share_token (token_sha256),
  KEY idx_meetup_album_share_activity (activity_id),
  KEY idx_meetup_album_share_creator (created_by_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册分享链接';

CREATE TABLE IF NOT EXISTS meetup_album_file_purge (
  id BIGINT NOT NULL AUTO_INCREMENT,
  object_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / DONE',
  attempt_count INT NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_meetup_album_file_purge_object (object_key),
  KEY idx_meetup_album_file_purge_due (state, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册存储对象删除队列(不含任何会员信息)';

-- 照片保留:仓库里没有现成的「活动照片保留期」规则,按负责人定的兜底口径 —— 场次被删除或取消后保留 30 天,
-- 再交给同一个删除队列。cms_activity 删除不留时间戳,所以由清理任务第一次看到时记下(取消取 cancel_time);场次恢复则删掉这行。
CREATE TABLE IF NOT EXISTS meetup_album_retention (
  activity_id BIGINT NOT NULL,
  ended_at DATETIME NOT NULL COMMENT '场次取消时间,或清理任务首次看到已删除的时间;满 30 天照片入删除队列',
  reason VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'DELETED / CANCELLED',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (activity_id),
  KEY idx_meetup_album_retention_ended (ended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='活动相册:已删除/已取消场次的照片保留起点';

-- 功能开关:默认关闭;已存在则不改值(负责人可能已手动设置)。
SET @meetupAlbumFlagExisting := (SELECT COUNT(1) FROM sys_config WHERE config_key = 'feature.flag.meetupAlbum');
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '活动相册开关', 'feature.flag.meetupAlbum', 'false', 'N', 'migration', NOW(),
       'backend-1222:活动相册整体开关,默认 false;仅 true/1 开启'
FROM dual
WHERE @meetupAlbumFlagExisting = 0;

-- 客服权限:挂在「审核工作台」(perms=business:audit:list 的 C 菜单)下;父菜单缺失或不唯一时不写,回读断言随即失败。
-- 故意不写 sys_role_menu:授予 0 个角色。
SET @meetupAlbumParentCount := (
    SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:audit:list' AND menu_type = 'C');
SET @meetupAlbumParent := (
    SELECT MIN(menu_id) FROM sys_menu WHERE perms = 'business:audit:list' AND menu_type = 'C');
SET @meetupAlbumListExisting := (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:meetupAlbum:list');
SET @meetupAlbumReviewExisting := (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:meetupAlbum:review');

INSERT INTO sys_menu
  (menu_name, parent_id, order_num, path, component, `query`, route_name,
   is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '活动相册下架查看', @meetupAlbumParent, 97, '', '', '', '',
       1, 0, 'F', '0', '0', 'business:meetupAlbum:list', '#', 'migration', NOW(),
       'backend-1222:活动相册下架请求列表与照片查看'
FROM dual
WHERE @meetupAlbumParentCount = 1
  AND @meetupAlbumListExisting = 0;

INSERT INTO sys_menu
  (menu_name, parent_id, order_num, path, component, `query`, route_name,
   is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '活动相册下架裁决', @meetupAlbumParent, 98, '', '', '', '',
       1, 0, 'F', '0', '0', 'business:meetupAlbum:review', '#', 'migration', NOW(),
       'backend-1222:活动相册照片维持隐藏或恢复(写审计)'
FROM dual
WHERE @meetupAlbumParentCount = 1
  AND @meetupAlbumReviewExisting = 0;

-- 回读:7 张表齐、开关一行、两条权限各一行且没有任何角色被授予。
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('meetup_album_photo', 'meetup_album_takedown', 'meetup_album_takedown_quota',
                        'meetup_album_appeal', 'meetup_album_share', 'meetup_album_file_purge',
                        'meetup_album_retention')) = 7
  AND (SELECT COUNT(1) FROM sys_config WHERE config_key = 'feature.flag.meetupAlbum') = 1
  AND (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:meetupAlbum:list' AND menu_type = 'F') = 1
  AND (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:meetupAlbum:review' AND menu_type = 'F') = 1
  AND (SELECT COUNT(1) FROM sys_role_menu rm JOIN sys_menu m ON m.menu_id = rm.menu_id
        WHERE m.perms IN ('business:meetupAlbum:list', 'business:meetupAlbum:review')) = 0
) AS meetup_album_ready;
