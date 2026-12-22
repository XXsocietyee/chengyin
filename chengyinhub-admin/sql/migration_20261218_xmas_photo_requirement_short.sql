-- 2026-12-18 1.06z 安卓复查:migration_20261218_xmas_station_photo_ai.sql 写入的 photoCheck.requirement 有 67 字,
-- 超过 AdvancedGameConfigValidator 的 60 字上限,新开局的拍照站报「拍照要求不能超过 60 字」打不开。
-- 改成 47 字的同义短句(口径不变:必须拍到圣诞树、现场实拍;只有灯/橱窗、翻拍、截图、网图不算)。按旧文案精确匹配,预检 55 行。
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.photoCheck.requirement',
      '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算'),
    update_time = NOW()
WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement'))
      = '照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算';
