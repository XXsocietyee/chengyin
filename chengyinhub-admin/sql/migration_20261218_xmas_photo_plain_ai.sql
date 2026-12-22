-- 2026-12-18 1.06z 安卓复查:migration_20261218_xmas_station_photo_ai.sql 把 55 个圣诞颂歌拍照站设成 mode=CARD(拍物成卡),
-- 那是「判过后铸藏品卡」的另一套玩法与组件(playkit-objectcard):安卓上相机打不开、⋯ 里能从相册选。
-- 业主要的是「AI 必须认出圣诞树」= 普通拍照审核(photoCheck 不带 mode:照片 + requirement 交视觉模型判定,只能现场拍)。
-- 只去掉 mode 一个键;requirement / fallback=retake / maxTries=5 / minConfidence=60 / allowSkip 都不动。
-- 范围按 47 字新要求精确匹配(预检 55 行,另外 41 个别的主题的 CARD 模板不动)。只影响新开局。
UPDATE cms_member_template
SET advanced_config_json = JSON_REMOVE(advanced_config_json, '$.photoCheck.mode'),
    update_time = NOW()
WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.mode')) = 'CARD'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement'))
      = '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算';
