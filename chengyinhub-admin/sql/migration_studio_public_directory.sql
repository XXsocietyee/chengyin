-- TEST only. The immutable decision history pins one personal grant, review and submission.
-- Work IDs and public edition IDs must not grant access to private invites or author documents.
CREATE TABLE IF NOT EXISTS studio_public_work (
    id BIGINT NOT NULL AUTO_INCREMENT,
    work_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    vault_id CHAR(36) NOT NULL,
    project_id CHAR(36) NOT NULL,
    revision INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_public_work (work_id),
    UNIQUE KEY uk_studio_public_project (owner_id,vault_id,project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 个人作品的公开版本指针';

CREATE TABLE IF NOT EXISTS studio_public_change (
    work_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    edition_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    submission_id CHAR(36) NOT NULL,
    digest CHAR(64) NOT NULL,
    listing_revision INT NOT NULL,
    grant_id BIGINT NOT NULL,
    review_id BIGINT NOT NULL,
    rollout INT NOT NULL,
    region VARCHAR(9) NOT NULL,
    reason VARCHAR(200) NOT NULL,
    request_id CHAR(36) NOT NULL,
    changed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (work_id,revision),
    UNIQUE KEY uk_studio_public_edition (edition_id),
    UNIQUE KEY uk_studio_public_request (owner_id,request_id),
    KEY ix_studio_public_region (region,work_id,revision),
    CONSTRAINT chk_studio_public_batch CHECK (rollout IN (0,1,10,25,50,100)),
    CONSTRAINT fk_studio_public_work FOREIGN KEY (work_id) REFERENCES studio_public_work(work_id),
    CONSTRAINT fk_studio_public_submission FOREIGN KEY (submission_id) REFERENCES studio_submission(submission_id),
    CONSTRAINT fk_studio_public_grant FOREIGN KEY (grant_id) REFERENCES studio_publisher_grant(id),
    CONSTRAINT fk_studio_public_review FOREIGN KEY (review_id) REFERENCES studio_public_review(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 个人免费分发与回退审计';
