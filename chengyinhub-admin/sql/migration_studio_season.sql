-- TEST only. Virtual, first accepted claim per public place and China-calendar week.
-- No GPS, answer, author text, points, entitlement, payment or award.
CREATE TABLE IF NOT EXISTS studio_season_seat (
    place_id BIGINT NOT NULL,
    season_start BIGINT NOT NULL COMMENT 'Monday 00:00 Asia/Shanghai, epoch milliseconds',
    first_claim CHAR(36) NOT NULL,
    first_at BIGINT NOT NULL,
    PRIMARY KEY (place_id, season_start),
    UNIQUE KEY uk_season_first (first_claim),
    CONSTRAINT chk_season_first CHECK (place_id > 0 AND first_at >= season_start AND first_at < season_start + 604800000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS studio_season_claim (
    id BIGINT NOT NULL AUTO_INCREMENT,
    claim_id CHAR(36) NOT NULL,
    member_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    room_id CHAR(36) NOT NULL,
    work_id CHAR(36) NOT NULL,
    work_revision INT NOT NULL,
    owner_id BIGINT NOT NULL,
    scene_id CHAR(36) NOT NULL,
    scene INT NOT NULL,
    binding_revision INT NOT NULL,
    place_id BIGINT NOT NULL,
    season_start BIGINT NOT NULL,
    claimed_at BIGINT NOT NULL,
    reason VARCHAR(16) NULL,
    appeal_request CHAR(36) NULL,
    appealed_at BIGINT NULL,
    appeal_status VARCHAR(16) NULL,
    reviewer_id BIGINT NULL,
    review_request CHAR(36) NULL,
    reviewed_at BIGINT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_season_claim (claim_id),
    UNIQUE KEY uk_season_request (member_id,request_id),
    UNIQUE KEY uk_season_member_place (member_id,place_id,season_start),
    UNIQUE KEY uk_season_appeal (member_id,appeal_request),
    UNIQUE KEY uk_season_review (reviewer_id,review_request),
    KEY idx_season_history (member_id,id),
    KEY idx_season_pending (appeal_status,id),
    CONSTRAINT fk_season_seat FOREIGN KEY (place_id,season_start) REFERENCES studio_season_seat(place_id,season_start),
    CONSTRAINT chk_season_claim_window CHECK (claimed_at >= season_start AND claimed_at < season_start + 604800000),
    CONSTRAINT chk_season_reason CHECK (reason IS NULL OR reason IN ('ORDER','ELIGIBILITY')),
    CONSTRAINT chk_season_status CHECK (appeal_status IS NULL OR appeal_status IN ('PENDING','UPHELD','DISMISSED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
