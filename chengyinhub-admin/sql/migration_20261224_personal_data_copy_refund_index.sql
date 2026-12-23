-- 2026-12-24 隐私：「下载我的数据副本」新增退款申请一段（refunds）的读路径索引。只新增 1 条二级索引：不改列、不回填、不动数据。
--
-- 副本对这一段做的是（PersonalDataCopyMapper.xml）：
--   count(*) ... where member_id = ?                              计数
--   select ... where member_id = ? and id > ? order by id limit 500  按 id 游标分页
-- refund_application 现有索引没有一条以 member_id 开头（只有 source、merchant、owner、payout 几条），
-- 不加索引就是整表扫描。索引列序 (member_id, id)：等值 + id 范围 + 按 id 有序，免排序、读到 500 行即停。
-- 同批加入副本的其他表都已有以会员列开头的索引，不需要新索引（见 docs/api/personal-data-copy.md「Read indexes」）。
--
-- 幂等：同名索引已存在，或已有一条索引恰好是 (member_id) 或 (member_id, id)，就跳过；末尾回读断言在。
-- 在线 DDL：ALGORITHM=INPLACE, LOCK=NONE；不支持时 MySQL 直接报错，不会退化成锁表。
-- 不执行生产 DDL，须走 chengyin-db-migrate 只读预检 + 用户确认。可以先于 jar 部署执行（只加索引，旧代码不受影响）。
--
-- 回滚（只删本文件建的索引；被跳过的同形旧索引不要删）：
--   ALTER TABLE refund_application DROP INDEX idx_refund_application_member_id, ALGORITHM=INPLACE, LOCK=NONE;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND UPPER(engine)='INNODB'
    AND table_name='refund_application')=1,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_refund_index_preflight','$')) AS UNSIGNED) AS assertion_ok;

SET @data_copy_refund_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='refund_application'
           GROUP BY index_name) s
         WHERE s.index_name='idx_refund_application_member_id' OR s.cols IN ('member_id','member_id,id')),
  'SELECT 1',
  'ALTER TABLE refund_application ADD INDEX idx_refund_application_member_id (member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_refund_index_stmt FROM @data_copy_refund_index_sql;
EXECUTE data_copy_refund_index_stmt;
DEALLOCATE PREPARE data_copy_refund_index_stmt;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
       FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='refund_application'
       GROUP BY index_name) s
     WHERE s.cols IN ('member_id','member_id,id'))>=1,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_refund_index_readback','$')) AS UNSIGNED) AS assertion_ok;
