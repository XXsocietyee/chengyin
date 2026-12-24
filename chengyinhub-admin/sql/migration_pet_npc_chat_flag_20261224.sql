SELECT 'migration_pet_npc_chat_flag_20261224.sql' AS running;
-- 掷骰里的宠物聊天总开关。写好时没有执行过,由组长决定什么时候在库上跑。
-- 不跑 = 读不到这个键 = 关。跑完也还是关;真要开,由人在后台把值改成 true。
-- 可逆:DELETE FROM sys_config WHERE config_key = 'feature.flag.petNpcChat';

-- 只读预检(期望 0 行)
SELECT config_key, config_value FROM sys_config WHERE config_key = 'feature.flag.petNpcChat';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-宠物聊天', 'feature.flag.petNpcChat', 'false', 'N', 'admin', NOW(),
       '掷骰里点宠物「说点别的」能打字聊。与 roamNpcChat / shopNpcChat / merchantNpcChat 互不相干'
FROM DUAL WHERE NOT EXISTS (
  SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.petNpcChat'
);

-- 回读(期望一行,值为 false)
SELECT config_key, config_value FROM sys_config WHERE config_key = 'feature.flag.petNpcChat';
