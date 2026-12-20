-- TEST only. A new tracked room has one row per actual entered scene.
-- Missing rows on legacy releases do not mean zero mistakes, no hints or a departure.
CREATE TABLE IF NOT EXISTS studio_journey_stage (
    room_id CHAR(36) NOT NULL,
    scene SMALLINT UNSIGNED NOT NULL,
    errors TINYINT UNSIGNED DEFAULT NULL COMMENT '仅服务端判题场，0 到 3，3 表示至少三次',
    elapsed_band TINYINT UNSIGNED DEFAULT NULL COMMENT '服务端进入至通过的自然经过，1 不足两分钟，2 至少两分钟',
    hint_level TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '房间自愿报告的最高本机提示层级',
    exit_intent TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '至少有一席主动报告离开页面，不代表整队流失',
    PRIMARY KEY (room_id, scene),
    CONSTRAINT fk_studio_journey_stage FOREIGN KEY (room_id, scene) REFERENCES studio_release_stage (room_id, scene),
    CONSTRAINT chk_studio_journey_errors CHECK (errors IS NULL OR errors BETWEEN 0 AND 3),
    CONSTRAINT chk_studio_journey_elapsed CHECK (elapsed_band IS NULL OR elapsed_band IN (1,2)),
    CONSTRAINT chk_studio_journey_hint CHECK (hint_level BETWEEN 0 AND 2),
    CONSTRAINT chk_studio_journey_exit CHECK (exit_intent IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
