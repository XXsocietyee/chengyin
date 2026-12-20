-- TEST only. One immutable, already redacted summary per publisher, subject and UTC Monday.
-- No member/room event rows, raw totals, free text, submitted content or actor identifiers.
CREATE TABLE IF NOT EXISTS studio_metrics_snapshot (
    owner_id BIGINT NOT NULL,
    subject_key VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    week_start DATE NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY (owner_id, subject_key, week_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
