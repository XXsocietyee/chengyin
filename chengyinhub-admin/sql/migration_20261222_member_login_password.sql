-- 会员自设登录密码(2026-12-22):手机号 + 密码登录 iPhone App。契约见 docs/api/password-sign-in.md。未执行。
-- 执行方式:走 chengyin-db-migrate,只读预检后确认。必须先于部署读写它的 jar;功能另由 chengyin.password-sign-in.enabled 控制(默认关)。
-- 幂等:建表 IF NOT EXISTS。不读也不改 ums_member.password,存量密码不迁入。
--
-- 哈希用 VARBINARY:MyBatis 与 Druid 慢 SQL 日志会打印字符串参数和结果,二进制只打印类型。
--
-- 回滚:先关开关;表保留(会员重新打开后仍可用),确认不再需要时由业主单独决定。

CREATE TABLE IF NOT EXISTS member_login_password (
  member_id BIGINT NOT NULL COMMENT '会员',
  password_hash VARBINARY(100) NOT NULL COMMENT 'BCrypt 哈希(ASCII 字节)',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='会员自设登录密码';

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'member_login_password'
     AND ((column_name = 'member_id' AND data_type = 'bigint')
       OR (column_name = 'password_hash' AND data_type = 'varbinary' AND character_maximum_length >= 60)
       OR (column_name IN ('create_time', 'update_time') AND data_type = 'datetime'))) = 4
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'member_login_password'
         AND index_name = 'PRIMARY') = 'member_id'
  AS assertion_ok;
