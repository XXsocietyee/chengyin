-- Sign in with Apple：nonce 开关 + refresh_token 存储与注销撤销（2026-12-19，feature/apple-auth-nonce-revoke，未执行）。
-- 依据 docs/questify-2026/AUTH-PROPOSAL.md（负责人 2026-12-19 批准 A/B/C/D）；契约见 docs/api/apple-auth.md。
-- 幂等：CREATE TABLE IF NOT EXISTS + sys_config 按 config_key 存在则跳过，可重复执行。
-- 上线前走 chengyin-db-migrate 只读预检 + 用户确认；本文件不含任何令牌或密钥。
--
-- 回滚（只在确认不再需要撤销能力时执行；表里是待撤销的加密令牌，先确认 revoke_status 均为 REVOKED/FAILED）：
--   DROP TABLE IF EXISTS ums_member_apple_token;
--   DELETE FROM sys_config WHERE config_key = 'apple.login.nonce.mode';
-- 仅回滚 nonce 行为不需要 DDL：把 apple.login.nonce.mode 改为 off 即可（旧版 jar 不读该键，也不读该表）。

CREATE TABLE IF NOT EXISTS ums_member_apple_token (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL COMMENT 'ums_member.id；每个会员一行，保存最新一次换得的令牌',
  apple_sub VARCHAR(255) DEFAULT NULL COMMENT 'Apple sub（= ums_member.apple_id）；撤销后清空',
  refresh_token_enc VARCHAR(2048) DEFAULT NULL COMMENT 'PiiCryptoService v1: 密文；撤销后清空',
  source VARCHAR(16) NOT NULL COMMENT 'LOGIN / DEREGISTER：令牌来自哪次授权',
  revoke_status VARCHAR(16) NOT NULL DEFAULT 'NONE' COMMENT 'NONE / PENDING（重试中）/ REVOKED / FAILED（达到上限，已告警）',
  revoke_attempts INT NOT NULL DEFAULT 0,
  next_revoke_at DATETIME DEFAULT NULL COMMENT '下次重试时间（退避）',
  last_revoke_error VARCHAR(255) DEFAULT NULL COMMENT 'Apple error 码或本地原因；不含令牌',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ums_member_apple_token_member (member_id),
  KEY idx_ums_member_apple_token_revoke (revoke_status, next_revoke_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Sign in with Apple refresh_token（加密）与注销撤销进度';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT 'Apple 登录 nonce 模式', 'apple.login.nonce.mode', 'shadow', 'N', 'admin', NOW(),
       'off | shadow | enforce。shadow：缺/错 nonce 只记日志放行；iOS 新版铺开后改 enforce'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'apple.login.nonce.mode');

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'ums_member_apple_token' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'ums_member_apple_token'
         AND column_name IN ('member_id','apple_sub','refresh_token_enc','source','revoke_status','revoke_attempts',
                             'next_revoke_at','last_revoke_error','created_at','updated_at','revoked_at')) = 11
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'ums_member_apple_token'
         AND index_name = 'uk_ums_member_apple_token_member' AND non_unique = 0) = 'member_id'
  AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'apple.login.nonce.mode') = 1
  AS assertion_ok;
