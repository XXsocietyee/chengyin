-- L28 压测(r17)：ums_member.phone 加普通索引。
-- 背景：POST /api/login/phone、绑定手机号等按 phone 查会员(UmsMemberMapper 按 phone 等值查询)，
--   base_schema_20260818 里 ums_member 只有 PRIMARY / union_id / apple_id / app_open_id / wx_open_id 索引，phone 无索引
--   → 每次手机号登录全表扫 ums_member。本地 200 人晚高峰压测：973 次登录查询 avg 35.7ms、共扫 389 万行(4004 行表)，
--   表随用户增长线性变慢，且登录在晚高峰同时开局时集中出现。
-- 只加普通索引(不加唯一约束：历史数据可能存在重复/空串手机号，唯一化需另行数据核查)。
-- 幂等：索引存在则跳过；用 prepared-statement 守卫(兼容 run_migration.py 按 ; 切分)。
-- 在线 DDL：InnoDB 二级索引 ALGORITHM=INPLACE, LOCK=NONE，不阻塞读写。
-- 执行顺序：纯性能优化、不影响正确性，jar 部署前后均可。不执行生产 DDL；须走 chengyin-db-migrate 只读预检并由 root 决定落库时点。
SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
                 WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND index_name = 'idx_ums_member_phone');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE ums_member ADD INDEX idx_ums_member_phone (phone), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''idx_ums_member_phone 已存在,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS assertion_ok FROM information_schema.STATISTICS
 WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND index_name = 'idx_ums_member_phone'
   AND seq_in_index = 1 AND column_name = 'phone';
