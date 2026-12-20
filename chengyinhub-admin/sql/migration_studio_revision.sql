-- TEST only. Retry receipts outlive temporary vaults. No duplicate documents or publisher rights.
CREATE TABLE IF NOT EXISTS studio_revision (
    owner_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    base_submission_id CHAR(36) NOT NULL,
    submission_id CHAR(36) NOT NULL,
    intent_hash CHAR(64) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (owner_id, request_id),
    UNIQUE KEY uk_studio_revision_parent (base_submission_id),
    UNIQUE KEY uk_studio_revision_child (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 送审续作关系及幂等凭证';
