-- TEST only. After migration_studio_site_binding.sql. No media bytes, signed URLs or player locations.
-- Every change keeps the evidence at its original binding revision for later review.
CREATE TABLE IF NOT EXISTS studio_site_survey (
    binding_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    owner_id BIGINT NOT NULL,
    place_id BIGINT NOT NULL,
    place_stamp CHAR(64) NOT NULL,
    declaration TEXT NOT NULL,
    mode VARCHAR(16) NOT NULL,
    reviewer_id BIGINT DEFAULT NULL,
    checked_at BIGINT DEFAULT NULL,
    valid_until BIGINT DEFAULT NULL,
    basis VARCHAR(500) DEFAULT NULL,
    recorded_at BIGINT NOT NULL,
    PRIMARY KEY (binding_id, revision),
    CONSTRAINT fk_studio_survey_binding FOREIGN KEY (binding_id) REFERENCES studio_site_binding (binding_id),
    CONSTRAINT chk_studio_survey_mode CHECK (mode IN ('candidate','reviewed','suspended')),
    CONSTRAINT chk_studio_survey_revision CHECK (revision > 0),
    CONSTRAINT chk_studio_survey_review CHECK (mode <> 'reviewed' OR
        (reviewer_id IS NOT NULL AND checked_at IS NOT NULL AND valid_until IS NOT NULL
         AND valid_until > checked_at AND basis IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- A successful restricted preview never authorizes another reviewer, revision or photo.
CREATE TABLE IF NOT EXISTS studio_site_photo_view (
    binding_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    reviewer_id BIGINT NOT NULL,
    receipt CHAR(64) NOT NULL,
    preview_id CHAR(36) NOT NULL,
    viewed_at BIGINT NOT NULL,
    PRIMARY KEY (binding_id, revision, reviewer_id),
    CONSTRAINT fk_studio_view_survey FOREIGN KEY (binding_id, revision)
        REFERENCES studio_site_survey (binding_id, revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
