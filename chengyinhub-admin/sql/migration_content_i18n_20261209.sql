-- ============================================================================
-- content-en(cloud-1209):官方内容英文 —— 每张可译内容表加一列可空 JSON `i18n`
--
-- 列格式:{"en": {"<列名>": "<译文>" | <JSON 列的只含文字覆盖层>}, "zhHash": {"<列名>": "<中文 sha1 前 8 位>"}}
--   · 读取:仅当请求明确要求语言(Accept-Language: en 或 lang=en,小程序 Referer 忽略 Accept-Language)时,
--     后端把译文覆盖到响应上并下发 contentLang(en / zh)。不要求语言 ⇒ 接口逐字不变(小程序现状)。
--   · zhHash 对不上(中文后来改过)⇒ 该字段回退中文;判题键(答案 / 字池 / correct / id …)永不覆盖。
--   · growth_badge 已有 name_en(p4),继续有效:i18n 里没写 badge_name 时用 name_en。
--
-- 部署顺序:先跑本文件,再跑 sql/draft_20261209_content_en_*.sql(译文),jar 先发也安全:
--   列不存在时只有「要英文」的请求降级为中文(日志 warn 一次),其它查询不读这一列。
-- 全部 ADD COLUMN ... NULL 加在表尾,MySQL 8.0.29+ 走 INSTANT,不重建表、不锁写。
-- ★ 存量:不迁、不写,全部为 NULL。回滚:bak_content_i18n_20261209_rollback.sql(手工执行,不进迁移批)
-- ============================================================================

-- 第 1 步:先查后加(MySQL 8 不支持 ADD COLUMN IF NOT EXISTS)。返回的表名就是已经有 i18n 列的,跳过对应 ALTER。
SELECT table_name, column_name, data_type
  FROM information_schema.columns
 WHERE table_schema = DATABASE()
   AND column_name = 'i18n'
   AND table_name IN ('cms_topic', 'cms_topic_chapter', 'cms_topic_node', 'cms_member_template',
                      'growth_badge', 'cms_preset_route', 'cms_preset_route_node', 'cms_preset_theme_style');

ALTER TABLE cms_topic              ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_topic_chapter      ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_topic_node         ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_member_template    ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文},"zhHash":{列名:中文指纹}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE growth_badge           ADD COLUMN i18n JSON NULL COMMENT '内容多语言(name_en 仍有效):{"en":{列名:译文}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_preset_route       ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_preset_route_node  ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文}};空=仅中文', ALGORITHM=INSTANT;
ALTER TABLE cms_preset_theme_style ADD COLUMN i18n JSON NULL COMMENT '内容多语言:{"en":{列名:译文}};空=仅中文', ALGORITHM=INSTANT;

-- 第 2 步:回读断言
-- SELECT COUNT(*) AS should_be_8 FROM information_schema.columns
--  WHERE table_schema = DATABASE() AND column_name = 'i18n'
--    AND table_name IN ('cms_topic','cms_topic_chapter','cms_topic_node','cms_member_template',
--                       'growth_badge','cms_preset_route','cms_preset_route_node','cms_preset_theme_style');
