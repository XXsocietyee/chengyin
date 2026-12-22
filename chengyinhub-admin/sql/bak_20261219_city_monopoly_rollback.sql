-- 城市大富翁回滚(仅在负责人确认放弃本模块、且已备份 monopoly_* 数据后手动执行;不随发布自动执行)。
DELETE FROM sys_job WHERE invoke_target LIKE 'monopolyTask.%';
DROP TABLE IF EXISTS monopoly_city_toll, monopoly_season_result, monopoly_season, monopoly_chance_draw,
  monopoly_daily_route, monopoly_deed, monopoly_buyout_offer, monopoly_dice_roll, monopoly_battle,
  monopoly_device_link, monopoly_location_fix, monopoly_presence, monopoly_visit, monopoly_request,
  monopoly_reputation_log, monopoly_coin_ledger, monopoly_wallet, monopoly_shop, monopoly_district;
