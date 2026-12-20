-- be-creators(bet ⑤)迷你模板 / 以走代编 / 复刻署名 / 创作者统计。合同:docs/api/mini-template.md
-- 执行方式:走 chengyin-db-migrate,只读预检后由用户确认;本文件未在任何库上执行过。部署新 jar 前先落库
--   (旧 jar 不读新表/新列,不受影响)。
-- 可重复执行:建表 IF NOT EXISTS;加列先查 information_schema;开关行 NOT EXISTS 插入。
-- 依赖:track_draft(migration_m8_track_draft.sql)、sys_config(RuoYi 基础表)。
--
-- 为什么新建 creator_template_lineage 而不是给 cms_topic 加列:
--   cms_topic 是 100+ 列的聚合根,复制链路是「手抄字段清单」(TopicContentCopyServiceImpl.copyTopicBasicInfo),
--   加列必须同步每条复制/回读/夹具,且 cms_topic_content_revision 的迁移已明确「cms_topic 不加列」。
--   复刻血缘与 allow-forks 是 1:1、只追加的旁路事实,还需要按 root_topic_id / forked_from_topic_id 建索引
--   才能算「在 N 个城市运行」—— content_contract_json 里的 sourceContentRevisionId 是 JSON,不可索引计数。
--   内容本身仍只在 cms_topic / 章节 / 节点 / cms_topic_content_revision,本表不存任何内容副本。
--
-- 回退(Rollback):开关置 false 即停用全部接口(feature.flag.miniTemplate)。表与列保留不删 ——
--   DROP TABLE creator_template_lineage 只会丢失署名链;track_draft 两列为可空列,旧 jar 不读。禁止 DROP 列。

CREATE TABLE IF NOT EXISTS creator_template_lineage (
    topic_id BIGINT NOT NULL COMMENT '迷你模板对应的 cms_topic.id(一对一)',
    member_id BIGINT NOT NULL COMMENT '创建该行时的作者会员 id',
    origin VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'BUILDER=搭建器 / WALK=以走代编 / FORK=复刻',
    allow_fork TINYINT NOT NULL DEFAULT 1 COMMENT '是否允许他人复刻:1允许 0关闭',
    difficulty VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'EASY/NORMAL/HARD(搭建器字段,主题表无此列)',
    forked_from_topic_id BIGINT NULL COMMENT '复刻来源主题;原创为 NULL',
    forked_from_revision_id BIGINT NULL COMMENT '复刻时采用的 cms_topic_content_revision.id;原创为 NULL',
    root_topic_id BIGINT NOT NULL COMMENT '署名链根(原创 = 自身 topic_id)',
    depth INT NOT NULL DEFAULT 0 COMMENT '距根的复刻层数',
    track_draft_id BIGINT NULL COMMENT 'WALK 来源的 track_draft.id',
    request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '首次写入的请求号(幂等辅助)',
    create_time DATETIME NOT NULL,
    update_time DATETIME NOT NULL,
    PRIMARY KEY (topic_id),
    UNIQUE KEY uk_creator_lineage_request (member_id, request_id),
    KEY idx_creator_lineage_member (member_id, create_time),
    KEY idx_creator_lineage_root (root_topic_id),
    KEY idx_creator_lineage_parent (forked_from_topic_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='创作者迷你模板血缘与复刻开关(内容仍在 cms_topic)';

SET @walk_coord_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'track_draft' AND column_name = 'coord_system');
SET @walk_coord_sql := IF(@walk_coord_exists = 0,
    'ALTER TABLE track_draft ADD COLUMN coord_system VARCHAR(16) NULL DEFAULT NULL COMMENT ''polyline/waypoint 坐标系;以走代编恒为 WGS84,旧行 NULL'' AFTER waypoint_json',
    'SELECT 1');
PREPARE walk_coord_stmt FROM @walk_coord_sql;
EXECUTE walk_coord_stmt;
DEALLOCATE PREPARE walk_coord_stmt;

SET @walk_source_exists := (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'track_draft' AND column_name = 'source');
SET @walk_source_sql := IF(@walk_source_exists = 0,
    'ALTER TABLE track_draft ADD COLUMN source VARCHAR(16) NULL DEFAULT NULL COMMENT ''WALK=创作者以走代编(受独立定位授权约束);旧 M8 行 NULL'' AFTER coord_system',
    'SELECT 1');
PREPARE walk_source_stmt FROM @walk_source_sql;
EXECUTE walk_source_stmt;
DEALLOCATE PREPARE walk_source_stmt;

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-创作者迷你模板', 'feature.flag.miniTemplate', 'false', 'N', 'admin', NOW(),
       '迷你模板/以走代编/复刻署名/创作者统计 /api/creator/**;默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.miniTemplate');

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables
          WHERE table_schema = DATABASE() AND table_name = 'creator_template_lineage') = 1
   AND (SELECT COUNT(*) FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'track_draft'
            AND column_name IN ('coord_system', 'source')) = 2
   AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.miniTemplate') >= 1
   AS mini_template_ready;
