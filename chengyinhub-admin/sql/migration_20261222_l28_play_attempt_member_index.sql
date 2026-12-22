-- L28 压测(r17)：play_attempt_log 加「玩家 + 主题 + 类型」索引。
-- 背景：提示阶梯 / 谜题提示读本人提示档位(PlayAttemptLogMapper.selectPuzzleHintLevels / selectMaxPuzzleHintLevel)、
--   偏好结果(selectPreferenceResults)都按 member_id + topic_id + attempt_type(+ activity_id / node_id)等值查询，
--   base_schema_20260818 里本表只有 idx_tn(topic_id, node_id) → 每次按主题把全主题所有玩家的尝试行扫一遍再过滤 member。
--   本地 200 人压测：selectPuzzleHintLevels 4101 次、共扫 84 万行(每次约 205 行，表仅 5 千行)；
--   线上热门主题的尝试行随整季累积，单次扫描量随之线性增长，且发生在游玩中的提示 / 节点读取路径上。
-- 列序：三条查询共享的等值前缀 member_id, topic_id, attempt_type，其后 activity_id, node_id(GROUP BY node_id 走索引序)。
-- 幂等：索引存在则跳过；用 prepared-statement 守卫(兼容 run_migration.py 按 ; 切分)。
-- 在线 DDL：InnoDB 二级索引 ALGORITHM=INPLACE, LOCK=NONE，不阻塞读写。
-- 执行顺序：纯性能优化、不影响正确性，jar 部署前后均可。不执行生产 DDL；须走 chengyin-db-migrate 只读预检并由 root 决定落库时点。
SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
                 WHERE table_schema = DATABASE() AND table_name = 'play_attempt_log'
                   AND index_name = 'idx_play_attempt_member_topic_type');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE play_attempt_log ADD INDEX idx_play_attempt_member_topic_type (member_id, topic_id, attempt_type, activity_id, node_id), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''idx_play_attempt_member_topic_type 已存在,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) = 5 AS assertion_ok FROM information_schema.STATISTICS
 WHERE table_schema = DATABASE() AND table_name = 'play_attempt_log' AND index_name = 'idx_play_attempt_member_topic_type';
