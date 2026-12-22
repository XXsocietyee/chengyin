-- 回滚 C(9920043 拍照题标题),从备份表原样恢复。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('C回滚 备份不对'), ('C回滚 线上已不是本次改后的内容'), ('C回滚 没有回到改前');

INSERT INTO r17_guard (fail)
SELECT 'C回滚 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')) = '终点 · 恒隆广场'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C回滚 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) IN ('终点 · 恒隆广场', '终点 · 兴业太古汇') AND JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') = JSON_SET(b.advanced_config_json, '$.photoCheck.title', '')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = '终点 · 兴业太古汇';

INSERT INTO r17_guard (fail)
SELECT 'C回滚 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9920043 AND m.advanced_config_json = b.advanced_config_json), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
