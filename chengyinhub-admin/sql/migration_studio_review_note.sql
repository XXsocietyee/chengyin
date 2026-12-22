-- TEST 工作室：审核员退回版本时逐场附加的批注。每次结论（review_request_id）每场至多一条。
-- start_cp / length_cp 以 Unicode 码点计，quote 为服务端从送审原稿截取的被标记原文，原稿日后修改仍可读懂。
-- 前置：migration_studio_submission.sql。可重复执行（仅 CREATE TABLE IF NOT EXISTS）。只在 studio-test 隔离库执行。
--
-- 撤销：
--   DROP TABLE IF EXISTS studio_review_note;
--
-- 个人数据：owner_id 为作者会员编号，reviewer_id 为后台账号编号；quote 是作者原稿片段。
CREATE TABLE IF NOT EXISTS studio_review_note (
    id BIGINT NOT NULL AUTO_INCREMENT,
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    reviewer_id BIGINT NOT NULL,
    review_request_id CHAR(36) NOT NULL,
    scene_id CHAR(36) NOT NULL,
    field VARCHAR(8) NOT NULL,
    start_cp INT NOT NULL,
    length_cp INT NOT NULL,
    quote VARCHAR(200) NOT NULL,
    note VARCHAR(300) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY uk_studio_review_note_scene (submission_id, review_request_id, scene_id),
    KEY idx_studio_review_note_owner (owner_id),
    CONSTRAINT fk_studio_review_note_submission FOREIGN KEY (submission_id)
        REFERENCES studio_submission (submission_id),
    CONSTRAINT chk_studio_review_note_field CHECK (field IN ('prompt', 'items', 'payoff', 'hint', 'clueA', 'clueB')),
    CONSTRAINT chk_studio_review_note_range CHECK (start_cp >= 0 AND length_cp BETWEEN 1 AND 200)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='TEST 工作室退回版本的逐场批注';
