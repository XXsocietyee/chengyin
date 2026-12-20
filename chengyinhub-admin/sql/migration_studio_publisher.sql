-- TEST only. Individual, free public distribution of a separately reviewed version.
-- No changes to member roles, club grants, merchant rights, billing or production access.
CREATE TABLE IF NOT EXISTS studio_publisher_grant (
    id BIGINT NOT NULL AUTO_INCREMENT,
    member_id BIGINT NOT NULL,
    identity_id BIGINT NOT NULL,
    identity_changed_at DATETIME NOT NULL,
    consent_id BIGINT NOT NULL,
    terms_version VARCHAR(32) NOT NULL,
    status VARCHAR(16) NOT NULL,
    reason VARCHAR(200) NOT NULL DEFAULT '',
    applied_at DATETIME(3) NOT NULL,
    expires_at DATETIME(3) DEFAULT NULL,
    PRIMARY KEY (id),
    KEY ix_studio_publisher_member (member_id,id),
    KEY ix_studio_publisher_queue (status,id),
    CONSTRAINT chk_studio_publisher_state CHECK (
        (status IN ('PENDING','REJECTED','WITHDRAWN') AND expires_at IS NULL)
        OR (status IN ('ACTIVE','REVOKED') AND expires_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 个人免费公开发布资格申请，过期按数据库时钟判定';

-- Append-only action and idempotency receipts. Expiry is fixed at approval and
-- projected from the immutable deadline, without a scheduled job or a synthetic user.
CREATE TABLE IF NOT EXISTS studio_publisher_audit (
    id BIGINT NOT NULL AUTO_INCREMENT,
    grant_id BIGINT NOT NULL,
    actor_type VARCHAR(12) NOT NULL,
    actor_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    intent_hash CHAR(64) NOT NULL,
    operation VARCHAR(16) NOT NULL,
    result_status VARCHAR(16) NOT NULL,
    reason VARCHAR(200) NOT NULL DEFAULT '',
    created_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_publisher_request (actor_type,actor_id,request_id),
    KEY ix_studio_publisher_audit (grant_id,id),
    CONSTRAINT fk_studio_publisher_audit_grant FOREIGN KEY (grant_id) REFERENCES studio_publisher_grant (id),
    CONSTRAINT chk_studio_publisher_actor CHECK (actor_type IN ('MEMBER','ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 个人公开发布资格操作审计';
