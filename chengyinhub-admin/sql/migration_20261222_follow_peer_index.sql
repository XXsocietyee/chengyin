-- 粉丝列表(r17)：ums_member_follow 加「被关注者 + 关注者」索引 idx_follow_peer。
-- 背景：UmsMemberFollowMapper.selectOwnFollowRows 查粉丝时按 follow_member_id 找行，而本表只有 uk_member_follow_pair
--   (member_id, follow_member_id)，每次都把整条索引走一遍，没有粉丝的人也一样(EXPLAIN 显示 range，不显示全表扫描)。
--   测试库 22.5 万行关注实测：0 粉丝 29.7 万次读、208 ms；加索引后 3 次读、0.4 ms。
-- 幂等：已有任何以 (follow_member_id, member_id) 开头的可见索引就跳过，不看名字；用 prepared-statement 守卫(兼容 run_migration.py 按 ; 切分)。
--   同名但列不同的索引会让 ALTER 直接报错，不改任何东西，需人工核对。
-- 在线 DDL：ALGORITHM=INPLACE, LOCK=NONE，不阻塞读写；仍要避开长事务，低峰执行。
-- 执行顺序：纯性能优化，不影响正确性，新旧 jar 都能跑；建议在新 jar 之前。生产执行须走 chengyin-db-migrate 只读预检 + 业主确认。
-- 回滚：ALTER TABLE ums_member_follow DROP INDEX idx_follow_peer, ALGORITHM=INPLACE, LOCK=NONE;
--   以后要重新执行，先删台账：DELETE FROM cy_migration_history WHERE migration_id = '20261222_follow_peer_index';
SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS a
                 JOIN information_schema.STATISTICS b
                   ON b.table_schema = a.table_schema AND b.table_name = a.table_name AND b.index_name = a.index_name
                 WHERE a.table_schema = DATABASE() AND a.table_name = 'ums_member_follow' AND a.is_visible = 'YES'
                   AND a.seq_in_index = 1 AND a.column_name = 'follow_member_id'
                   AND b.seq_in_index = 2 AND b.column_name = 'member_id');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE ums_member_follow ADD INDEX idx_follow_peer (follow_member_id, member_id), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''已有以 (follow_member_id, member_id) 开头的索引,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) >= 1 AS assertion_ok FROM information_schema.STATISTICS a
 JOIN information_schema.STATISTICS b
   ON b.table_schema = a.table_schema AND b.table_name = a.table_name AND b.index_name = a.index_name
 WHERE a.table_schema = DATABASE() AND a.table_name = 'ums_member_follow' AND a.is_visible = 'YES'
   AND a.seq_in_index = 1 AND a.column_name = 'follow_member_id'
   AND b.seq_in_index = 2 AND b.column_name = 'member_id';
