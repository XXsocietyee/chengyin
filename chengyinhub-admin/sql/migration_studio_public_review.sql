-- TEST-only second review for free public distribution. Does not change rehearsal approval or listing.
CREATE TABLE IF NOT EXISTS studio_public_review (
    id BIGINT NOT NULL AUTO_INCREMENT,
    owner_id BIGINT NOT NULL,
    submission_id CHAR(36) NOT NULL,
    digest CHAR(64) NOT NULL,
    grant_id BIGINT NOT NULL,
    materials_authorized TINYINT NOT NULL,
    privacy_authorized TINYINT NOT NULL,
    terms_version VARCHAR(32) NOT NULL,
    status VARCHAR(16) NOT NULL,
    reason VARCHAR(200) NOT NULL DEFAULT '',
    applied_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    KEY ix_public_review_owner (owner_id,submission_id,id),
    KEY ix_public_review_queue (status,id),
    KEY ix_public_review_grant (grant_id),
    CONSTRAINT fk_public_review_grant FOREIGN KEY (grant_id) REFERENCES studio_publisher_grant(id),
    CONSTRAINT fk_public_review_submission FOREIGN KEY (submission_id) REFERENCES studio_submission(submission_id),
    CONSTRAINT chk_public_review_state CHECK (status IN ('PENDING','APPROVED','REJECTED','WITHDRAWN','REVOKED')),
    CONSTRAINT chk_public_review_authority CHECK (materials_authorized = 1 AND privacy_authorized = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 个人免费公开分发独立内容复核';

CREATE TABLE IF NOT EXISTS studio_public_review_audit (
    id BIGINT NOT NULL AUTO_INCREMENT,
    review_id BIGINT NOT NULL,
    actor_type VARCHAR(12) NOT NULL,
    actor_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    intent_hash CHAR(64) NOT NULL,
    operation VARCHAR(16) NOT NULL,
    result_status VARCHAR(16) NOT NULL,
    reason VARCHAR(200) NOT NULL DEFAULT '',
    created_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_public_review_request (actor_type,actor_id,request_id),
    KEY ix_public_review_audit (review_id,id),
    CONSTRAINT fk_public_review_event FOREIGN KEY (review_id) REFERENCES studio_public_review(id),
    CONSTRAINT chk_public_review_actor CHECK (actor_type IN ('MEMBER','ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 公开分发复核操作审计';
