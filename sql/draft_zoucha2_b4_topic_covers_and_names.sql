-- ============================================================================
-- 草案（未经人工核验与 chengyin-db-migrate 预检前严禁直接执行生产库）
-- 走查2 Batch 4：20 套城市定向 / 自由探索主题风格化封面 + 游戏感名称同步 SQL
--
-- 前置步骤：
--   1. 将仓库 `assets/covers/stylized-topics/*.jpg`（20 张 1200x750 高清风格化插画）
--      上传至 OSS / 后端静态目录 `profile/upload/covers/stylized-topics/`。
--   2. 先执行下方【只读预检】核对生产库实际 `id`、`name`、`img_url` 与影响行数。
--   3. 经用户明确授权后，在事务内执行 UPDATE 并立即回读验证。
-- ============================================================================

-- 【只读预检】查看 20 套主题在 cms_topic 中的当前 id / 名称 / 封面
SELECT id, name, product_type, is_template, img_url
FROM cms_topic
WHERE del_flag = 0
  AND name IN (
    '城市藏宝猎人', '异常事务局：不存在的坐标', '末日广播：最后一座中继站', '时间污染：被删除的今天',
    '高温末日逃生', '上海像一部旧电影', '预制人生', '不惑之年', '生活不掉线', '上海生活切片',
    '风味巡游', '咖啡散步', '茶里偷闲', '周末做点东西', '穿出新心情',
    '一起动起来', '今天认真约会', '朋友别只在群里', '夜猫子城市生活', '四十正当时'
  )
ORDER BY id;

-- ============================================================================
-- 【正式同步】（核对预检结果后再在事务中执行）
-- 注：前端 `pages/templatedetail/shelf/art.js` 已同时兼容旧名称与新名称映射，
--     无论先发小程序还是先执行本 SQL，货架封面与分类均无缝命中。
-- ============================================================================

START TRANSACTION;

-- 1. 悬疑 / 科幻 / 生存题材（报纸侦探风、机密蓝图风、末日广播海报风、时间错位插画风、高温方舟漫画风）
UPDATE cms_topic
SET name = '外滩秘宝猎人',
    img_url = '/profile/upload/covers/stylized-topics/treasure-hunter.jpg'
WHERE del_flag = 0 AND name = '城市藏宝猎人';

UPDATE cms_topic
SET img_url = '/profile/upload/covers/stylized-topics/anomaly-coordinate.jpg'
WHERE del_flag = 0 AND name = '异常事务局：不存在的坐标';

UPDATE cms_topic
SET img_url = '/profile/upload/covers/stylized-topics/apocalypse-broadcast.jpg'
WHERE del_flag = 0 AND name = '末日广播：最后一座中继站';

UPDATE cms_topic
SET img_url = '/profile/upload/covers/stylized-topics/time-pollution.jpg'
WHERE del_flag = 0 AND name = '时间污染：被删除的今天';

UPDATE cms_topic
SET img_url = '/profile/upload/covers/stylized-topics/heat-escape.jpg'
WHERE del_flag = 0 AND name = '高温末日逃生';

-- 2. 电影 / 人文 / 城市生活叙事（复古胶片风、纽约客概念插画、水粉手绘风、等距生存风、清线上海剖面插画）
UPDATE cms_topic
SET name = '苏州河胶片计划',
    img_url = '/profile/upload/covers/stylized-topics/old-movie.jpg'
WHERE del_flag = 0 AND name = '上海像一部旧电影';

UPDATE cms_topic
SET name = '反预制人生实验',
    img_url = '/profile/upload/covers/stylized-topics/prebuilt-life.jpg'
WHERE del_flag = 0 AND name = '预制人生';

UPDATE cms_topic
SET name = '四十岁出逃指南',
    img_url = '/profile/upload/covers/stylized-topics/midlife-day.jpg'
WHERE del_flag = 0 AND name = '不惑之年';

UPDATE cms_topic
SET name = '城市离线生存册',
    img_url = '/profile/upload/covers/stylized-topics/life-backup.jpg'
WHERE del_flag = 0 AND name = '生活不掉线';

UPDATE cms_topic
SET name = '魔都折叠切片',
    img_url = '/profile/upload/covers/stylized-topics/shanghai-slice.jpg'
WHERE del_flag = 0 AND name = '上海生活切片';

-- 3. 美食 / 咖啡 / 茶饮 / 手作 / 穿搭（吉卜力美食水粉、独立杂志手绘、现代水墨水粉、孔版印刷手作、时尚编辑插画）
UPDATE cms_topic
SET name = '街头寻味猎人',
    img_url = '/profile/upload/covers/stylized-topics/flavor-tour.jpg'
WHERE del_flag = 0 AND name = '风味巡游';

UPDATE cms_topic
SET name = '梧桐咖啡漫游局',
    img_url = '/profile/upload/covers/stylized-topics/fe-coffee.jpg'
WHERE del_flag = 0 AND name = '咖啡散步';

UPDATE cms_topic
SET name = '偷闲茶馆奇遇',
    img_url = '/profile/upload/covers/stylized-topics/fe-tea.jpg'
WHERE del_flag = 0 AND name = '茶里偷闲';

UPDATE cms_topic
SET name = '周末造物实验室',
    img_url = '/profile/upload/covers/stylized-topics/fe-craft.jpg'
WHERE del_flag = 0 AND name = '周末做点东西';

UPDATE cms_topic
SET name = '街头换装变身局',
    img_url = '/profile/upload/covers/stylized-topics/fe-style.jpg'
WHERE del_flag = 0 AND name = '穿出新心情';

-- 4. 运动 / 约会 / 好友 / 夜生活 / 圈层重启（动感海报风、电影蓝调水粉、桌游社交插画、Lo-fi 霓虹夜景、日落天台插画）
UPDATE cms_topic
SET name = '城市多巴胺开跑',
    img_url = '/profile/upload/covers/stylized-topics/fe-move.jpg'
WHERE del_flag = 0 AND name = '一起动起来';

UPDATE cms_topic
SET name = '心动双人漫游记',
    img_url = '/profile/upload/covers/stylized-topics/fe-date.jpg'
WHERE del_flag = 0 AND name = '今天认真约会';

UPDATE cms_topic
SET name = '逃离微信群面基局',
    img_url = '/profile/upload/covers/stylized-topics/fe-friends.jpg'
WHERE del_flag = 0 AND name = '朋友别只在群里';

UPDATE cms_topic
SET name = '午夜霓虹漫游者',
    img_url = '/profile/upload/covers/stylized-topics/fe-night.jpg'
WHERE del_flag = 0 AND name = '夜猫子城市生活';

UPDATE cms_topic
SET name = '重启人生游乐场',
    img_url = '/profile/upload/covers/stylized-topics/midlife-forty.jpg'
WHERE del_flag = 0 AND name = '四十正当时';

-- 核验无误后提交，否则 ROLLBACK
-- COMMIT;
ROLLBACK;
