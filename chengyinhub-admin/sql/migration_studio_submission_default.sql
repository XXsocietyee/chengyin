-- TEST。依赖 migration_studio_submission.sql。同一作者、同一保管箱世代与项目共用一个邀请标识。
CREATE TABLE IF NOT EXISTS studio_release_invite (
    invite_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    vault_id CHAR(36) NOT NULL,
    project_id CHAR(36) NOT NULL,
    revision INT NOT NULL DEFAULT 0,
    PRIMARY KEY (invite_id),
    UNIQUE KEY uk_studio_invite_project (owner_id, vault_id, project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 项目默认邀请入口';

-- 指向旧稿也产生新修订。不保存剧本或玩家数据，不改在玩房间的版本。
CREATE TABLE IF NOT EXISTS studio_release_switch (
    invite_id CHAR(36) NOT NULL,
    revision INT NOT NULL,
    submission_id CHAR(36) NOT NULL,
    version INT NOT NULL,
    operator_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    reason VARCHAR(200) NOT NULL,
    changed_at DATETIME(3) NOT NULL,
    PRIMARY KEY (invite_id, revision),
    UNIQUE KEY uk_studio_switch_request (operator_id, request_id),
    CONSTRAINT fk_studio_switch_invite FOREIGN KEY (invite_id) REFERENCES studio_release_invite (invite_id),
    CONSTRAINT fk_studio_switch_submission FOREIGN KEY (submission_id) REFERENCES studio_submission (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 默认邀请切换与回退历史';
