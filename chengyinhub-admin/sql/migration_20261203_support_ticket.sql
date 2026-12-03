-- 官网 ICP/EDI 客服与投诉举报工单表
CREATE TABLE IF NOT EXISTS `cms_support_ticket` (
  `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  `ticket_no` VARCHAR(32) NOT NULL COMMENT '工单编号',
  `member_id` BIGINT NOT NULL DEFAULT 0 COMMENT '提交会员ID(匿名提交为0)',
  `ticket_type` VARCHAR(32) NOT NULL COMMENT '问题类型: consult/refund/complaint/report',
  `contact` VARCHAR(128) NOT NULL COMMENT '用户预留联系方式(手机号或邮箱)',
  `order_no` VARCHAR(64) DEFAULT '' COMMENT '关联订单号(选填)',
  `content` VARCHAR(2000) NOT NULL COMMENT '问题描述',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '处理状态: 0待处理 1处理中 2已完结',
  `source_ip` VARCHAR(64) DEFAULT '' COMMENT '来源IP',
  `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ticket_no` (`ticket_no`),
  KEY `idx_member_create` (`member_id`, `create_time`),
  KEY `idx_status_create` (`status`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='官网客服与投诉举报工单';
