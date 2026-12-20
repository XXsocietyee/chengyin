-- TEST 已审版本每局实际进入的场景。合作双方共用一条记录，不记录答题内容或玩家身份。
CREATE TABLE IF NOT EXISTS studio_release_stage (
    room_id CHAR(36) NOT NULL,
    scene SMALLINT UNSIGNED NOT NULL,
    passed TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (room_id, scene),
    CONSTRAINT fk_studio_stage_run FOREIGN KEY (room_id) REFERENCES studio_release_run (room_id),
    CONSTRAINT chk_studio_stage_scene CHECK (scene BETWEEN 1 AND 128),
    CONSTRAINT chk_studio_stage_passed CHECK (passed IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 实际进入与通过的场次';
