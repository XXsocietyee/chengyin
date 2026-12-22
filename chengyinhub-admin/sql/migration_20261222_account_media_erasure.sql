-- 会员照片文件删除队列 + 开关(2026-12-22)。
-- 为什么要有:注销会清掉头像、票根、打卡照片等行里的文件地址,已删的广场帖到期后也会匿名化媒体行;
--   行一清,对象存储里的文件就再也找不到了。两处都先把地址写进本表,文件由 AccountMediaErasureService 的定时任务在事务外小批删除。
-- 改什么:只新建一张表,并登记开关 account.media.erasure.enabled(默认 false = 只排队和报数,不删任何文件)。
--   不改、不删、不回填既有数据。可重复执行:表和开关已存在时都保持原样(含运维改过的开关值)。
-- 阶段:先跑本文件,再部署新 jar。旧 jar 不读这张表;新 jar 在表缺失时照常完成注销,只是不排队;
--   广场擦除任务则保留媒体行,记 MEDIA_QUEUE_MISSING 稍后重试。
--   定时任务注册在 migration_20261222_account_media_erasure_job_post_deploy.sql,新 jar 上线后才跑。
-- 回滚:先确认没有等待中的行,再 DROP TABLE account_media_erasure; 队列一删,剩余文件就找不到了。

CREATE TABLE IF NOT EXISTS account_media_erasure (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL COMMENT '交出这个文件的会员,已注销或只是删了帖;只有证明文件是他上传的才会删除',
  object_key VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '归一后的对象键;不含域名、签名和处理参数',
  source VARCHAR(128) CHARACTER SET ascii NOT NULL COMMENT '第一次发现它的 表.列',
  upload_receipt_proven TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1=来自 community_post_media 且登记时验过该会员的上传回执;只在对象元数据没写会员号时作数',
  state VARCHAR(16) CHARACTER SET ascii NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING待处理 PROCESSING处理中 SEALED已封口待复查 RETRY待重试 DONE已删除 KEPT保留 FAILED最终失败',
  keep_reason VARCHAR(32) CHARACTER SET ascii NULL COMMENT 'STILL_USED(正常会员的常态) NOT_OWNER OWNER_UNKNOWN NOT_ERASABLE UNDER_REVIEW FILE_MISSING',
  asset_prior_state VARCHAR(16) CHARACTER SET ascii NULL COMMENT '封口前登记表的审核状态;NONE=原来没有登记',
  claim_token CHAR(32) CHARACTER SET ascii NULL COMMENT '本次处理者;过期后别的进程可接手',
  attempt_count INT NOT NULL DEFAULT 0,
  next_attempt_at DATETIME NULL COMMENT '到点才处理;处理中为租约到期时间;终态为 NULL',
  last_error_code VARCHAR(64) CHARACTER SET ascii NULL COMMENT '异常类名,不含地址',
  completed_at DATETIME NULL,
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_account_media_erasure_file (object_key, member_id),
  KEY idx_account_media_erasure_due (next_attempt_at, id),
  KEY idx_account_media_erasure_state (state, keep_reason)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='会员照片文件删除队列(注销、已删帖文)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '会员照片文件删除', 'account.media.erasure.enabled', 'false', 'Y', 'admin', NOW(),
       '注销账号与已删广场帖的照片。false=只排队和报数;true=真正删除对象存储里的文件,删除后不可恢复'
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'account.media.erasure.enabled');

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure'
          AND column_name IN ('id','member_id','object_key','source','state','keep_reason','asset_prior_state','claim_token',
                              'attempt_count','next_attempt_at','last_error_code','completed_at','create_time','update_time')) = 14
  AND (SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure'
          AND column_name = 'upload_receipt_proven' AND data_type = 'tinyint' AND is_nullable = 'NO' AND column_default = '0') = 1
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure'
          AND index_name = 'uk_account_media_erasure_file' AND non_unique = 0) = 'object_key,member_id'
  AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'account.media.erasure.enabled') = 1 AS assertion_ok;
