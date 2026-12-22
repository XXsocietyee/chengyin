-- 2026-12-22 隐私：「下载我的数据副本」读路径索引。只新增 5 条二级索引：不改列、不回填、不动任何数据。
--
-- 副本对每一段做两件事（PersonalDataCopyMapper.xml）：
--   count(*) ... where <会员列> = ?                              下载前的行数上限检查
--   select ... where <会员列> = ? and id > ? order by id limit 500  按 id 游标分页
-- 下面 5 张表在仓库 schema（base_schema_20260818.sql + 之后全部 migration）里都没有以会员列打头的索引，
-- 这两句都会全表扫（im_message 最大）。索引列序 (<会员列>, id)：等值 + id 范围 + 按 id 有序，免排序、读到 500 行即停。
--   club_post(author_member_id, id)          clubPosts
--   club_post_comment(member_id, id)         clubPostComments
--   ums_comment(member_id, id)               reviews（#458 加的是 (owner_type, owner_id)，不同的索引，不重复）
--   im_message(sender_id, id)                messagesSent（已有 idx_conv / idx_receiver / uk_im_message_client 都不以 sender_id 打头）
--   ums_member_follow(follow_member_id, id)  followers（uk_member_follow_pair 以 member_id 打头，只服务 following）
--
-- 幂等：同名索引已存在，或已有一条索引恰好是 (<会员列>) 或 (<会员列>, id)，就跳过；末尾回读断言 5 条都在。
-- 在线 DDL：ALGORITHM=INPLACE, LOCK=NONE；不支持时 MySQL 直接报错，不会退化成锁表。
-- 不执行生产 DDL，须走 chengyin-db-migrate 只读预检 + 用户确认；建议低峰执行，执行前确认没有长事务占着这些表的元数据锁。
-- 可以先于 jar 部署执行（只加索引，旧代码不受影响）。
--
-- 回滚（只删本文件建的索引；被跳过的同形旧索引不要删）：
--   ALTER TABLE club_post DROP INDEX idx_club_post_author, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE club_post_comment DROP INDEX idx_club_post_comment_member, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE ums_comment DROP INDEX idx_ums_comment_member, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE im_message DROP INDEX idx_im_message_sender, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE ums_member_follow DROP INDEX idx_member_follow_target, ALGORITHM=INPLACE, LOCK=NONE;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND UPPER(engine)='INNODB'
    AND table_name IN ('club_post','club_post_comment','ums_comment','im_message','ums_member_follow'))=5,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_indexes_preflight','$')) AS UNSIGNED) AS assertion_ok;

SET @data_copy_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='club_post'
           GROUP BY index_name) s
         WHERE s.index_name='idx_club_post_author' OR s.cols IN ('author_member_id','author_member_id,id')),
  'SELECT 1',
  'ALTER TABLE club_post ADD INDEX idx_club_post_author (author_member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_index_stmt FROM @data_copy_index_sql;
EXECUTE data_copy_index_stmt;
DEALLOCATE PREPARE data_copy_index_stmt;

SET @data_copy_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='club_post_comment'
           GROUP BY index_name) s
         WHERE s.index_name='idx_club_post_comment_member' OR s.cols IN ('member_id','member_id,id')),
  'SELECT 1',
  'ALTER TABLE club_post_comment ADD INDEX idx_club_post_comment_member (member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_index_stmt FROM @data_copy_index_sql;
EXECUTE data_copy_index_stmt;
DEALLOCATE PREPARE data_copy_index_stmt;

SET @data_copy_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='ums_comment'
           GROUP BY index_name) s
         WHERE s.index_name='idx_ums_comment_member' OR s.cols IN ('member_id','member_id,id')),
  'SELECT 1',
  'ALTER TABLE ums_comment ADD INDEX idx_ums_comment_member (member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_index_stmt FROM @data_copy_index_sql;
EXECUTE data_copy_index_stmt;
DEALLOCATE PREPARE data_copy_index_stmt;

SET @data_copy_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='im_message'
           GROUP BY index_name) s
         WHERE s.index_name='idx_im_message_sender' OR s.cols IN ('sender_id','sender_id,id')),
  'SELECT 1',
  'ALTER TABLE im_message ADD INDEX idx_im_message_sender (sender_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_index_stmt FROM @data_copy_index_sql;
EXECUTE data_copy_index_stmt;
DEALLOCATE PREPARE data_copy_index_stmt;

SET @data_copy_index_sql := IF(
  EXISTS(SELECT 1 FROM (SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
           FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='ums_member_follow'
           GROUP BY index_name) s
         WHERE s.index_name='idx_member_follow_target' OR s.cols IN ('follow_member_id','follow_member_id,id')),
  'SELECT 1',
  'ALTER TABLE ums_member_follow ADD INDEX idx_member_follow_target (follow_member_id, id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE data_copy_index_stmt FROM @data_copy_index_sql;
EXECUTE data_copy_index_stmt;
DEALLOCATE PREPARE data_copy_index_stmt;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(DISTINCT s.table_name) FROM (SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
       FROM information_schema.statistics WHERE table_schema=DATABASE()
         AND table_name IN ('club_post','club_post_comment','ums_comment','im_message','ums_member_follow')
       GROUP BY table_name, index_name) s
     WHERE (s.table_name='club_post' AND s.cols IN ('author_member_id','author_member_id,id'))
        OR (s.table_name='club_post_comment' AND s.cols IN ('member_id','member_id,id'))
        OR (s.table_name='ums_comment' AND s.cols IN ('member_id','member_id,id'))
        OR (s.table_name='im_message' AND s.cols IN ('sender_id','sender_id,id'))
        OR (s.table_name='ums_member_follow' AND s.cols IN ('follow_member_id','follow_member_id,id')))=5,
  1,JSON_EXTRACT('ASSERT_FAILED_personal_data_copy_indexes_readback','$')) AS UNSIGNED) AS assertion_ok;
