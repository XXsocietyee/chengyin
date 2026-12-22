-- TEST 工作室：作者为单个送审版本发出的试玩邀请码与已加入的试玩者。不发放门票、积分、队伍或发布权。
-- 前置：migration_studio_submission.sql（见 ci/migration-dependencies.json）。可重复执行（仅 CREATE TABLE IF NOT EXISTS）。
-- 只在 studio-test 隔离库执行，不要向生产库迁移。
--
-- 撤销（按顺序，数据随表删除）：
--   DROP TABLE IF EXISTS studio_tester;
--   DROP TABLE IF EXISTS studio_tester_invite_request;
--   DROP TABLE IF EXISTS studio_tester_invite;
--
-- 个人数据：owner_id / member_id 为会员编号；昵称与头像不落本表，展示时实时读取 ums_member 且只取有效账号。

-- 每个版本至多一条邀请。live_code 在撤回时清空；过期后的旧码在被另一版本重新抽中时清空。
CREATE TABLE IF NOT EXISTS studio_tester_invite (
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    code CHAR(6) NOT NULL COMMENT '最近一次发出的码，仅用于作者回看',
    live_code CHAR(6) DEFAULT NULL COMMENT '可兑换的码；有效期内唯一',
    status VARCHAR(12) NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (submission_id),
    UNIQUE KEY uk_studio_tester_invite_live (live_code),
    KEY idx_studio_tester_invite_owner (owner_id),
    CONSTRAINT fk_studio_tester_invite_submission FOREIGN KEY (submission_id)
        REFERENCES studio_submission (submission_id),
    CONSTRAINT chk_studio_tester_invite_status CHECK (status IN ('ACTIVE', 'WITHDRAWN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 工作室版本试玩邀请码';

-- 作者写入的幂等号。延迟重试只能读回当前状态，不能把已续期的邀请再次撤回。
CREATE TABLE IF NOT EXISTS studio_tester_invite_request (
    owner_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    submission_id CHAR(36) NOT NULL,
    intent_hash CHAR(64) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (owner_id, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 试玩邀请写入幂等号';

-- 加入后不随撤回或过期移除。作者本人不能成为自己版本的试玩者。
CREATE TABLE IF NOT EXISTS studio_tester (
    submission_id CHAR(36) NOT NULL,
    member_id BIGINT NOT NULL,
    joined_at DATETIME(3) NOT NULL,
    PRIMARY KEY (submission_id, member_id),
    KEY idx_studio_tester_member (member_id, joined_at),
    CONSTRAINT fk_studio_tester_invite FOREIGN KEY (submission_id)
        REFERENCES studio_tester_invite (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 已加入版本试玩的会员';
