-- 2026-12-22 注销覆盖:本人发出的聊天消息(开关 chengyin.deregistration.erase-chat-messages.enabled 默认关)。
-- 只新增:一个只读索引、一张留证表、注销申请上的一列进度。不改任何既有列。部署前手动落库(chengyin-db-migrate 只读预检 + 用户确认)。
-- 可重复执行:建表 IF NOT EXISTS;索引与列用 information_schema 判存在。开关关着时这三处都不会被读写。
-- 顺序:先落本迁移,再上新服务;新服务在迁移没落时不计数也不清空。迁移只加对象,不改既有列,落库后旧服务照常工作。
-- 依赖 migration_im.sql(im_message)与 migration_account_deregister_20260711.sql(account_deregistration),见 ci/migration-dependencies.json。
-- 回滚(先把开关关掉或把 jar 回退到不读这些对象的版本;按顺序执行):
--   1. ALTER TABLE account_deregistration DROP INDEX idx_dereg_chat_erasure, DROP COLUMN chat_erasure;
--   2. DROP TABLE IF EXISTS im_message_erasure_hold;   -- ⚠️ 含留证消息的原文,删前确认对应保全/举报/工单/订单都已了结
--   3. ALTER TABLE im_message DROP INDEX idx_im_message_sender;   -- 只读索引,删除不影响既有查询的结果
--   已清空的 im_message 行(content='消息已删除'、extra_json={"deletedMessage":true})与已置空的 im_message_revision 原文不随回滚恢复。

-- 1. 按发送者分批取本人的消息。
SET @im_msg_sender_idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'im_message' AND index_name = 'idx_im_message_sender');
SET @im_msg_sender_idx_sql := IF(@im_msg_sender_idx_exists = 0,
  'ALTER TABLE im_message ADD INDEX idx_im_message_sender (sender_id, id)',
  'SELECT 1');
PREPARE im_msg_sender_idx_stmt FROM @im_msg_sender_idx_sql;
EXECUTE im_msg_sender_idx_stmt;
DEALLOCATE PREPARE im_msg_sender_idx_stmt;

-- 2. 留证:清空时仍有未了结事项的消息,原文只存在这里,结案后由每日补清步骤删除。
CREATE TABLE IF NOT EXISTS `im_message_erasure_hold` (
  `message_id` BIGINT NOT NULL COMMENT 'im_message.id',
  `conversation_id` BIGINT NOT NULL COMMENT '会话',
  `sender_id` BIGINT NOT NULL COMMENT '已注销的发送者',
  `msg_type` TINYINT NOT NULL COMMENT '清空前的消息类型',
  `content` VARCHAR(2000) NULL COMMENT '清空前的内容',
  `extra_json` VARCHAR(1000) NULL COMMENT '清空前的扩展',
  `poll_json` TEXT NULL COMMENT '投票消息:清空前的题目与选项',
  `hold_reason` VARCHAR(32) NOT NULL COMMENT 'LEGAL_HOLD / REPORT / SUPPORT_TICKET / ORDER',
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `update_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`message_id`),
  KEY `idx_im_message_erasure_hold_sender` (`sender_id`, `message_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='注销清空聊天消息:未了结事项的留证原文';

-- 3. 注销申请上的聊天消息进度:NULL = 不清(开关关着时完成的注销与更早的注销),PENDING = 待清,DONE = 已清完。
SET @dereg_chat_col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'account_deregistration' AND column_name = 'chat_erasure');
SET @dereg_chat_col_sql := IF(@dereg_chat_col_exists = 0,
  'ALTER TABLE account_deregistration ADD COLUMN chat_erasure VARCHAR(16) NULL COMMENT ''聊天消息清空进度 NULL/PENDING/DONE'', ADD INDEX idx_dereg_chat_erasure (chat_erasure)',
  'SELECT 1');
PREPARE dereg_chat_col_stmt FROM @dereg_chat_col_sql;
EXECUTE dereg_chat_col_stmt;
DEALLOCATE PREPARE dereg_chat_col_stmt;
