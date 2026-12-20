-- TEST 发布者私有复测计划。每位发布者、每个主题节点只有一条当前计划。
CREATE TABLE IF NOT EXISTS studio_retest_plan (
    member_id BIGINT NOT NULL,
    topic_id BIGINT NOT NULL,
    node_id BIGINT NOT NULL,
    revision INT NOT NULL,
    observation VARCHAR(300) NOT NULL,
    planned_change VARCHAR(300) NOT NULL,
    target_version VARCHAR(64) NOT NULL,
    criterion VARCHAR(300) NOT NULL,
    resolved TINYINT NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    PRIMARY KEY (member_id, topic_id, node_id),
    CONSTRAINT chk_studio_retest_revision CHECK (revision > 0),
    CONSTRAINT chk_studio_retest_resolved CHECK (resolved IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 发布者节点复测计划';

-- 仅保留去重凭证，历史观察和玩家原文不进入回执。
CREATE TABLE IF NOT EXISTS studio_retest_receipt (
    member_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    PRIMARY KEY (member_id, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 复测写入去重';
