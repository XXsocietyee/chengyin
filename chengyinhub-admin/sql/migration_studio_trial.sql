-- TEST 已审作品的独立评审。每个槽只插入一次，原始问卷和参与者名单保留在受控的外部档案。
CREATE TABLE IF NOT EXISTS studio_trial_entry (
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    digest CHAR(64) NOT NULL,
    entry_type VARCHAR(12) NOT NULL,
    reviewer_id BIGINT NOT NULL,
    input_digest CHAR(64) NOT NULL,
    summary TEXT NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (submission_id, entry_type),
    KEY idx_trial_owner (owner_id, submission_id, digest),
    CONSTRAINT chk_trial_type CHECK (entry_type IN ('PLAN', 'FIRST', 'SECOND', 'SEAL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 独立评审与试玩签收记录';
