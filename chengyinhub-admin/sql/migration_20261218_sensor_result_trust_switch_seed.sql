-- ================= migration_20261218_sensor_result_trust_switch_seed.sql =================
SELECT 'migration_20261218_sensor_result_trust_switch_seed.sql' AS running;
-- Questify 2026 L03(2026-12-18):/api/play/sensor-result 信任策略开关落种。值 = 代码现行默认(键缺失时的行为),落种后行为不变:
--   play.sensor_result.trust.mode  'shadow' = 新完成仍拒绝,只评估第二信号(到站/扫码/定位开局)并记日志;
--                                   off = 拒绝且不评估;enforce = 有第二信号才接受为未验证完成(只发 XP 与徽章)。
-- 只在键缺失时插入,不覆盖运维已配置的值,可重复执行。依赖:sys_config(RuoYi 基础表)。自然键 = config_key。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认,本 PR 不在任何库上执行。
-- 回滚:DELETE FROM sys_config WHERE config_key = 'play.sensor_result.trust.mode';(删后代码按 shadow 处理,行为不变)
--
-- 落库前只读预检:
--   SELECT config_key, config_value FROM sys_config WHERE config_key = 'play.sensor_result.trust.mode';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '传感器上报-信任策略', 'play.sensor_result.trust.mode', 'shadow', 'N', 'admin', NOW(),
       'shadow=新完成仍拒绝,只记录第二信号评估(默认);off=拒绝且不评估;enforce=本站已到站/扫码或本局定位开局才接受为未验证完成,只发XP与徽章'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'play.sensor_result.trust.mode');

-- 回读断言:键恰好一行(不校验值 —— 运维事先配置过的值保持原样)。
-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS assertion_ok FROM sys_config WHERE config_key = 'play.sensor_result.trust.mode';
