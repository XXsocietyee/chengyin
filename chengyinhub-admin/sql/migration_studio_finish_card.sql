-- TEST. A private proof of participation, never an achievement or payment record.
-- Tombstones prevent stale retries re-creating a removed card. Store no raw room, answers or link.
CREATE TABLE IF NOT EXISTS studio_finish_card (
    id BIGINT NOT NULL AUTO_INCREMENT,
    member_id BIGINT NOT NULL,
    run_key CHAR(64) NOT NULL,
    card_id CHAR(36) NOT NULL,
    stages SMALLINT NOT NULL,
    partners SMALLINT NOT NULL,
    decisions SMALLINT NOT NULL,
    saved_at BIGINT NOT NULL,
    share_version CHAR(36) NOT NULL,
    share_hash CHAR(64),
    share_expires_at BIGINT,
    removed TINYINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_finish_owner_run (member_id, run_key),
    UNIQUE KEY uk_finish_card (card_id),
    UNIQUE KEY uk_finish_preview (share_hash),
    KEY ix_finish_history (member_id, removed, id),
    CONSTRAINT chk_finish_record CHECK (
        member_id > 0 AND partners >= 0 AND decisions >= 0 AND partners + decisions <= stages
        AND ((removed = 0 AND stages BETWEEN 1 AND 128 AND saved_at > 0)
            OR (removed = 1 AND stages = 0 AND saved_at = 0 AND share_hash IS NULL))),
    CONSTRAINT chk_finish_preview CHECK (
        (share_hash IS NULL AND share_expires_at IS NULL) OR
        (share_hash IS NOT NULL AND share_expires_at IS NOT NULL AND share_expires_at > saved_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
