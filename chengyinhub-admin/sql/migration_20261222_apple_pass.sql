-- 2026-12-22 通行证经 Apple 内购售卖（契约 docs/api/apple-pass.md）。未执行。
-- 执行方式：走 chengyin-db-migrate，只读预检后确认；必须先于新 jar 部署（通行证订单查询会读这里的新列）。
-- 前置：migration_20261110_platform_pass.sql、migration_20261113_platform_pass_hardening.sql。
-- 幂等：建表 IF NOT EXISTS；加列 / 加索引 / 改约束前先查 information_schema。不改动任何既有行。
--
-- 钱：Apple 单的 price_fen 恒为 0，由表约束保证。真实金额只在 apple_price_milliunits + apple_currency，
-- 所以任何按 price_fen 求和的人民币报表都不会混入外币或沙箱单。
--
-- 回滚：关 PLATFORM_PASS_APPLE_ENABLED 即停售。旧 jar 不读新列，可直接回退 jar，表结构留着不动。
-- 只有在 platform_pass_order 没有任何 channel='APPLE' 行时，才可以把两条约束改回原样并删掉新列；
-- 有 Apple 单之后禁止删列删表（那是付款凭据）。

CREATE TABLE IF NOT EXISTS platform_pass_apple_account (
  account_code char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '发给 Apple 的 appAccountToken，随机 UUID，小写',
  member_id bigint NOT NULL COMMENT '发码时的会员，每人固定一个',
  joined_member_id bigint NULL COMMENT '账号合并后保留的会员；为空表示仍归 member_id',
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (account_code),
  UNIQUE KEY uk_platform_pass_apple_account_member (member_id),
  KEY idx_platform_pass_apple_account_joined (joined_member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='通行证：会员的 Apple 账号码';

CREATE TABLE IF NOT EXISTS platform_pass_apple_transaction (
  transaction_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revoked tinyint NOT NULL DEFAULT 0 COMMENT '1 = Apple 已退款 / 撤销',
  state_signed_at bigint NOT NULL DEFAULT 0 COMMENT '决定 revoked 的那条 Apple 事实的 signedDate（毫秒），更旧的不再改写',
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  update_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (transaction_id),
  CONSTRAINT ck_platform_pass_apple_transaction_revoked CHECK (revoked IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='通行证：每笔 Apple 交易的串行锁与退款状态（退款可先于购买到达）';

CREATE TABLE IF NOT EXISTS platform_pass_apple_notification (
  notification_uuid char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  notification_type varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  transaction_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  environment varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  outcome varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' COMMENT 'GRANTED / REVOKED / RESTORED / RECORDED / UNMATCHED / SANDBOX_REFUSED',
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (notification_uuid),
  KEY idx_platform_pass_apple_notification_tx (transaction_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='通行证：Apple 消息收件（每条一次；不存签名原文与账号码）';

SET @pa_ddl_0 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_transaction_id') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_transaction_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''Apple transactionId，全表唯一''', 'SELECT 1');
PREPARE pa_stmt_0 FROM @pa_ddl_0;
EXECUTE pa_stmt_0;
DEALLOCATE PREPARE pa_stmt_0;
SET @pa_ddl_1 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_product_id') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_product_id varchar(255) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''Apple 商品 ID''', 'SELECT 1');
PREPARE pa_stmt_1 FROM @pa_ddl_1;
EXECUTE pa_stmt_1;
DEALLOCATE PREPARE pa_stmt_1;
SET @pa_ddl_2 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_price_milliunits') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_price_milliunits bigint NULL COMMENT ''Apple 实收价，千分之一货币单位；不是人民币分，禁止与 price_fen 相加''', 'SELECT 1');
PREPARE pa_stmt_2 FROM @pa_ddl_2;
EXECUTE pa_stmt_2;
DEALLOCATE PREPARE pa_stmt_2;
SET @pa_ddl_3 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_currency') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_currency varchar(8) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''Apple 实收币种 ISO 4217''', 'SELECT 1');
PREPARE pa_stmt_3 FROM @pa_ddl_3;
EXECUTE pa_stmt_3;
DEALLOCATE PREPARE pa_stmt_3;
SET @pa_ddl_4 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_storefront') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_storefront varchar(8) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''Apple 店面三字母国家码''', 'SELECT 1');
PREPARE pa_stmt_4 FROM @pa_ddl_4;
EXECUTE pa_stmt_4;
DEALLOCATE PREPARE pa_stmt_4;
SET @pa_ddl_5 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_environment') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_environment varchar(16) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''Production / Sandbox''', 'SELECT 1');
PREPARE pa_stmt_5 FROM @pa_ddl_5;
EXECUTE pa_stmt_5;
DEALLOCATE PREPARE pa_stmt_5;
SET @pa_ddl_6 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'is_test') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN is_test tinyint NOT NULL DEFAULT 0 COMMENT ''1 = Apple 沙箱测试单，不计入任何销售数字''', 'SELECT 1');
PREPARE pa_stmt_6 FROM @pa_ddl_6;
EXECUTE pa_stmt_6;
DEALLOCATE PREPARE pa_stmt_6;
SET @pa_ddl_7 = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND index_name = 'uk_platform_pass_order_apple_tx') = 0,
    'ALTER TABLE platform_pass_order ADD UNIQUE KEY uk_platform_pass_order_apple_tx (apple_transaction_id)', 'SELECT 1');
PREPARE pa_stmt_7 FROM @pa_ddl_7;
EXECUTE pa_stmt_7;
DEALLOCATE PREPARE pa_stmt_7;

-- 原约束只允许 JSAPI / XPAY，且 price_fen 必须大于 0。
SET @pa_ddl_8 = IF((SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE() AND constraint_name = 'ck_platform_pass_order_channel' AND check_clause LIKE '%APPLE%') = 0,
    'ALTER TABLE platform_pass_order DROP CHECK ck_platform_pass_order_channel, ADD CONSTRAINT ck_platform_pass_order_channel CHECK (channel IN (''JSAPI'', ''XPAY'', ''APPLE''))', 'SELECT 1');
PREPARE pa_stmt_8 FROM @pa_ddl_8;
EXECUTE pa_stmt_8;
DEALLOCATE PREPARE pa_stmt_8;
SET @pa_ddl_9 = IF((SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE() AND constraint_name = 'ck_platform_pass_order_price' AND check_clause LIKE '%APPLE%') = 0,
    'ALTER TABLE platform_pass_order DROP CHECK ck_platform_pass_order_price, ADD CONSTRAINT ck_platform_pass_order_price CHECK ((channel = ''APPLE'' AND price_fen = 0 AND apple_transaction_id IS NOT NULL AND apple_product_id IS NOT NULL AND apple_environment IS NOT NULL) OR (channel <> ''APPLE'' AND price_fen > 0 AND apple_transaction_id IS NULL AND is_test = 0))', 'SELECT 1');
PREPARE pa_stmt_9 FROM @pa_ddl_9;
EXECUTE pa_stmt_9;
DEALLOCATE PREPARE pa_stmt_9;

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND engine = 'InnoDB'
     AND table_name IN ('platform_pass_apple_account','platform_pass_apple_transaction','platform_pass_apple_notification')) = 3
  AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order'
     AND column_name IN ('apple_transaction_id','apple_product_id','apple_price_milliunits','apple_currency','apple_storefront','apple_environment','is_test')) = 7
  AND (SELECT GROUP_CONCAT(column_name) FROM information_schema.statistics WHERE table_schema = DATABASE()
     AND table_name = 'platform_pass_order' AND index_name = 'uk_platform_pass_order_apple_tx' AND non_unique = 0) = 'apple_transaction_id'
  AND (SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE()
     AND constraint_name IN ('ck_platform_pass_order_channel','ck_platform_pass_order_price') AND check_clause LIKE '%APPLE%') = 2
  AS assertion_ok;
