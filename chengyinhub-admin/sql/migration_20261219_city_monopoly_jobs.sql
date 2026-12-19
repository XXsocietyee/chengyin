-- cloud-1219 backend:城市大富翁定时任务登记(业主 2026-12-19 批准,决策 #60)。
-- 类别:③ 数据迁移(sys_job 新增 7 行,均为暂停态 status='1',不并发 concurrent='1')。生产执行与启用须负责人另行授权。
-- 依赖:migration_20261219_city_monopoly.sql 建表在前;bean monopolyTask 见 com.chengyinhub.business.task.MonopolyTask。
-- 回滚:bak_20261219_city_monopoly_rollback.sql。

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·风化推进','DEFAULT','monopolyTask.weathering()','0 7 * * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每小时推进 7 天风化/15 天褪色/再 7 天释放;负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.weathering()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·抢夺结算','DEFAULT','monopolyTask.settleBattles()','0 0/1 * * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每分钟结算守方 10 分钟窗口已过的抢夺(系统代掷无加成 d20);负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.settleBattles()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·收购过期','DEFAULT','monopolyTask.expireOffers()','30 0/5 * * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每 5 分钟把超过 24 小时的收购报价置过期并退还托管;负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.expireOffers()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·AI 进攻','DEFAULT','monopolyTask.aiAttack()','15 0/5 * * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每 5 分钟尝试一次;服务内限制全局 1800 秒、同店 3600 秒;负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.aiAttack()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·赛季','DEFAULT','monopolyTask.season()','0 5 0 * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每天 00:05 开首季/结算到期赛季(28 天)并开下一季;负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.season()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·城市局过路费','DEFAULT','monopolyTask.cityToll()','0 10 0 ? * MON','3','1','1','system',NOW(),
 '默认暂停;触发时机:每周一 00:10 收本周城市局过路费(无每日街道过路费);负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.cityToll()' AS BINARY));

INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '城市大富翁·店铺导入','DEFAULT','monopolyTask.importShops()','0 20 3 * * ?','3','1','1','system',NOW(),
 '默认暂停;触发时机:每天 03:20 从 mms_merchant/roam_poi 只读导入开放街区的店铺(幂等);负责人:城市大富翁后端负责人;到期日:2027-01-31;测试环境验收后由负责人启用'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(invoke_target AS BINARY)=CAST('monopolyTask.importShops()' AS BINARY));

-- runner: assert=scalar-true
SELECT COUNT(*)=7 AND MIN(status='1' AND concurrent='1')=1 FROM sys_job
WHERE invoke_target IN ('monopolyTask.weathering()','monopolyTask.settleBattles()','monopolyTask.expireOffers()','monopolyTask.aiAttack()','monopolyTask.season()','monopolyTask.cityToll()','monopolyTask.importShops()');
