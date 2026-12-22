-- ================= draft_20261222_r17_l12_finish_grace_guard.sql =================
-- r17 L12(roadmap #16 + D8 + D10)配置草稿。只改 sys_config,不建表、不改结构。
-- ⚠️ 草稿:生产执行前必须走 chengyin-db-migrate 的只读预检 + 业主确认;本分支不在任何库上执行。
-- 全部「键缺失才插入 / 值仍是旧默认才更新」,可重复执行,不覆盖运维已配过的值。
--
-- 只读预检:
--   SELECT config_key, config_value FROM sys_config
--   WHERE config_key IN ('play.arrive.location_guard.mode', 'play.activity.end_grace_minutes',
--                        'play.finish.second_route.percent_off', 'play.finish.second_route.window_hours',
--                        'feature.flag.finishNextRoute', 'feature.flag.finishNearbyRoute');
SELECT 'draft_20261222_r17_l12_finish_grace_guard.sql' AS running;

-- D10(业主 2026-12-21 选 B):守卫 off → shadow,只记录 2–4 周,不拦截、不封号、不改半径。
-- 只在当前值仍为 off 时改;运维若已手工配成别的值,保持原样。
UPDATE sys_config
   SET config_value = 'shadow', update_by = 'admin', update_time = NOW(),
       remark = 'off=关闭;shadow=只记录本应拒绝的到达(r17 D10:先跑 2–4 周);reward=照常放行,本局奖励只发探索值与徽章;enforce=拦截(D10 不启用)'
 WHERE config_key = 'play.arrive.location_guard.mode' AND config_value = 'off';
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '到达守卫-模式', 'play.arrive.location_guard.mode', 'shadow', 'N', 'admin', NOW(),
       'off=关闭;shadow=只记录本应拒绝的到达(r17 D10:先跑 2–4 周);reward=照常放行,本局奖励只发探索值与徽章;enforce=拦截(D10 不启用)'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'play.arrive.location_guard.mode');

-- D8(业主选 B):活动结束前已开局的本局可再玩多久(分钟)。代码里键缺失 = 0 = 关闭;执行本句种入 120 才生效。上限 120。
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '活动结束宽限(分钟)', 'play.activity.end_grace_minutes', '120', 'N', 'admin', NOW(),
       'r17 D8:活动 end_date 前已开局的本局可继续到 end_date + 本值;上限 120;0=关闭(一刀切)'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'play.activity.end_grace_minutes');

-- #16:完成路线后第二条自玩票折扣。代码里键缺失 = 0 = 关闭;本句只种入 0(仍然关闭),让业主能在后台「参数设置」里直接改。
--   ★ iOS 新版发布之后再由业主把值调高(20 = 8 折);旧版 App 要求实付 == 票面,提前打折会让 iPhone 下单卡在「结果未知」。
--   窗口默认 48 小时;百分比夹在 0–50。
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '第二条路线-折扣百分比', 'play.finish.second_route.percent_off', '0', 'N', 'admin', NOW(),
       'r17 #16:通关后窗口内买第二条自玩票减免的百分比;0=关闭(默认);20=8折;上限 50;iOS 新版发布后再调高'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'play.finish.second_route.percent_off');
INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '第二条路线-窗口(小时)', 'play.finish.second_route.window_hours', '48', 'N', 'admin', NOW(),
       'r17 #16:从通关那一刻起多少小时内买第二条可用折扣;1–168'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'play.finish.second_route.window_hours');

-- 「打开 finishNearbyRoute」:#459 已把完成页下一条路线改成默认开(旧键 finishNearbyRoute 不再读),
-- 只有建了 feature.flag.finishNextRoute=false 才关。这里不插这行 = 保持打开。若生产曾手工建过,请确认不是 false:
--   SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.finishNextRoute';

-- 回读断言
-- runner: assert=scalar-true
SELECT SUM(config_key = 'play.arrive.location_guard.mode') = 1
   AND SUM(config_key = 'play.activity.end_grace_minutes') = 1
   AND SUM(config_key = 'play.finish.second_route.percent_off') = 1
   AND SUM(config_key = 'play.finish.second_route.window_hours') = 1 AS assertion_ok
FROM sys_config
WHERE config_key IN ('play.arrive.location_guard.mode', 'play.activity.end_grace_minutes',
                     'play.finish.second_route.percent_off', 'play.finish.second_route.window_hours');

-- D10 shadow 期的只读分析(2–4 周后看分布,再决定要不要切 reward;不收紧半径):
--   SELECT verdict, reason_code, COUNT(*) AS n, COUNT(DISTINCT member_id) AS players
--     FROM play_arrive_guard_log WHERE created_at >= NOW() - INTERVAL 28 DAY
--    GROUP BY verdict, reason_code ORDER BY n DESC;
--   SELECT member_id, COUNT(*) AS flagged FROM play_arrive_guard_log
--    WHERE verdict = 'SHADOW' AND created_at >= NOW() - INTERVAL 28 DAY
--    GROUP BY member_id HAVING flagged >= 3 ORDER BY flagged DESC;   -- 三振候选,只看不罚
