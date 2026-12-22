-- r17-L16 §6 UGC「先通关再发布」开关（sys_config 键 chengyin.author.clear.required）。
-- 代码默认关闭：键缺失 / 非 true 时 POST /api/topic/publish-draft 行为与旧版完全一致。
-- 执行本文件 = 打开闸门：作者（或本次操作人）在该路线没有任何已完成局时，发布返回 AUTHOR_CLEAR_REQUIRED。
-- 打开前需业主确认：作者能否在发布前试玩自己的草稿（见 docs/delivery/r17/L16.md 待决定 3），否则会挡住所有首发。
-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认；已存在同名键时不覆盖。关闭：把值改为 false。

-- 预检（只读）
SELECT config_id, config_key, config_value FROM sys_config WHERE config_key = 'chengyin.author.clear.required';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '作者先通关再发布', 'chengyin.author.clear.required', 'true', 'N', 'admin', NOW(),
       'r17-L16 §6 true=会员端发布草稿前要求作者完整玩过一局；false/缺失=不拦'
FROM dual
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'chengyin.author.clear.required');
