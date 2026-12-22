-- r17 L11 #13 草案(业主审后再执行,勿直接上生产):打开发布 lint「没有回响的分支禁止发布」(BranchChoiceLint)。
-- 不执行本文件 = lint 关(代码默认关,自检 #2);已发布快照与运行期任何时候都不受影响,只影响「重新发布」。
-- 打开前建议先在后台把现有路线各预发布一次,确认没有会被拦下的「选什么都一样」分支(见 docs/delivery/r17/L11.md)。
-- 幂等:已存在同名键时只改值。执行后在后台「参数设置 → 刷新缓存」(RuoYi 读 sys_config 走缓存)。
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '发布闸-分支须有回响', 'topic.publish.branchChoiceLint', 'true', 'N', 'admin', sysdate(),
       'r17 #13:true = 发布时拦没有效果 / 没被回收的分支;其余值 = 不拦'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'topic.publish.branchChoiceLint');
UPDATE sys_config SET config_value = 'true', update_by = 'admin', update_time = sysdate()
WHERE config_key = 'topic.publish.branchChoiceLint';

-- 回滚(关掉 lint):
-- UPDATE sys_config SET config_value = 'false', update_by = 'admin', update_time = sysdate() WHERE config_key = 'topic.publish.branchChoiceLint';
