-- ================= draft_20261222_r17_l24_gift_buy_entry_flag.sql =================
SELECT 'draft_20261222_r17_l24_gift_buy_entry_flag.sql' AS running;
-- r17-L24 自检:主题购买层「买一份送给好友」入口开关。默认 **false**。
-- 不跑的后果:ApiConfigController 读不到该键 → flagOn(null) = false → 入口不出(安全的失败方向)。
-- 送礼在 #459 卖票第一批期间不开;要开送礼时由业主把值改成 true(并为路线上架 gift_allowed=1 的商品)。
-- 幂等:NOT EXISTS。可逆:DELETE FROM sys_config WHERE config_key = 'feature.flag.giftBuyEntry';

SELECT config_key, config_value, remark FROM sys_config
 WHERE config_key = 'feature.flag.giftBuyEntry';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-购买层送礼入口', 'feature.flag.giftBuyEntry', 'false', 'N', 'admin', NOW(),
       '主题购买层「买一份送给好友」。仍需服务端列出 gift_allowed=1 的在售商品才出现'
FROM DUAL WHERE NOT EXISTS (
  SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.giftBuyEntry'
);

SELECT config_key, config_value FROM sys_config
 WHERE config_key = 'feature.flag.giftBuyEntry';
