-- 数据留存到期清理(dataRetentionEndDateTask,默认关、开了也先只计数)所需的一列四索引。
--
-- 1. cms_support_ticket.closed_time:工单的完结时间。表里原本没有完结时间,update_time 每次更新都会变,
--    不能当完结时间用。已完结(status=2)的历史工单按「本迁移执行日与 update_time 取较晚者」回填,
--    回填时显式保留 update_time(该列带 ON UPDATE CURRENT_TIMESTAMP)。这是本文件唯一的数据改动。
--    之后由作业给新完结、尚无完结时间的工单补上「首次发现完结」的时间。
-- 2. 候选查询用的索引:
--    cms_support_ticket(status, closed_time)            完结满期的工单、补完结时间。
--    member_cash_withdraw(status, finish_time)          终态满期的提现单。
--    account_deregistration(status, complete_time)      注销完成满期的会员。
--    consent_record(event_type, occurred_at)            撤回满期的同意链。
--
-- 只加列、加索引,不删不改别的列,不动其他数据。可重复执行:列 / 索引已存在则跳过,回填只补 closed_time 为空的行。
-- 在线 DDL:加列 ALGORITHM=INSTANT,加索引 ALGORITHM=INPLACE, LOCK=NONE;不支持时 MySQL 直接报错,不会退化成锁表。
-- 不执行生产 DDL,须走 chengyin-db-migrate 只读预检 + 用户确认。
-- 回滚(作业须先停):
--   ALTER TABLE consent_record DROP INDEX idx_consent_event_time, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE account_deregistration DROP INDEX idx_deregister_complete, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE member_cash_withdraw DROP INDEX idx_cw_status_finish, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE cms_support_ticket DROP INDEX idx_support_ticket_closed, ALGORITHM=INPLACE, LOCK=NONE;
--   ALTER TABLE cms_support_ticket DROP COLUMN closed_time;
--   已被作业清空的联系方式 / IP / openid 无法恢复。

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND UPPER(engine)='INNODB'
    AND table_name IN ('cms_support_ticket','member_cash_withdraw','account_deregistration','consent_record'))=4,
  1,JSON_EXTRACT('ASSERT_FAILED_data_retention_end_dates_preflight','$')) AS UNSIGNED) AS assertion_ok;

SET @retention_end_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.columns
         WHERE table_schema=DATABASE() AND table_name='cms_support_ticket' AND column_name='closed_time'),
  'SELECT 1',
  'ALTER TABLE cms_support_ticket ADD COLUMN closed_time DATETIME NULL COMMENT ''完结时间(留存期起点)'', ALGORITHM=INSTANT'
);
PREPARE retention_end_stmt FROM @retention_end_sql;
EXECUTE retention_end_stmt;
DEALLOCATE PREPARE retention_end_stmt;

UPDATE cms_support_ticket
SET closed_time = GREATEST(NOW(), update_time), update_time = update_time
WHERE status = 2 AND closed_time IS NULL;

SET @retention_end_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_support_ticket' AND index_name='idx_support_ticket_closed'),
  'SELECT 1',
  'ALTER TABLE cms_support_ticket ADD INDEX idx_support_ticket_closed (status, closed_time), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE retention_end_stmt FROM @retention_end_sql;
EXECUTE retention_end_stmt;
DEALLOCATE PREPARE retention_end_stmt;

SET @retention_end_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='member_cash_withdraw' AND index_name='idx_cw_status_finish'),
  'SELECT 1',
  'ALTER TABLE member_cash_withdraw ADD INDEX idx_cw_status_finish (status, finish_time), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE retention_end_stmt FROM @retention_end_sql;
EXECUTE retention_end_stmt;
DEALLOCATE PREPARE retention_end_stmt;

SET @retention_end_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='account_deregistration' AND index_name='idx_deregister_complete'),
  'SELECT 1',
  'ALTER TABLE account_deregistration ADD INDEX idx_deregister_complete (status, complete_time), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE retention_end_stmt FROM @retention_end_sql;
EXECUTE retention_end_stmt;
DEALLOCATE PREPARE retention_end_stmt;

SET @retention_end_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='consent_record' AND index_name='idx_consent_event_time'),
  'SELECT 1',
  'ALTER TABLE consent_record ADD INDEX idx_consent_event_time (event_type, occurred_at), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE retention_end_stmt FROM @retention_end_sql;
EXECUTE retention_end_stmt;
DEALLOCATE PREPARE retention_end_stmt;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='cms_support_ticket' AND column_name='closed_time'
      AND data_type='datetime' AND is_nullable='YES')=1
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE()
    AND ((table_name='cms_support_ticket' AND index_name='idx_support_ticket_closed'
          AND ((seq_in_index=1 AND column_name='status') OR (seq_in_index=2 AND column_name='closed_time')))
      OR (table_name='member_cash_withdraw' AND index_name='idx_cw_status_finish'
          AND ((seq_in_index=1 AND column_name='status') OR (seq_in_index=2 AND column_name='finish_time')))
      OR (table_name='account_deregistration' AND index_name='idx_deregister_complete'
          AND ((seq_in_index=1 AND column_name='status') OR (seq_in_index=2 AND column_name='complete_time')))
      OR (table_name='consent_record' AND index_name='idx_consent_event_time'
          AND ((seq_in_index=1 AND column_name='event_type') OR (seq_in_index=2 AND column_name='occurred_at')))))=8
  AND (SELECT COUNT(*) FROM cms_support_ticket WHERE status = 2 AND closed_time IS NULL)=0,
  1,JSON_EXTRACT('ASSERT_FAILED_data_retention_end_dates_shape','$')) AS UNSIGNED) AS assertion_ok;
