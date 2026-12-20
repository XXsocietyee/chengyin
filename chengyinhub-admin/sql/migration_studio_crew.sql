-- TEST only. Membership, capacity, expiry and chat remain on play_team and its team_ conversation.
CREATE TABLE IF NOT EXISTS studio_crew (
    team_id BIGINT NOT NULL,
    leader_member_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    join_code CHAR(10) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (team_id),
    UNIQUE KEY uk_studio_crew_create (leader_member_id, request_id),
    UNIQUE KEY uk_studio_crew_join (join_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 免费私密试玩队，非活动或票务凭证';
