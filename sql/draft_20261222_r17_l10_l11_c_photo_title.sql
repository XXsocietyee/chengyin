-- 圣诞颂歌·上海 9920023 的拍照题标题:「终点 · 恒隆广场」→「终点 · 兴业太古汇」(站名 12-13 已改,只漏了这一处)。业主 2026-12-22 批准。
-- 未执行。现在的线上 jar 和客户端就能跑,不用等 r17;理由和证据见 sql/r17/README.md 第 5 节。
-- 前提:线上 9920023 的站名就是「终点 · 兴业太古汇」。站名若已被别的迁移改掉,本文件会停下,先问业主。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- 不要为了让它生效去放宽守卫。重复执行:已是改后内容则改 0 行、守卫照样通过。
-- 不点「发布」、不改版本号;这些路线都是线性路线、没有已发布的路线图,玩家开到这一站时直接读模板。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('C 站名不是「终点 · 兴业太古汇」(批准时的前提),先问业主'), ('C 模板与站点的对应关系变了'), ('C 拍照题标题既不是旧名也不是新名'), ('C 没有备份(先跑 0_backup)'), ('C 改后标题不对,或标题之外的内容被动过');

INSERT INTO r17_guard (fail)
SELECT 'C 站名不是「终点 · 兴业太古汇」(批准时的前提),先问业主' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic_node WHERE id = 9920023 AND name = '终点 · 兴业太古汇'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9920023 AND topic_id = 9920001) = 1 FROM cms_topic_node WHERE template_id = 9920043), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 拍照题标题既不是旧名也不是新名' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')) IN ('终点 · 恒隆广场', '终点 · 兴业太古汇')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')) = '终点 · 恒隆广场'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.photoCheck.title', '终点 · 兴业太古汇'),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')) = '终点 · 恒隆广场';

INSERT INTO r17_guard (fail)
SELECT 'C 改后标题不对,或标题之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = '终点 · 兴业太古汇' AND JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') = JSON_SET(b.advanced_config_json, '$.photoCheck.title', '')), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
