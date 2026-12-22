-- 2026-12-22 虚拟支付订单记住「这笔是 Apple 收的款」：自玩票冻结行与通行证订单各加一列，默认 0，不改任何现有行的业务结果。
-- 由服务端向微信回查订单（order_type=7/8）或收到 Apple 退款问询时置 1；Apple 收款的单我们不能主动退款。
-- 只新增列；可重复执行。生产执行必须走 chengyin-db-migrate，且须先于新后端包。

SET @xap_ddl_0 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_registration_xpay' AND column_name = 'apple_paid') = 0,
    'ALTER TABLE cms_registration_xpay ADD COLUMN apple_paid tinyint NOT NULL DEFAULT 0 COMMENT ''1 = Apple 收款，平台不能主动退款''', 'SELECT 1');
PREPARE xap_stmt_0 FROM @xap_ddl_0;
EXECUTE xap_stmt_0;
DEALLOCATE PREPARE xap_stmt_0;
SET @xap_ddl_1 = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order' AND column_name = 'apple_paid') = 0,
    'ALTER TABLE platform_pass_order ADD COLUMN apple_paid tinyint NOT NULL DEFAULT 0 COMMENT ''1 = Apple 收款，平台不能主动退款''', 'SELECT 1');
PREPARE xap_stmt_1 FROM @xap_ddl_1;
EXECUTE xap_stmt_1;
DEALLOCATE PREPARE xap_stmt_1;

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 FROM information_schema.columns WHERE table_schema = DATABASE()
  AND table_name IN ('cms_registration_xpay', 'platform_pass_order') AND column_name = 'apple_paid';
