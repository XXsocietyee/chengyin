-- 账号关联(2026-12-22):合并审计表 + ums_member.phone 普通索引。契约见 docs/api/account-link.md。未执行。
-- 执行方式:走 chengyin-db-migrate,只读预检后确认。必须先于打开 chengyin.account-link.enabled;开关关闭时新旧 jar 都不读这张表。
-- 幂等:建表 IF NOT EXISTS;加索引前先查 information_schema。不改动任何会员数据。
--
-- 为什么加 phone 索引:绑定时要按手机号加锁复核,没有索引会锁住整张会员表。
-- 索引不是唯一索引:存量可能已有重复手机号,是否收紧由业主另行决定。
--
-- 回滚:先关开关;ALTER TABLE ums_member DROP INDEX idx_ums_member_phone; 审计表保留,禁止 DROP。

CREATE TABLE IF NOT EXISTS account_link_audit (
  id BIGINT NOT NULL AUTO_INCREMENT,
  survivor_member_id BIGINT NOT NULL COMMENT '保留的会员',
  retired_member_id BIGINT NOT NULL COMMENT '被合并停用的空会员',
  requested_by_member_id BIGINT NOT NULL COMMENT '发起确认时登录的会员',
  moved_identifiers VARCHAR(100) NOT NULL DEFAULT '' COMMENT '转移的标识类型,逗号分隔;只记类型,不记手机号或第三方标识',
  create_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_account_link_audit_retired (retired_member_id),
  KEY idx_account_link_audit_survivor (survivor_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='账号合并审计';

SET @account_link_phone_index := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND index_name = 'idx_ums_member_phone');
SET @account_link_phone_sql := IF(@account_link_phone_index = 0,
  'ALTER TABLE ums_member ADD INDEX idx_ums_member_phone (phone)',
  'SELECT 1');
PREPARE account_link_phone_stmt FROM @account_link_phone_sql;
EXECUTE account_link_phone_stmt;
DEALLOCATE PREPARE account_link_phone_stmt;

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'account_link_audit'
     AND column_name IN ('survivor_member_id', 'retired_member_id', 'requested_by_member_id',
                         'moved_identifiers', 'create_time')) = 5
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'account_link_audit'
         AND index_name = 'uk_account_link_audit_retired' AND non_unique = 0) = 'retired_member_id'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'ums_member'
         AND index_name = 'idx_ums_member_phone') = 'phone'
  AS assertion_ok;
