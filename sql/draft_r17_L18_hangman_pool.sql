-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。
--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。
-- r17-L18 · cloud-2 玩法评审 P2-3:七封信 2 号站「平安电报」逐字猜词(模板 9913642)字符池太薄。
-- 前提:本站的 hangman 玩法来自 sql/draft_20261207_stopgames_content.sql(草稿,由 L02 审过后应用)。
--       本文件只在该草稿已应用(hangman.enabled = true 且答案仍是「平安抵沪勿念」)时生效;没应用就什么都不改。
-- 改动(只改玩法配置):
--   hangman.pool:10 个字 → 14 个字(≥ 答案 6 字的 2 倍),补 4 个形近 / 义近干扰字:到(抵) 好(安) 京(沪) 莫(勿)。
-- round-2:按业主规则 D5,outcomeRules.fail.reply 这句话属于故事文字,本草稿不再改它(原句照旧)。
--   判错回复说穿答案结构的问题留给业主决定,发布期 lint GAMEPLAY_FAIL_REPLY_LEAKS_ANSWER 只提示、不改字。
-- 可重复执行:第二次跑时 pool 已是 14 个字,WHERE 不再命中。
-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认。发布期 lint GAMEPLAY_LETTER_POOL_THIN 会对未改的池子给 warn。

-- 预检(只读)
SELECT id,
       JSON_EXTRACT(advanced_config_json, '$.hangman.enabled') AS hangman_on,
       JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hangman.answer')) AS answer,
       JSON_LENGTH(advanced_config_json, '$.hangman.pool') AS pool_size,
       JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) AS fail_reply
FROM cms_member_template WHERE id = 9913642;

-- 备份(与 stopgames 草稿同一习惯)
CREATE TABLE IF NOT EXISTS bak_r17_l18_hangman_pool AS
SELECT id, advanced_config_json, update_time FROM cms_member_template WHERE id = 9913642;

UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json,
      '$.hangman.pool', JSON_ARRAY('需','沪','念','挂','平','家','达','勿','安','抵','到','好','京','莫')),
    update_time = NOW()
WHERE id = 9913642
  AND JSON_EXTRACT(advanced_config_json, '$.hangman.enabled') = true
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hangman.answer')) = '平安抵沪勿念'
  AND JSON_LENGTH(advanced_config_json, '$.hangman.pool') = 10;

-- 回滚:
--   UPDATE cms_member_template t JOIN bak_r17_l18_hangman_pool b ON b.id = t.id
--   SET t.advanced_config_json = b.advanced_config_json, t.update_time = NOW();
