-- 回滚 B(15 条沿途台词),从备份表原样恢复。只在线上仍是 B 的改后内容时才动。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('B回滚 9913001 备份不对'), ('B回滚 9913001 线上已不是本次改后的内容'), ('B回滚 9913001 没有回到改前'), ('B回滚 9913101 备份不对'), ('B回滚 9913101 线上已不是本次改后的内容'), ('B回滚 9913101 没有回到改前'), ('B回滚 9920001 备份不对'), ('B回滚 9920001 线上已不是本次改后的内容'), ('B回滚 9920001 没有回到改前');

-- 9913001 《夜巡》

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913001 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9913001 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '007fa11a5145629bbc074560c2f62840'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913001 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913001 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) IN ('007fa11a5145629bbc074560c2f62840', 'b55cdea957cb23c5be94a7c733f6f7de') AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

UPDATE cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id
SET m.journey_story_json = b.journey_story_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9913001 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) = 'b55cdea957cb23c5be94a7c733f6f7de';

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913001 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913001 AND m.journey_story_json = b.journey_story_json), 0) = 0;

-- 9913101 《密信》

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913101 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9913101 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '97c8442addafaa21da7ac35a36eb86b2'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913101 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913101 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) IN ('97c8442addafaa21da7ac35a36eb86b2', '6238c8286434cbdae6e9f72ed968ddba') AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

UPDATE cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id
SET m.journey_story_json = b.journey_story_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9913101 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) = '6238c8286434cbdae6e9f72ed968ddba';

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9913101 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913101 AND m.journey_story_json = b.journey_story_json), 0) = 0;

-- 9920001 《圣诞颂歌 · 上海》

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9920001 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'd751713988987e9331980363e24189ce'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9920001 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(m.journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) IN ('d751713988987e9331980363e24189ce', 'dbaef8a0ba3ba448b4aa95ad65f5e9d0') AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

UPDATE cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id
SET m.journey_story_json = b.journey_story_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(m.journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'dbaef8a0ba3ba448b4aa95ad65f5e9d0';

INSERT INTO r17_guard (fail)
SELECT 'B回滚 9920001 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9920001 AND m.journey_story_json = b.journey_story_json), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
