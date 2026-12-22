-- 账号关联(2026-12-22):客服合并申请 account_link_review + 逐行改动留痕 account_link_change。契约见 docs/api/account-link.md。未执行。
-- 执行方式:走 chengyin-db-migrate,只读预检后确认。晚于 migration_20261222_account_link.sql,早于打开 chengyin.account-link.enabled。
-- 幂等:只建两张新表(IF NOT EXISTS),不读写任何会员数据。
-- 不存明文手机号与第三方标识:phone_hash 是现有的 HMAC 盲索引。
-- 回滚:先关开关;两张表保留(撤销合并要靠 account_link_change),禁止 DROP。

CREATE TABLE IF NOT EXISTS account_link_review (
  id BIGINT NOT NULL AUTO_INCREMENT,
  requester_member_id BIGINT NOT NULL COMMENT '用短信验证了号码的会员',
  other_member_id BIGINT NOT NULL COMMENT '验证时持有该号码的会员',
  reason_type VARCHAR(32) NOT NULL COMMENT 'BOTH_HAVE_DATA=两边都有内容',
  phone_hash CHAR(64) NOT NULL COMMENT '已验证号码的 HMAC 盲索引,不存明文',
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN/PREPARED/COMPLETED/REJECTED/EXPIRED',
  expires_at DATETIME NOT NULL,
  keep_side VARCHAR(16) NULL COMMENT '保留哪一方:REQUESTER/PHONE_HOLDER',
  fingerprint CHAR(64) NULL COMMENT '提交复核时的预览指纹',
  prepared_by VARCHAR(64) NULL,
  prepared_at DATETIME NULL,
  decided_by VARCHAR(64) NULL COMMENT '复核执行人或驳回人',
  decided_at DATETIME NULL,
  close_reason VARCHAR(200) NULL COMMENT '驳回原因',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  open_key VARCHAR(64) GENERATED ALWAYS AS (
    CASE WHEN status IN ('OPEN', 'PREPARED') THEN CONCAT(requester_member_id, ':', other_member_id) ELSE NULL END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uk_account_link_review_open (open_key),
  KEY idx_account_link_review_requester (requester_member_id, status),
  KEY idx_account_link_review_status (status, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='账号合并客服申请';

CREATE TABLE IF NOT EXISTS account_link_change (
  id BIGINT NOT NULL AUTO_INCREMENT,
  review_id BIGINT NOT NULL,
  table_name VARCHAR(64) NOT NULL,
  column_name VARCHAR(64) NOT NULL COMMENT '被改的列',
  row_key VARCHAR(512) NOT NULL COMMENT '主键值的 JSON 数组',
  old_member_id BIGINT NOT NULL COMMENT '改动前的归属会员',
  old_value VARCHAR(64) NULL COMMENT '改的是数值(积分、经验)时记原值，改归属时为 NULL',
  create_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_account_link_change_review (review_id, table_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='账号合并逐行改动留痕';

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'account_link_review'
     AND column_name IN ('requester_member_id', 'other_member_id', 'reason_type', 'phone_hash', 'status', 'expires_at',
                         'keep_side', 'fingerprint', 'prepared_by', 'prepared_at', 'decided_by', 'decided_at',
                         'close_reason', 'open_key')) = 14
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'account_link_review'
         AND index_name = 'uk_account_link_review_open' AND non_unique = 0) = 'open_key'
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'account_link_change'
         AND column_name IN ('review_id', 'table_name', 'column_name', 'row_key', 'old_member_id', 'old_value')) = 6
  AS assertion_ok;
