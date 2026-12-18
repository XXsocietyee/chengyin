-- 2026-12-18 业主:不再规定路线后,拍完一棵树的那句不能再说「下一站」—— 改成「下一棵树」。16 城非终点的拍照站,按旧文案精确匹配,重复执行不再改动。
UPDATE cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id
SET m.feedback_text = '收好啦。下一棵树在前面，故事也在前面。', m.update_time = NOW()
WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND m.feedback_text = '收好啦。下一站在前面，故事也在前面。';
UPDATE cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id
SET m.feedback_text = '好，去找下一棵树吧。路上冷，把围巾围好。', m.update_time = NOW()
WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND m.feedback_text = '好，往下一站走吧。路上冷，把围巾围好。';
