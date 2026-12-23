-- 2026-12-22 隐私：「下载我的数据副本」。只新增一张表，不改既有表。
-- 不存导出文件：副本在下载时按白名单现查现写（PersonalDataCopyServiceImpl）。本表只记「申请过」和「下载过」，
-- 以及做本人确认的登录会话的哈希（不是令牌本身）：只有那个会话能下载。
-- 接口受 feature.flag.personalDataCopy 控制，缺省关闭；建表本身不改变任何现有业务结果。
-- 接口合同与完整表清单：docs/api/personal-data-copy.md。账号注销时本表行不删，只去掉与人有关的内容：
-- member_id 改成 0、幂等键与会话哈希清空；留下日期、确认方式、次数（答没答复）。保留到申请后三年（清理以后加进留存任务）。
-- 生产执行必须走 chengyin-db-migrate；可重复执行（IF NOT EXISTS）。
--
-- 回滚（先关开关 / 回退 jar，再执行；只丢申请与下载记录，不影响任何业务数据）：
--   DROP TABLE IF EXISTS member_data_copy_request;

CREATE TABLE IF NOT EXISTS member_data_copy_request (
  id bigint NOT NULL AUTO_INCREMENT,
  member_id bigint NOT NULL COMMENT '申请人（ums_member.id），下载只认同一会员；账号注销后改为 0',
  request_no char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '对外的申请编号（随机）',
  client_request_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '客户端幂等键；账号注销后清空',
  proof_session_hash char(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '做了本人确认的那个登录会话的 SHA-256；只有这个会话能下载；账号注销后清空',
  proof_method varchar(16) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '本人确认方式：SMS / WECHAT / WECHAT_APP / APPLE',
  requested_at datetime(3) NOT NULL,
  expires_at datetime(3) NOT NULL COMMENT '申请后 7 天',
  max_downloads int NOT NULL,
  download_count int NOT NULL DEFAULT 0,
  last_downloaded_at datetime(3) NULL,
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  update_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_member_data_copy_request_no (request_no),
  UNIQUE KEY uk_member_data_copy_client_request (member_id, client_request_id),
  KEY idx_member_data_copy_member_time (member_id, requested_at),
  CONSTRAINT ck_member_data_copy_downloads CHECK (download_count >= 0 AND download_count <= max_downloads AND max_downloads > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='个人数据副本申请与下载记录（不存文件）';

-- runner: assert=scalar-true
SELECT COUNT(*) = 7 AS assertion_ok FROM information_schema.columns
 WHERE table_schema = DATABASE() AND table_name = 'member_data_copy_request'
   AND column_name IN ('member_id', 'request_no', 'proof_session_hash', 'proof_method', 'expires_at', 'max_downloads', 'download_count');
