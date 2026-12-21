-- TEST only. The immutable change, not today's directory pointer, identifies the reported edition.
CREATE TABLE IF NOT EXISTS studio_release_report (
    id BIGINT NOT NULL AUTO_INCREMENT,
    report_id CHAR(36) NOT NULL,
    reporter_id BIGINT NOT NULL,
    work_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    reason VARCHAR(16) NOT NULL,
    request_id CHAR(36) NOT NULL,
    reported_at_ms BIGINT NOT NULL,
    status VARCHAR(16) NOT NULL,
    reviewer_id BIGINT DEFAULT NULL,
    review_request_id CHAR(36) DEFAULT NULL,
    reviewed_at DATETIME(3) DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_release_report (report_id),
    UNIQUE KEY uk_release_report_edition (reporter_id,work_id,revision),
    UNIQUE KEY uk_release_report_request (reporter_id,request_id),
    UNIQUE KEY uk_release_report_decision (reviewer_id,review_request_id),
    KEY ix_release_report_queue (status,id),
    CONSTRAINT fk_release_report_change FOREIGN KEY (work_id,revision) REFERENCES studio_public_change(work_id,revision),
    CONSTRAINT chk_release_report_reason CHECK (reason IN ('UNSAFE_SITE','INAPPROPRIATE','PRIVACY','RIGHTS','BROKEN')),
    CONSTRAINT chk_release_report_state CHECK (status IN ('PENDING','DISMISSED','REVOKED','STALE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 免费公开发行举报与独立复核';
