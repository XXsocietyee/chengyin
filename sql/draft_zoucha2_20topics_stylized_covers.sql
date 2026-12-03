-- ============================================================================
-- 草案（未经人工核验与 chengyin-db-migrate 预检前严禁直接执行生产库）
-- 走查2：官方 20 套城市定向主题（9913001–9915101）题材匹配风格化封面同步 SQL
--
-- 前置步骤：
--   1. 将仓库 `assets/covers/official-20-topics/*.jpg`（20 张 1200x750 无文字高清插画）
--      上传至 OSS / 后端静态目录 `profile/upload/covers/official-20-topics/`。
--   2. 先执行下方【只读预检】核对生产库实际 `id`、`name`、`img_url`、`img_arr` 与影响行数。
--   3. 经用户明确授权后，在事务内执行 UPDATE 并立即回读验证。
-- ============================================================================

-- 【只读预检】查看 20 套官方城市定向主题当前封面状态
SELECT id, name, product_type, img_url, img_arr
FROM cms_topic
WHERE del_flag = 0
  AND id IN (
    9913001, 9913101, 9913201, 9913301, 9913401,
    9913501, 9913601, 9913701, 9913801, 9913901,
    9914001, 9914101, 9914201, 9914301, 9914401,
    9914501, 9914601, 9914701, 9914801, 9915101
  )
ORDER BY id;

-- ============================================================================
-- 【正式同步】（核对预检结果后再在事务中执行）
-- 说明：仅替换主封面 `img_url` 为风格化游戏海报，保留既有 `img_arr` 实景图作为轮播次图。
-- ============================================================================

START TRANSACTION;

-- 悬疑破案 / 报社谍战 / 志怪
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913001-night-patrol.jpg'         WHERE del_flag = 0 AND id = 9913001; -- 夜巡
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913101-secret-letter.jpg'        WHERE del_flag = 0 AND id = 9913101; -- 密信
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913701-mansion-tales.jpg'        WHERE del_flag = 0 AND id = 9913701; -- 洋楼怪谈
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913901-amnesia-night.jpg'        WHERE del_flag = 0 AND id = 9913901; -- 失忆之夜
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914101-scoop-rush.jpg'           WHERE del_flag = 0 AND id = 9914101; -- 抢稿

-- 硬核末日生存
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9915101-frozen-apocalypse.jpg'    WHERE del_flag = 0 AND id = 9915101; -- 末日寒冬

-- 电影悬疑 / 怀旧书信 / 复古胶片 / 温情手绘
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913201-vanished-her.jpg'         WHERE del_flag = 0 AND id = 9913201; -- 消失的她
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913301-belated-love-letter.jpg'  WHERE del_flag = 0 AND id = 9913301; -- 迟到情书
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913501-lead-type.jpg'            WHERE del_flag = 0 AND id = 9913501; -- 铅字
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913601-seven-letters.jpg'        WHERE del_flag = 0 AND id = 9913601; -- 七封信
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913801-sapphire.jpg'             WHERE del_flag = 0 AND id = 9913801; -- 蓝宝石
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914001-grandpa-painting.jpg'     WHERE del_flag = 0 AND id = 9914001; -- 爷爷的画
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914201-body-double.jpg'          WHERE del_flag = 0 AND id = 9914201; -- 替身

-- 都市奇幻 / 温情 / 轻喜剧 / 摇滚青春
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9913401-clickbait-tabloid.jpg'    WHERE del_flag = 0 AND id = 9913401; -- 震惊体
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914301-objects-on-strike.jpg'    WHERE del_flag = 0 AND id = 9914301; -- 旧物罢工
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914401-stranger-classmate.jpg'   WHERE del_flag = 0 AND id = 9914401; -- 陌生同学
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914501-impostor.jpg'             WHERE del_flag = 0 AND id = 9914501; -- 冒牌货
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914601-one-cat-three-owners.jpg' WHERE del_flag = 0 AND id = 9914601; -- 一猫三主
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914701-band-reunion.jpg'         WHERE del_flag = 0 AND id = 9914701; -- 乐队重聚
UPDATE cms_topic SET img_url = '/profile/upload/covers/official-20-topics/9914801-graduation-clearance.jpg' WHERE del_flag = 0 AND id = 9914801; -- 毕业清仓

-- 核验无误后提交，否则 ROLLBACK
-- COMMIT;
ROLLBACK;
