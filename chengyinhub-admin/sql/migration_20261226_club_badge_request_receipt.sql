-- 俱乐部徽章「原操作结果」凭证:App 创建/颁发徽章时带请求编号与来源摘要,答复丢了可凭编号回读原结果。
-- 只存编号、摘要、状态和时间;不存徽章名、说明、令牌。没有历史回填,可重复执行。
-- 唯一键含发起会员:只有发起人本人能读到或关闭自己的编号。
-- state: CREATED / GRANTED / ALREADY_GRANTED = 已落地;NOT_APPLIED = 回读时尚无结果,已关闭,此编号不会再执行;
--        PENDING 只存在于写事务内部,提交前改成终态,不会被别的连接读到。
CREATE TABLE IF NOT EXISTS club_badge_request_receipt (
    id BIGINT NOT NULL AUTO_INCREMENT,
    actor_member_id BIGINT NOT NULL,
    request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    club_id BIGINT NOT NULL,
    operation VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    source_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    badge_id BIGINT NULL,
    badge_code VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
    receiver_member_id BIGINT NULL,
    applied_at DATETIME(3) NULL,
    create_time DATETIME(3) NOT NULL,
    update_time DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_club_badge_request (actor_member_id, request_id),
    KEY idx_club_badge_request_receiver (receiver_member_id),
    CONSTRAINT chk_club_badge_request_operation CHECK (operation IN ('CREATE', 'GRANT')),
    CONSTRAINT chk_club_badge_request_state CHECK (state IN ('PENDING', 'CREATED', 'GRANTED', 'ALREADY_GRANTED', 'NOT_APPLIED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
