-- TEST 工作室送审副本。只从本人保管库读取，独立于 Redis 的短期保管周期。
-- 审核通过不发布，不创建 CMS 主题。document 包含谜底，只供有权限的审核员查看。
CREATE TABLE IF NOT EXISTS studio_submission (
    id BIGINT NOT NULL AUTO_INCREMENT,
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    vault_id CHAR(36) NOT NULL,
    project_id CHAR(36) NOT NULL,
    version INT NOT NULL,
    document MEDIUMTEXT NOT NULL COMMENT '保留原始 UTF-8 文本，禁止重新格式化',
    digest CHAR(64) NOT NULL COMMENT '原始 UTF-8 字节的 SHA-256 小写十六进制',
    status VARCHAR(16) NOT NULL,
    feedback VARCHAR(1000) DEFAULT NULL,
    submit_request_id CHAR(36) NOT NULL,
    withdraw_request_id CHAR(36) DEFAULT NULL,
    reviewer_id BIGINT DEFAULT NULL,
    review_request_id CHAR(36) DEFAULT NULL,
    submitted_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    reviewed_at DATETIME(3) DEFAULT NULL,
    listed_at DATETIME(3) DEFAULT NULL,
    listing_revision INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_submission_id (submission_id),
    UNIQUE KEY uk_studio_submission_version (owner_id, vault_id, project_id, version),
    UNIQUE KEY uk_studio_submission_submit (owner_id, submit_request_id),
    UNIQUE KEY uk_studio_submission_withdraw (owner_id, withdraw_request_id),
    UNIQUE KEY uk_studio_submission_review (reviewer_id, review_request_id),
    KEY idx_studio_submission_queue (status, id),
    KEY idx_studio_submission_catalog (status, listed_at, id),
    CONSTRAINT chk_studio_submission_status CHECK (status IN ('PENDING', 'WITHDRAWN', 'APPROVED', 'REJECTED')),
    CONSTRAINT chk_studio_submission_version CHECK (version > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 工作室冻结版本送审';

-- 房间标识由服务端生成，同一房间只属于一份已审核稿。统计归属通过送审表校验。
CREATE TABLE IF NOT EXISTS studio_release_run (
    submission_id CHAR(36) NOT NULL,
    room_id CHAR(36) NOT NULL,
    started_at DATETIME(3) NOT NULL,
    completed_at DATETIME(3) DEFAULT NULL,
    PRIMARY KEY (submission_id, room_id),
    UNIQUE KEY uk_studio_release_run_room (room_id),
    CONSTRAINT fk_studio_release_run_submission FOREIGN KEY (submission_id)
        REFERENCES studio_submission (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 已发布版本的匿名开局与完成记录';
