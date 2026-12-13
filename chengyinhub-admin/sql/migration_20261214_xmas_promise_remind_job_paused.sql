-- 圣诞颂歌「明年的今天」(Lane D,2026-12-14)POST_DEPLOY DML 草案:未在生产或任何库执行。
-- 无 DDL:约定与提醒都落在既有 business_audit_event(domain_type='XMAS_PROMISE',唯一键去重),正文就是留言站结果,不另存。
-- 只登记一条暂停的定时任务;jar 必须已含 ScheduleUtils 白名单 xmasPromiseRemindTask.run()。
-- 启用前提:微信公众平台建好一次性订阅模板 → 填 application.yml wx.subscribe.tplXmasPromise 与小程序 utils/subscribe.js xmasPromise(两边同一个 ID)
-- → 业主另行批准后再把 status 改为 0。最早到期在 2027-12-15(本季开玩 2026-12-15 起满一年)。
-- 走 chengyin-db-migrate 只读预检 + 业主确认后执行。
-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='sys_job'
 AND column_name IN ('job_id','job_name','job_group','invoke_target','cron_expression','misfire_policy',
 'concurrent','status','create_by','create_time','remark'))=11
 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='business_audit_event'
 AND column_name IN ('domain_type','domain_id','owner_member_id','actor_type','actor_member_id','action','request_id','create_time'))=8;
-- runner: assert=scalar-true
SELECT NOT EXISTS (SELECT 1 FROM sys_job
 WHERE REGEXP_LIKE(REGEXP_REPLACE(invoke_target,'[[:space:]]',''),
 '^(xmasPromiseRemindTask|com[.]chengyinhub[.]business[.]task[.]XmasPromiseRemindTask)[.]run([(][)])?$','c')
 AND CAST(TRIM(invoke_target) AS BINARY) <> CAST('xmasPromiseRemindTask.run()' AS BINARY));
START TRANSACTION;
INSERT INTO sys_job(job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '圣诞颂歌明年的今天提醒','DEFAULT','xmasPromiseRemindTask.run()','0 0 10 * * ?','3','1','1','system',NOW(),
 'Lane D 默认暂停;每天 10:00 发满一年的一次性订阅提醒(先领取后发,一局一次);未配模板整批跳过;启用须另行批准'
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE CAST(TRIM(invoke_target) AS BINARY)=CAST('xmasPromiseRemindTask.run()' AS BINARY));
-- runner: assert=scalar-true
SELECT COUNT(*)=1 FROM sys_job WHERE CAST(TRIM(invoke_target) AS BINARY)=CAST('xmasPromiseRemindTask.run()' AS BINARY);
COMMIT;
