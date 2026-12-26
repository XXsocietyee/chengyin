-- 评论提交意图 ID 落库(2026-12-26):同一会员同一 request_id 无论多晚重发都只落一条评论。
--
-- 背景:/api/comment/add 以前只把 request_id 记在 Redis(7 天)。响应丢失后客户端保留原文并用同一 ID 重发;
--       Redis 记忆过期或被清空后再重发，会再写一条一模一样的评论。
-- 本迁移:ums_comment 加可空列 request_id，并加唯一键 (member_id, request_id)。
--       存量行不回填、不改动:列为 NULL,MySQL 唯一索引允许多个 NULL，所以存量不冲突。
--       不带 request_id 的旧客户端照常写 NULL，行为不变。
-- 顺序:必须先于新 jar 落库。新 jar 对带 request_id 的评论会读写本列;列不存在时这类请求报错。
--       旧 jar 不读不写本列，先落库对旧 jar 无影响。
-- 可重复执行:加列、加索引前都先查 information_schema。
-- 在线 DDL:加可空尾列走 INSTANT，加索引走 INPLACE + LOCK=NONE;不支持时 MySQL 直接报错，不会退化成锁表。
-- 不执行生产 DDL，须走 chengyin-db-migrate 只读预检 + 用户确认。
-- 回退:保留列与唯一键(旧 jar 不读它们)。不要 DROP:删键后迟到的重发会再写一条。

SET @ums_comment_request_col_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.columns
         WHERE table_schema=DATABASE() AND table_name='ums_comment' AND column_name='request_id'),
  'SELECT 1',
  'ALTER TABLE ums_comment ADD COLUMN request_id VARCHAR(64) NULL DEFAULT NULL COMMENT ''提交意图ID:同一会员同一ID只落一条''');
PREPARE ums_comment_request_col_stmt FROM @ums_comment_request_col_sql;
EXECUTE ums_comment_request_col_stmt;
DEALLOCATE PREPARE ums_comment_request_col_stmt;

SET @ums_comment_request_uk_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='ums_comment' AND index_name='uk_ums_comment_member_request'),
  'SELECT 1',
  'ALTER TABLE ums_comment ADD UNIQUE KEY uk_ums_comment_member_request (member_id, request_id), ALGORITHM=INPLACE, LOCK=NONE');
PREPARE ums_comment_request_uk_stmt FROM @ums_comment_request_uk_sql;
EXECUTE ums_comment_request_uk_stmt;
DEALLOCATE PREPARE ums_comment_request_uk_stmt;

-- runner: assert=scalar-true
SELECT (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index)
          FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='ums_comment'
           AND index_name='uk_ums_comment_member_request' AND non_unique=0) = 'member_id,request_id'
       AS ums_comment_request_ready;
