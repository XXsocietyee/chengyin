-- TEST-only immutable foreign identities. No mutation of CMS schemas, grants or published status.
CREATE TABLE IF NOT EXISTS studio_cms_projection (
    submission_id CHAR(36) NOT NULL,
    owner_id BIGINT NOT NULL,
    digest CHAR(64) NOT NULL,
    topic_id BIGINT NOT NULL,
    activity_id BIGINT NOT NULL,
    chapter_id BIGINT NOT NULL,
    scene_count INT NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (submission_id),
    UNIQUE KEY uk_studio_cms_topic (topic_id),
    UNIQUE KEY uk_studio_cms_activity (activity_id),
    UNIQUE KEY uk_studio_cms_chapter (chapter_id),
    KEY idx_studio_cms_owner (owner_id, submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS studio_cms_projection_node (
    submission_id CHAR(36) NOT NULL,
    scene_no INT NOT NULL,
    scene_id CHAR(36) NOT NULL,
    node_id BIGINT NOT NULL,
    PRIMARY KEY (submission_id, scene_no),
    UNIQUE KEY uk_studio_cms_scene (submission_id, scene_id),
    UNIQUE KEY uk_studio_cms_node (node_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
