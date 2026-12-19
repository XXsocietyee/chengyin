-- cloud-1219 业主 12-19 #16 / #51:AR 模型导入(USDZ / GLB / glTF / Reality / OBJ / FBX / STL)。
-- 类别:① 新表 2 张(IF NOT EXISTS)+ ③ sys_job 一行(默认暂停)。生产执行须负责人另行授权(走 chengyin-db-migrate 只读预检)。
-- 源文件与转换产物存 OSS 私有对象 ar_model/{sha256}.{ext}(内容寻址);库里只存 key 与校验事实。
-- 转换任务登记为暂停(status='1'):运维在应用配置 chengyin.ar-model.converter.to-usdz / to-glb 后再在后台启用。
-- 回滚:DROP TABLE app_ar_model_variant; DROP TABLE app_ar_model_import; DELETE FROM sys_job WHERE invoke_target='arModelConvertTask.run()';

CREATE TABLE IF NOT EXISTS app_ar_model_import (
  id BIGINT NOT NULL AUTO_INCREMENT,
  owner_member_id BIGINT NOT NULL,
  request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  source_format VARCHAR(16) NOT NULL COMMENT 'USDZ/GLB/GLTF/REALITY/OBJ/FBX/STL',
  source_name VARCHAR(160) NOT NULL,
  source_bytes BIGINT NOT NULL,
  source_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  source_object_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  face_count BIGINT NULL COMMENT 'NULL = 导入时数不出(USDC/FBX/Reality),转换后核对',
  note VARCHAR(255) NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ar_model_import_request (owner_member_id, request_id),
  KEY idx_ar_model_import_owner (owner_member_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS app_ar_model_variant (
  id BIGINT NOT NULL AUTO_INCREMENT,
  import_id BIGINT NOT NULL,
  target VARCHAR(16) NOT NULL COMMENT 'IOS / MINI_PROGRAM',
  format VARCHAR(16) NOT NULL COMMENT 'USDZ/REALITY(iOS) · GLB(小程序)',
  status VARCHAR(16) NOT NULL COMMENT 'READY/PENDING/UNSUPPORTED/FAILED/TOO_LARGE',
  object_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NULL,
  bytes BIGINT NULL,
  face_count BIGINT NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  reason VARCHAR(64) NULL,
  attempts INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_ar_model_variant_target (import_id, target),
  KEY idx_ar_model_variant_pending (status, attempts, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 转换任务:每 5 分钟;concurrent=1 禁并发;misfire=3 放弃错过的执行;status='1' 暂停(转换器配置后启用)。
INSERT INTO sys_job (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status, create_by, create_time, remark)
SELECT 'AR模型转换', 'DEFAULT', 'arModelConvertTask.run()', '0 0/5 * * * ?', '3', '1', '1', 'migration', NOW(),
       'cloud-1219 #51 USDZ/GLB 转换;配置 chengyin.ar-model.converter.* 后启用'
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE invoke_target = 'arModelConvertTask.run()');

-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('app_ar_model_import', 'app_ar_model_variant')) = 2
  AND (SELECT COUNT(1) FROM sys_job WHERE invoke_target = 'arModelConvertTask.run()') = 1
) AS ar_model_import_ready;
