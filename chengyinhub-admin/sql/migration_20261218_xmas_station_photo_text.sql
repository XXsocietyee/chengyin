-- 2026-12-18 圣诞颂歌拍照站文案随 AI 认树口径更新(配套 migration_20261218_xmas_station_photo_ai.sql)。
-- 旧文案写「拍不了也可以跳过」「圣诞的氛围：灯、装饰、橱窗都算」,与 AI 必须认出圣诞树、审核站不能跳过矛盾。
-- 范围:16 城圣诞颂歌主题下配了 photoCheck 的站点模板(预检 55 个,两段文案均逐字相同)。只改这两列,按旧文案精确匹配。
UPDATE cms_member_template t
JOIN cms_topic_node n ON n.template_id = t.id
SET t.rule_instructions = '这里没有指定的树，自己找一棵：商场、橱窗、咖啡店、门口的小树都算，假树也算。对准它现场拍一张，认出是圣诞树就得徽章；没认出来就靠近再拍一张。',
    t.update_time = NOW()
WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND t.rule_instructions = '这里没有指定的树，自己找一棵：商场、橱窗、咖啡店、门口的小树都算，假树也算。拍下来就得徽章。拍不了也可以跳过。';
UPDATE cms_member_template t
JOIN cms_topic_node n ON n.template_id = t.id
SET t.photo_require_desc = '照片里要拍到一棵圣诞树（真树、装饰树都算），现场实拍',
    t.update_time = NOW()
WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND t.photo_require_desc = '画面里有圣诞树，或者圣诞的氛围：灯、装饰、橱窗都算';
