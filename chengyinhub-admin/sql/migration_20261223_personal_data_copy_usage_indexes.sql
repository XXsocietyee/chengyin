-- 2026-12-23 隐私：「下载我的数据副本」新增的使用记录与客服工单两段的读路径索引。只新增 2 条二级索引：不改列、不回填、不动数据。
--
-- 副本对这两段做的是（PersonalDataCopyMapper.xml）：
--   count(*) ... where member_id = ?                              下载前的行数上限检查
--   select ... where member_id = ? and id > ? order by id limit 500  按 id 游标分页
-- 两张表现有的会员索引第二列是时间：biz_event_log.idx_biz_event_member_time (member_id, occurred_at)、
-- cms_support_ticket.idx_member_create (member_id, create_time)。按 id 翻页时这两条索引的顺序用不上，
-- 一个会员的全部行都要读出来再排序（filesort），而 biz_event_log 可能是一个人最大的一段。
-- 索引列序 (member_id, id)：等值 + id 范围 + 按 id 有序，免排序、读到 500 行即停。
--   biz_event_log(member_id, id)         usageEvents
--   cms_support_ticket(member_id, id)    supportTickets
-- tms_browse_record 已有 idx_member_id (member_id)（InnoDB 二级索引隐含主键，等同 (member_id, id)），
-- member_interest_profile 主键就是 member_id，都不需要新索引。
--
-- 幂等：同名索引已存在，或已有一条索引恰好是 (member_id) 或 (member_id, id)，就跳过；末尾回读断言 2 条都在。
-- 在线 DDL：ALGORITHM=INPLACE, LOCK=NONE；不支持时 MySQL 直接报错，不会退化成锁表。
-- 不执行生产 DDL，须走 chengyin-db-migrate 只读预检 + 用户确认；biz_event_log 行多，建议低峰执行，
-- 执行前确认没有长事务占着这两张表的元数据锁。可以先于 jar 部署执行（只加索引，旧代码不受影响）。
--
-- 回滚（只删本文件建的索引；被跳过的同形旧索引不要删）：
--   ALTER TABLE biz_event_log DROP INDEX idx_biz_event_member_id, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE cms_support_ticket DROP INDEX idx_support_ticket_member_id, ALGORITHM=INPLACE, LOCK=NONE;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND UPPER(engine)='INNODB'
    AND table_name IN ('biz_event_log','cms_support_ticket'))=2,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_usage_indexes_preflight','$')) AS UNSIGNED) AS assertion_ok;

SET @data_copy_usage_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='biz_event_log'
           GROUP BY index_name) s
         WHERE s.index_name='idx_biz_event_member_id' OR s.cols IN ('member_id','member_id,id')),
  'SELECT 1',
  'ALTER TABLE biz_event_log ADD INDEX idx_biz_event_member_id (member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_usage_index_stmt FROM @data_copy_usage_index_sql;
EXECUTE data_copy_usage_index_stmt;
DEALLOCATE PREPARE data_copy_usage_index_stmt;

SET @data_copy_usage_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='cms_support_ticket'
           GROUP BY index_name) s
         WHERE s.index_name='idx_support_ticket_member_id' OR s.cols IN ('member_id','member_id,id')),
  'SELECT 1',
  'ALTER TABLE cms_support_ticket ADD INDEX idx_support_ticket_member_id (member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_usage_index_stmt FROM @data_copy_usage_index_sql;
EXECUTE data_copy_usage_index_stmt;
DEALLOCATE PREPARE data_copy_usage_index_stmt;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(DISTINCT s.table_name) FROM (SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
       FROM information_schema.statistics WHERE table_schema=DATABASE()
         AND table_name IN ('biz_event_log','cms_support_ticket')
       GROUP BY table_name, index_name) s
     WHERE s.cols IN ('member_id','member_id,id'))=2,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_usage_indexes_readback','$')) AS UNSIGNED) AS assertion_ok;
