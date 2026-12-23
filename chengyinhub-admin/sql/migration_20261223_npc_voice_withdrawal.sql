-- 声音克隆同意撤回即停用本人音色 + 待删除音色清单(2026-12-23)。
-- 为什么要有:撤回同意(consent_record voice_clone_processing / merchant_voice REVOKE)以前只挡新录音,
--   已生成的音色还挂在门店角色、站点角色和复制出来的路线角色上继续说话。撤回时同一事务按音色本身把它从
--   所有角色上摘掉,并把音色写进本表,等平台侧删除(开关 ai.voice.provider-delete.enabled,默认 false)。
-- 改什么:
--   1. 新建 npc_voice_deletion:一个音色一行(voice_hash 唯一);平台确认删除后 voice_id 置空,只留指纹作证明。
--   2. npc_voice_enrollment_intent 加两个只读索引(按录音人、按音色找),npc_profile 加音色索引:
--      撤回时按录音人当前读加锁、按音色改所有角色,不扫全表、不锁无关行。
--   3. npc_chat_request 加 audio_voice_hash(可空):以后合成的回复音频记下所用音色的指纹,音色停用后不再下发。
-- 不改什么:任何既有行的数据;npc_voice_enrollment_intent 的行与 CHECK 一律不动(该表不得清空)。
-- 可重复执行:表/索引/列已存在则跳过。
-- 阶段:先跑本文件,再部署新 jar。旧 jar 不读本表和新列。
-- 回滚(先确认本表没有 state='WAITING' 或 'AWAITING_ID' 的行,否则这些音色会再也找不到):
--   ALTER TABLE npc_chat_request DROP COLUMN audio_voice_hash;
--   ALTER TABLE npc_voice_enrollment_intent DROP INDEX idx_nvei_actor, DROP INDEX idx_nvei_voice;
--   ALTER TABLE npc_profile DROP INDEX idx_npc_profile_voice;
--   DROP TABLE npc_voice_deletion;

CREATE TABLE IF NOT EXISTS npc_voice_deletion (
  id BIGINT NOT NULL AUTO_INCREMENT,
  voice_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '音色 id 的 SHA-256;删除后保留,用来证明并挡住再次使用',
  voice_id VARCHAR(96) NULL COMMENT '待在平台删除的音色 id;平台确认后置空',
  intent_id BIGINT NULL COMMENT '来源录音任务 npc_voice_enrollment_intent.id;录音人未知的历史音色为空',
  reason VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'WITHDRAWN撤回同意 CLEARED清除或换声 ACCOUNT_DELETED注销 SUPPORT_REQUEST客服',
  state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'AWAITING_ID生成中id未知 WAITING待删除 DELETED平台已确认',
  requested_at DATETIME(6) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  last_attempt_at DATETIME(6) NULL,
  next_attempt_at DATETIME(6) NULL COMMENT '到点才处理;处理中为租约到期;DELETED 为空',
  claim_token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  reason_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '上次尝试的简短结果码,不含音色 id',
  sample_queued_at DATETIME(6) NULL COMMENT '原录音已交给会员文件删除队列的时间',
  deleted_at DATETIME(6) NULL,
  updated_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_nvd_voice (voice_hash),
  UNIQUE KEY uk_nvd_intent (intent_id),
  KEY idx_nvd_due (state, next_attempt_at, id),
  CONSTRAINT chk_nvd_reason CHECK (reason IN ('WITHDRAWN','CLEARED','ACCOUNT_DELETED','SUPPORT_REQUEST')),
  CONSTRAINT chk_nvd_state CHECK (CASE
    WHEN state = 'AWAITING_ID' AND voice_id IS NULL AND voice_hash IS NULL AND intent_id IS NOT NULL THEN 1
    WHEN state = 'WAITING' AND voice_id IS NOT NULL AND voice_hash IS NOT NULL AND deleted_at IS NULL THEN 1
    WHEN state = 'DELETED' AND voice_id IS NULL AND voice_hash IS NOT NULL AND deleted_at IS NOT NULL THEN 1
    ELSE 0 END = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='待在语音平台删除的音色(撤回、清除、注销、客服)';

SET @db := DATABASE();

SET @sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE npc_voice_enrollment_intent ADD INDEX idx_nvei_actor (actor_member_id, id)',
    'SELECT ''idx_nvei_actor exists'' AS skipped')
  FROM information_schema.statistics
  WHERE table_schema = @db AND table_name = 'npc_voice_enrollment_intent' AND index_name = 'idx_nvei_actor');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE npc_voice_enrollment_intent ADD INDEX idx_nvei_voice (voice_id)',
    'SELECT ''idx_nvei_voice exists'' AS skipped')
  FROM information_schema.statistics
  WHERE table_schema = @db AND table_name = 'npc_voice_enrollment_intent' AND index_name = 'idx_nvei_voice');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE npc_profile ADD INDEX idx_npc_profile_voice (voice_id)',
    'SELECT ''idx_npc_profile_voice exists'' AS skipped')
  FROM information_schema.statistics
  WHERE table_schema = @db AND table_name = 'npc_profile' AND index_name = 'idx_npc_profile_voice');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE npc_chat_request ADD COLUMN audio_voice_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT ''合成回复音频所用音色 id 的 SHA-256;音色停用后不再下发''',
    'SELECT ''npc_chat_request.audio_voice_hash exists'' AS skipped')
  FROM information_schema.columns
  WHERE table_schema = @db AND table_name = 'npc_chat_request' AND column_name = 'audio_voice_hash');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'npc_voice_deletion' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'npc_voice_deletion') = 15
  AND (SELECT COUNT(*) FROM information_schema.table_constraints
        WHERE constraint_schema = DATABASE() AND table_name = 'npc_voice_deletion'
          AND constraint_type = 'CHECK' AND enforced = 'YES') = 2
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'npc_voice_deletion'
          AND index_name = 'uk_nvd_voice' AND non_unique = 0) = 'voice_hash'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'npc_voice_enrollment_intent'
          AND index_name = 'idx_nvei_actor') = 'actor_member_id,id'
  AND (SELECT COUNT(*) FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'npc_profile' AND index_name = 'idx_npc_profile_voice') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'npc_chat_request'
          AND column_name = 'audio_voice_hash' AND is_nullable = 'YES') = 1 AS assertion_ok;
