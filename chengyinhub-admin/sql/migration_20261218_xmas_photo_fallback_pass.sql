-- 2026-12-18 1.06z 安卓复查:55 个圣诞颂歌 AI 拍照站 fallback=retake 时 maxTries 不作硬闸,AI 一直认不出(夜里太暗、树太小)就永远重拍、卡在故事里;
-- 拍照审核站又没有「跳过」(服务端合同只给传感器站)。改成 fallback=pass:前 5 次必须 AI 认出圣诞树,5 次都没过才放行(state 记 flagged,看得出没拍到达标)。
-- 上海五棵树千元礼品走独立的 /tree-verify 判定,不受影响。只改 fallback 一个键,范围按 47 字要求精确匹配(预检 55 行)。只影响新开局。
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.photoCheck.fallback', 'pass'),
    update_time = NOW()
WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.fallback')) = 'retake'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement'))
      = '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算';
