-- TEST only, after migration_studio_public_directory.sql.
-- Each permission applies to one public edition. Withdrawals are prospective only.
-- No script, answers, author names, player data, geographic binding or asset rights.
CREATE TABLE IF NOT EXISTS studio_adaptation_event (
    id BIGINT NOT NULL AUTO_INCREMENT,
    actor_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    operation VARCHAR(12) NOT NULL,
    work_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    submission_id CHAR(36) NOT NULL,
    digest CHAR(64) NOT NULL,
    review_id BIGINT NOT NULL,
    grant_id BIGINT NOT NULL,
    version INT NOT NULL,
    license_revision INT NOT NULL,
    terms VARCHAR(32) NOT NULL,
    project_id CHAR(36) DEFAULT NULL COMMENT 'New independent project assigned by server at adoption',
    style VARCHAR(16) DEFAULT NULL,
    layout_keys TEXT DEFAULT NULL COMMENT 'Validated path and interaction keys only',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    edit_revision INT GENERATED ALWAYS AS (IF(operation='ADOPT',NULL,license_revision)) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uk_adapt_request (actor_id,request_id),
    UNIQUE KEY uk_adapt_permission (work_id,revision,edit_revision),
    UNIQUE KEY uk_adapt_project (project_id),
    CONSTRAINT fk_adapt_public_change FOREIGN KEY (work_id,revision) REFERENCES studio_public_change(work_id,revision),
    CONSTRAINT chk_adapt_revision CHECK (license_revision > 0 AND revision > 0 AND version > 0),
    CONSTRAINT chk_adapt_kind CHECK (
        (operation IN ('ALLOW','WITHDRAW') AND project_id IS NULL AND style IS NULL AND layout_keys IS NULL)
        OR (operation='ADOPT' AND project_id IS NOT NULL AND style IS NOT NULL AND layout_keys IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 免费空结构采用与匿名来源审计';
