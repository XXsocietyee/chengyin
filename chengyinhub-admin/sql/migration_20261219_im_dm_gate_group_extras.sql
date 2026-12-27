-- 2026-12-19 业主决定 #46 / #47：私信权限闸（消息请求）+ 群聊编辑/撤回/置顶/搜索/慢速模式。
-- 只新增表和一个只读索引；不改 im_message / im_conversation 既有列。部署前手动落库（chengyin-db-migrate 只读预检 + 用户确认）。
-- 可重复执行：建表 IF NOT EXISTS；索引用 information_schema 判存在。
-- 私信消息请求总开关 sys_config feature.flag.imMessageRequests 不在本文件建行：缺行即关（与 merchantDeskProducts 同口径），
--   上线顺序最后一步由运营在后台新增该行并设为 true。
-- 回滚（先把 jar 回退到不读这些表的版本，或先确认开关为关且不再需要群编辑/撤回/置顶/慢速模式；按顺序执行）：
--   1. ALTER TABLE im_message DROP INDEX idx_im_message_conv_sender;   -- 只读索引，删除不影响既有查询的结果
--   2. DROP TABLE IF EXISTS im_group_setting;
--   3. DROP TABLE IF EXISTS im_message_pin;
--   4. DROP TABLE IF EXISTS im_message_revision;   -- ⚠️ 含编辑/撤回前的原文（审核留痕），删前按留存决定先导出或确认可丢弃
--   5. DROP TABLE IF EXISTS im_dm_request;
--   im_message 里已被撤回的行（status=1、content 已清空）与 extra_json 的 edited/recalled 标记不随回滚恢复；
--   旧 jar 把 status=1 的消息按既有逻辑处理。如曾建开关行：DELETE FROM sys_config WHERE config_key = 'feature.flag.imMessageRequests';

-- 1. 私信消息请求：陌生人只能发一条纯文本请求，收件人接受/拒绝。每个单聊会话最多一行。
CREATE TABLE IF NOT EXISTS `im_dm_request` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `conversation_id` BIGINT NOT NULL COMMENT '单聊会话 id',
  `requester_id` BIGINT NOT NULL COMMENT '发起请求的会员',
  `recipient_id` BIGINT NOT NULL COMMENT '收到请求的会员',
  `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / ACCEPTED / DECLINED',
  `first_message_id` BIGINT NULL COMMENT '请求那条消息',
  `decided_by` BIGINT NULL COMMENT '最后一次决定的会员（自动放行时为 0）',
  `decision_source` VARCHAR(16) NULL COMMENT 'RECIPIENT / RELATION',
  `decided_at` DATETIME(3) NULL,
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `update_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_im_dm_request_conversation` (`conversation_id`),
  KEY `idx_im_dm_request_recipient` (`recipient_id`, `status`, `create_time`),
  KEY `idx_im_dm_request_requester` (`requester_id`, `create_time`),
  CONSTRAINT `chk_im_dm_request_status` CHECK (`status` IN ('PENDING', 'ACCEPTED', 'DECLINED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='私信消息请求';

-- 2. 群消息编辑/撤回留痕：原文只留给审核，不回给用户。
CREATE TABLE IF NOT EXISTS `im_message_revision` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `message_id` BIGINT NOT NULL,
  `conversation_id` BIGINT NOT NULL,
  `actor_member_id` BIGINT NOT NULL,
  `action` VARCHAR(16) NOT NULL COMMENT 'EDIT / RECALL',
  `actor_role` VARCHAR(16) NOT NULL COMMENT 'SENDER / ADMIN',
  `previous_content` VARCHAR(2000) NULL,
  `previous_extra_json` VARCHAR(1000) NULL,
  `new_content` VARCHAR(2000) NULL,
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_im_message_revision_message` (`message_id`, `id`),
  KEY `idx_im_message_revision_conversation` (`conversation_id`, `id`),
  CONSTRAINT `chk_im_message_revision_action` CHECK (`action` IN ('EDIT', 'RECALL')),
  CONSTRAINT `chk_im_message_revision_role` CHECK (`actor_role` IN ('SENDER', 'ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='IM 消息编辑/撤回审计';

-- 3. 群置顶消息（管理员操作，每群上限由服务端常量控制）。
CREATE TABLE IF NOT EXISTS `im_message_pin` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `conversation_id` BIGINT NOT NULL,
  `message_id` BIGINT NOT NULL,
  `pinned_by` BIGINT NOT NULL,
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_im_message_pin` (`conversation_id`, `message_id`),
  KEY `idx_im_message_pin_conversation` (`conversation_id`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='IM 群置顶消息';

-- 4. 群设置：慢速模式间隔（秒，0=关闭），管理员设置，服务端发送时强制。
CREATE TABLE IF NOT EXISTS `im_group_setting` (
  `conversation_id` BIGINT NOT NULL,
  `slow_mode_seconds` INT NOT NULL DEFAULT 0,
  `update_by` BIGINT NULL COMMENT '最后修改的会员',
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `update_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`conversation_id`),
  CONSTRAINT `chk_im_group_setting_slow_mode` CHECK (`slow_mode_seconds` BETWEEN 0 AND 3600)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='IM 群设置';

-- 5. 慢速模式与群内按发送者搜索都按 (会话, 发送者) 取最新消息。
SET @im_sender_idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'im_message' AND index_name = 'idx_im_message_conv_sender');
SET @im_sender_idx_sql := IF(@im_sender_idx_exists = 0,
  'ALTER TABLE im_message ADD INDEX idx_im_message_conv_sender (conversation_id, sender_id, id)',
  'SELECT 1');
PREPARE im_sender_idx_stmt FROM @im_sender_idx_sql;
EXECUTE im_sender_idx_stmt;
DEALLOCATE PREPARE im_sender_idx_stmt;
