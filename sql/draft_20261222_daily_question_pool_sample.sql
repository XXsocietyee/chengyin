-- r17-L16 §4 每日城谜题库样例（sys_config 键 chengyin.daily.question.pool）。
-- 只是格式样例：三道题全部是「示例」占位文字，不含任何真实城市事实，内容组必须整份替换后再上线。
-- 字段：date(yyyy-MM-dd，服务器只下发 date = 今天 的题) / city(城市名或 * 表示所有城市) / prompt / options[{id,text}]
--       / answerId(必须是某个 option.id，作答前绝不下发) / teaseTopicId(答完后推荐的路线 id，可省略) / no(可省略，缺省按最早日期起算)。
-- 长度：sys_config.config_value 是 varchar(500)（sql/base_schema_20260818.sql），整份 JSON 必须 ≤ 500 个字符；
--       本样例 478 个字符。严格模式下超长会整条报 Data too long，非严格模式会被截成坏 JSON（解析失败 = 题库为空）。
-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认；已存在同名键时不覆盖。

-- 预检（只读）
SELECT config_id, config_key, CHAR_LENGTH(config_value) AS value_chars FROM sys_config WHERE config_key = 'chengyin.daily.question.pool';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '每日城谜题库', 'chengyin.daily.question.pool',
       '[{"date":"2026-12-22","city":"*","prompt":"【示例】今天的题面","options":[{"id":"a","text":"【示例】一"},{"id":"b","text":"【示例】二"},{"id":"c","text":"【示例】三"}],"answerId":"a"},{"date":"2026-12-23","city":"*","prompt":"【示例】明天的题面","options":[{"id":"a","text":"【示例】一"},{"id":"b","text":"【示例】二"},{"id":"c","text":"【示例】三"}],"answerId":"b"},{"date":"2026-12-24","city":"*","prompt":"【示例】后天的题面","options":[{"id":"a","text":"【示例】一"},{"id":"b","text":"【示例】二"},{"id":"c","text":"【示例】三"}],"answerId":"c"}]',
       'N', 'admin', NOW(), 'r17-L16 §4 每日城谜题库 JSON 数组；样例为占位，需内容组替换'
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'chengyin.daily.question.pool');
