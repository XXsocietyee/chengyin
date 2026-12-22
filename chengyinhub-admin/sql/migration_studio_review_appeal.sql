-- TEST 工作室：作者对一个被退回版本的唯一一次申诉。撤回也占用这一次。新版本不继承旧版本申诉。
-- 由退回该版本以外的审核员裁定；接受只把版本放回待审，不核准、不发布。
-- 前置：migration_studio_submission.sql。可重复执行（仅 CREATE TABLE IF NOT EXISTS）。只在 studio-test 隔离库执行。
--
-- 撤销：
--   DROP TABLE IF EXISTS studio_review_appeal;
--   （已被接受的申诉曾把 studio_submission.status 从 REJECTED 改回 PENDING；删表不会恢复该状态。）
--
-- 个人数据：owner_id 为作者会员编号，appeal_text 为作者自由文本；returned_by / decider_id 为后台账号编号。
CREATE TABLE IF NOT EXISTS studio_review_appeal (
    id BIGINT NOT NULL AUTO_INCREMENT,
    appeal_id CHAR(36) NOT NULL,
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    appeal_text VARCHAR(1000) NOT NULL,
    status VARCHAR(12) NOT NULL,
    returned_by BIGINT NOT NULL COMMENT '退回该版本的审核员',
    returned_request_id CHAR(36) NOT NULL COMMENT '被申诉的退回结论幂等号',
    withdraw_request_id CHAR(36) DEFAULT NULL,
    decider_id BIGINT DEFAULT NULL,
    decide_request_id CHAR(36) DEFAULT NULL,
    reason VARCHAR(200) DEFAULT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    decided_at DATETIME(3) DEFAULT NULL,
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_review_appeal_id (appeal_id),
    UNIQUE KEY uk_studio_review_appeal_submission (submission_id),
    UNIQUE KEY uk_studio_review_appeal_request (owner_id, request_id),
    UNIQUE KEY uk_studio_review_appeal_decide (decider_id, decide_request_id),
    KEY idx_studio_review_appeal_queue (status, id),
    KEY idx_studio_review_appeal_returned (returned_by, returned_request_id),
    CONSTRAINT fk_studio_review_appeal_submission FOREIGN KEY (submission_id)
        REFERENCES studio_submission (submission_id),
    CONSTRAINT chk_studio_review_appeal_status CHECK (status IN ('PENDING', 'WITHDRAWN', 'ACCEPTED', 'DECLINED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 工作室退回版本申诉';
