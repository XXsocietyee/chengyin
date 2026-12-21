-- TEST only. A release check belongs to one immutable positive distribution change.
-- Older revisions have no check. Do not infer one later from the current engine.
CREATE TABLE IF NOT EXISTS studio_public_rehearsal (
    work_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    scenes INT NOT NULL,
    paths INT NOT NULL,
    visits INT NOT NULL,
    turns INT NOT NULL,
    cooperative INT NOT NULL,
    kit_boards INT NOT NULL,
    PRIMARY KEY (work_id,revision),
    CONSTRAINT fk_studio_rehearsal_change FOREIGN KEY (work_id,revision)
        REFERENCES studio_public_change(work_id,revision),
    CONSTRAINT chk_studio_rehearsal_counts CHECK (
        revision > 0 AND scenes BETWEEN 1 AND 128 AND paths IN (1,2,4,8,16)
        AND visits BETWEEN scenes AND paths * scenes
        AND turns = visits + cooperative AND cooperative >= 0
        AND kit_boards >= 0 AND kit_boards + cooperative <= visits
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 公开发行路线试走结果';
