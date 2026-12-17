-- 2026-12-18 业主:《圣诞颂歌》各站「拍照审核」要 AI 真认出圣诞树(之前 mode=RECORD:任何照片都算过)。
-- 范围:16 城圣诞颂歌主题下 photoCheck.mode='RECORD' 的站点玩法模板(预检 55 个,均不被其它主题共用)。
-- 改为:mode=CARD(AI 判定,过了照旧发纪念卡)、fallback=retake(拍错不放行,提示重拍)、maxTries=5(AI 通道不可用时第 5 次放行,不卡人)、
--       去掉 outcomeRules(拍错不再「没过也往下讲」)与只记录站专用的 recordSkip(保留 allowSkip:AI 误判时可跳过,跳过不算完成),要求与提示改成「拍到一棵圣诞树、现场实拍」。
-- 只影响新开的局:已开局的会话用开局时的配置快照。执行前走 chengyin-db-migrate 只读预检。
UPDATE cms_member_template t
JOIN cms_topic_node n ON n.template_id = t.id
SET t.advanced_config_json = JSON_REMOVE(
      JSON_SET(t.advanced_config_json,
        '$.photoCheck.mode', 'CARD',
        '$.photoCheck.fallback', 'retake',
        '$.photoCheck.maxTries', 5,
        '$.photoCheck.minConfidence', 60,
        '$.photoCheck.requirement', '照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算',
        '$.photoCheck.shotNote', '对准你找到的圣诞树拍一张'),
      '$.outcomeRules', '$.photoCheck.recordSkip'),
    t.update_time = NOW()
WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.photoCheck.mode')) = 'RECORD';
