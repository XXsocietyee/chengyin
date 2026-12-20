-- TEST only. Personal plans for immutable approved scenes. No CMS publication or vault dependency.
-- Apply after migration_studio_submission.sql and migration_studio_retest.sql (shared private receipts).
CREATE TABLE IF NOT EXISTS studio_release_retest (
    owner_id BIGINT NOT NULL,
    submission_id CHAR(36) NOT NULL,
    digest CHAR(64) NOT NULL,
    scene INT NOT NULL,
    revision INT NOT NULL,
    observation VARCHAR(300) NOT NULL,
    planned_change VARCHAR(300) NOT NULL,
    target_version VARCHAR(64) NOT NULL,
    criterion VARCHAR(300) NOT NULL,
    resolved TINYINT NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    PRIMARY KEY (owner_id, submission_id, digest, scene),
    CONSTRAINT chk_studio_release_retest_scene CHECK (scene BETWEEN 1 AND 128),
    CONSTRAINT chk_studio_release_retest_revision CHECK (revision > 0),
    CONSTRAINT chk_studio_release_retest_resolved CHECK (resolved IN (0, 1)),
    CONSTRAINT fk_studio_release_retest_submission FOREIGN KEY (submission_id)
        REFERENCES studio_submission(submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 本人已审版分场复测计划';
