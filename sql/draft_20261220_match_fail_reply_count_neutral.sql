-- 连线(match)判错回复不再断言「还有一组」(kits P2,z25 真机 震惊体 st4:四组全错也说「还有一组标题和真相连岔了」)。
-- 判定在服务端、只回整体对错,客户端和作者回复都不知道错了几组 → 回复改成不带数目的说法。
-- 只改 outcomeRules.fail.reply 开头那半句;其余原样。每条都以「当前值仍以旧说法开头」为前提:可重复执行,线上已改过则不动。
-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认。

-- 预检(只读):四条模板当前的判错回复
SELECT id, title,
       JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) AS zh_fail,
       JSON_UNQUOTE(JSON_EXTRACT(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply')) AS en_fail
FROM cms_member_template WHERE id IN (9913444, 9914442, 9913125, 9913843);

-- 中文
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')), '还有一组标题和真相连岔了', '有标题和真相连岔了')),
    update_time = NOW()
WHERE id = 9913444 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) LIKE '还有一组标题和真相连岔了%';

UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')), '还有一组连串了。', '有连串的。')),
    update_time = NOW()
WHERE id = 9914442 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) LIKE '还有一组连串了。%';

UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')), '还有一组旧称和新名连岔了。', '有旧称和新名连岔了。')),
    update_time = NOW()
WHERE id = 9913125 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) LIKE '还有一组旧称和新名连岔了。%';

UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')), '还有一组年份和岁数没对上。', '有年份和岁数没对上。')),
    update_time = NOW()
WHERE id = 9913843 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) LIKE '还有一组年份和岁数没对上。%';

-- 英文(i18n.en,同样只在仍是旧说法时改)
UPDATE cms_member_template
SET i18n = JSON_SET(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply')), 'One old name is still matched to the wrong new name.', 'At least one old name is matched to the wrong new name.')),
    update_time = NOW()
WHERE id = 9913125 AND JSON_UNQUOTE(JSON_EXTRACT(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply')) LIKE 'One old name is still matched to the wrong new name.%';

UPDATE cms_member_template
SET i18n = JSON_SET(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply',
      REPLACE(JSON_UNQUOTE(JSON_EXTRACT(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply')), 'One year and age still don''t match.', 'At least one year and age don''t match.')),
    update_time = NOW()
WHERE id = 9913843 AND JSON_UNQUOTE(JSON_EXTRACT(i18n, '$.en.advanced_config_json.outcomeRules.fail.reply')) LIKE 'One year and age still don''t match.%';

-- 回读:同预检 SELECT
