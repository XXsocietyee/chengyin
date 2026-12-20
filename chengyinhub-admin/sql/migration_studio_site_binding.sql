-- TEST only. Apply after migration_studio_submission.sql. No CMS publication or user location.
CREATE TABLE IF NOT EXISTS studio_site_binding (
    id BIGINT NOT NULL AUTO_INCREMENT,
    binding_id CHAR(36) NOT NULL,
    submission_id CHAR(36) NOT NULL,
    scene_id CHAR(36) NOT NULL,
    digest CHAR(64) NOT NULL,
    revision INT NOT NULL,
    mode VARCHAR(16) NOT NULL,
    place_id BIGINT DEFAULT NULL,
    place_stamp CHAR(64) DEFAULT NULL COMMENT 'Snapshot of the public catalog entry, never a player location',
    observation VARCHAR(300) DEFAULT NULL,
    accessible_alternative VARCHAR(300) DEFAULT NULL,
    opens_at CHAR(5) DEFAULT NULL COMMENT 'Daily HH:mm Asia/Shanghai',
    closes_at CHAR(5) DEFAULT NULL COMMENT 'Exclusive, earlier time means next day',
    closed_dates VARCHAR(4096) DEFAULT NULL COMMENT 'ISO calendar days closed in Asia/Shanghai, sorted CSV',
    reviewer_id BIGINT DEFAULT NULL COMMENT 'Backend staff only',
    checked_at BIGINT DEFAULT NULL COMMENT 'Unix epoch ms',
    valid_until BIGINT DEFAULT NULL COMMENT 'Unix epoch ms, exclusive',
    basis VARCHAR(500) DEFAULT NULL COMMENT 'Staff-only verification source',
    feedback VARCHAR(500) DEFAULT NULL,
    request_id CHAR(36) NOT NULL,
    request_hash CHAR(64) NOT NULL COMMENT 'Last command incl. actor, role, expected revision and input',
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_site_binding (binding_id),
    UNIQUE KEY uk_studio_site_scene (submission_id, scene_id),
    KEY idx_studio_site_queue (mode, id),
    CONSTRAINT fk_studio_site_submission FOREIGN KEY (submission_id) REFERENCES studio_submission (submission_id),
    CONSTRAINT chk_studio_site_mode CHECK (mode IN ('archiveOnly', 'candidate', 'reviewed', 'suspended')),
    CONSTRAINT chk_studio_site_revision CHECK (revision > 0),
    CONSTRAINT chk_studio_site_review CHECK (mode != 'reviewed' OR
        (reviewer_id IS NOT NULL AND checked_at IS NOT NULL AND valid_until IS NOT NULL
         AND valid_until > checked_at AND basis IS NOT NULL AND place_id IS NOT NULL AND place_stamp IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 工作室冻结场景实地核验';
