-- 只读。补足 20261223_activity_description_8000、20261223_member_pet 和
-- 20261222_review1221_route_data 的预检和回读。执行前四行 ready 均应为 1；
-- 执行后再读一次，四行 applied 均应为 1。任一不符先核对，不覆盖现值。
SELECT 'description' AS check_name,
       COUNT(*) = 1 AS ready,
       COUNT(CASE WHEN column_type = 'varchar(8000)' THEN 1 END) = 1 AS applied
  FROM information_schema.columns
 WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'description'
   AND column_type IN ('varchar(500)', 'varchar(8000)')
   AND character_set_name = 'utf8mb4' AND collation_name = 'utf8mb4_general_ci'
   AND is_nullable = 'YES' AND column_default IS NULL
UNION ALL
SELECT 'pet',
       COUNT(*) > 0 AND COUNT(CASE WHEN column_name = 'pet' THEN 1 END)
         = COUNT(CASE WHEN column_name = 'pet' AND column_type = 'varchar(16)'
                       AND is_nullable = 'YES' AND column_default IS NULL THEN 1 END),
       COUNT(CASE WHEN column_name = 'pet' AND column_type = 'varchar(16)'
                   AND is_nullable = 'YES' AND column_default IS NULL THEN 1 END) = 1
  FROM information_schema.columns
 WHERE table_schema = DATABASE() AND table_name = 'ums_member'
UNION ALL
SELECT 'sale_dates',
       COUNT(*) = 2 AND COUNT(CASE WHEN id = 9914501 AND selling_started_at IS NOT NULL THEN 1 END) = 1,
       COUNT(*) = 2 AND COUNT(selling_started_at) = 2 AND COUNT(sale_end_at) = 2
  FROM cms_topic
 WHERE id IN (9914201, 9914501)
UNION ALL
SELECT 'chapter_counts',
       COUNT(*) = 6,
       COUNT(CASE WHEN (topic_id = 9913801 AND location_count = 4)
                    OR (topic_id = 9914501 AND location_count = 2) THEN 1 END) = 6
  FROM cms_topic_chapter
 WHERE (topic_id = 9913801 AND id IN (9913812, 9913813) AND location_count IN (3, 4))
    OR (topic_id = 9914501 AND id IN (9914511, 9914512, 9914513, 9914514) AND location_count IN (1, 2));
