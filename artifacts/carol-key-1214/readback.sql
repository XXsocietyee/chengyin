-- ============================================================================
-- 圣诞颂歌 · 库房钥匙开门(feat/1214-carol-key)部署后只读核对。
--
-- 本功能没有数据改动,所以没有 precheck / apply / rollback:
--   · 开门选择与「库房里的圣诞」正文跟六件东西的目录一样放在后端 XmasCarolItems(随 /api/xmas-card/items、/item 下发),
--     不写 cms_topic / cms_topic_chapter / journey_story_json —— 结局章与结局在开局时冻结进本局快照、通关时归档进
--     themeRuntime.result,改主题数据既到不了已开局的人,也有 12-14 那次 HAS_TAG 被运行时校验拒掉的前车之鉴。
--   · 玩家的选择落既有 business_audit_event(domain_type=XMAS_ITEM、action=XMAS_ITEM_DOOR、request_id=xmasitem-door,
--     唯一键保证一局一条),不建表、不改表结构。
--
-- 用法:后端带上本分支部署、有人走完并开过门之后跑;全部只读。
-- ============================================================================

-- 1) 一局最多一条开门选择
-- runner: assert=scalar-true
SELECT COUNT(*) = 0 FROM (
  SELECT domain_id FROM business_audit_event
   WHERE domain_type = 'XMAS_ITEM' AND action = 'XMAS_ITEM_DOOR'
   GROUP BY domain_id HAVING COUNT(*) > 1
) dup;

-- 2) 选过开门的局都拾到过库房钥匙
-- runner: assert=scalar-true
SELECT COUNT(*) = 0 FROM business_audit_event d
 WHERE d.domain_type = 'XMAS_ITEM' AND d.action = 'XMAS_ITEM_DOOR'
   AND NOT EXISTS (SELECT 1 FROM business_audit_event k
                    WHERE k.domain_type = 'XMAS_ITEM' AND k.domain_id = d.domain_id
                      AND k.action = 'XMAS_ITEM_FOUND' AND k.request_id = 'xmasitem-found-key');

-- 3) 选择只有 open / pass 两种
-- runner: assert=scalar-true
SELECT COUNT(*) = 0 FROM business_audit_event
 WHERE domain_type = 'XMAS_ITEM' AND action = 'XMAS_ITEM_DOOR'
   AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(after_json, '$.door')), '') NOT IN ('open', 'pass');

-- 4) 读数(不断言):拾到钥匙的局数、开门 / 不进去各多少
SELECT action, COALESCE(JSON_UNQUOTE(JSON_EXTRACT(after_json, '$.door')), '') AS door, COUNT(*) AS n
  FROM business_audit_event
 WHERE domain_type = 'XMAS_ITEM'
   AND (action = 'XMAS_ITEM_DOOR' OR (action = 'XMAS_ITEM_FOUND' AND request_id = 'xmasitem-found-key'))
 GROUP BY action, door;
