-- TEST-only. Every phrase has one author and immutable text. An approval is not a message.
CREATE TABLE IF NOT EXISTS studio_crew_phrase (
    id BIGINT NOT NULL AUTO_INCREMENT,
    phrase_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    content VARCHAR(40) COLLATE utf8mb4_bin NOT NULL,
    digest CHAR(64) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    submit_request CHAR(36) NOT NULL,
    submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY(id),
    UNIQUE KEY uk_phrase_id (phrase_id),
    UNIQUE KEY uk_phrase_submit (owner_id, submit_request),
    UNIQUE KEY uk_phrase_content (owner_id, digest),
    KEY idx_phrase_owner (owner_id, status, id),
    KEY idx_phrase_pending (status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS studio_crew_phrase_audit (
    id BIGINT NOT NULL AUTO_INCREMENT,
    phrase_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    digest CHAR(64) NOT NULL,
    reviewer_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    decision VARCHAR(12) NOT NULL,
    reason VARCHAR(160) NOT NULL,
    reviewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY(id),
    UNIQUE KEY uk_phrase_decision (phrase_id, decision),
    UNIQUE KEY uk_phrase_review_request (reviewer_id, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
