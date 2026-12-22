-- draft_r17_L31_route_pacing.sql
-- r17-L31 官方 20 条路线:对外时长 / 里程与按坐标复算的结果对齐(只改 cms_topic 两个数据列,不改任何文案,D5)。
-- 依据:docs/delivery/r17/L31.md(逐站表)与 docs/contracts/route-pacing.v1.json(唯一口径);
--       chengyinhub-xcx/tests/unit/r17-L31-route-pacing.test.js 从 assets/xfer-20261207/maps/<id>.json 复算并核对本文件每一条。
-- 规则:里程 = 沿路步行(按 0.05 km 取整);分钟 ∈ [里程×15 + 4×站数, 里程×15 + 12×站数];简介写了「A–B 分钟」的,分钟收进 [A, B](就近取端点)。
-- 不做:到达半径(D10:不改半径)、站序(全部站序都被剧情引用,不属于 story-neutral)、简介里的公里数(文案,见 L31.md 业主待定)。
--
-- 守卫:每条 WHERE 同时核对旧值(2026-12 快照 docs/handoff/official-20-topics-snapshot.json),线上已被别人改过的行不会被覆盖(0 rows affected)。
-- 执行前只读预检:
--   SELECT id, name, total_time, total_mileage FROM cms_topic WHERE id IN (9913301, 9913401, 9913601, 9914101, 9914201, 9914401, 9914501, 9914601, 9914701, 9914801, 9915101);
-- 回滚:把下面每条的 SET 值与 WHERE 旧值对调后执行(update_by = 'r17_L31_route_pacing' 的行)。

-- 9913301 迟到情书:75→70 分钟(简介 50–70 分钟)
UPDATE cms_topic SET total_time = 4200, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9913301 AND total_time = 4500;
-- 9913401 震惊体:75→70 分钟(简介 55–70 分钟)
UPDATE cms_topic SET total_time = 4200, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9913401 AND total_time = 4500;
-- 9913601 七封信:100→90 分钟(简介 70–90 分钟)
UPDATE cms_topic SET total_time = 5400, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9913601 AND total_time = 6000;
-- 9914101 抢稿:0.62→0.45 km(沿路 0.47 km)
UPDATE cms_topic SET total_mileage = 0.45, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914101 AND total_mileage = 0.62;
-- 9914201 替身:0.70→0.85 km(沿路 0.87 km)
UPDATE cms_topic SET total_mileage = 0.85, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914201 AND total_mileage = 0.70;
-- 9914401 陌生同学:70→60 分钟(简介 45–60 分钟)
UPDATE cms_topic SET total_time = 3600, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914401 AND total_time = 4200;
-- 9914501 冒牌货:80→60 分钟(简介 45–60 分钟)
UPDATE cms_topic SET total_time = 3600, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914501 AND total_time = 4800;
-- 9914601 一猫三主:85→75 分钟(简介 60–75 分钟)
UPDATE cms_topic SET total_time = 4500, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914601 AND total_time = 5100;
-- 9914701 乐队重聚:0.40→0.65 km(沿路 0.67 km)
UPDATE cms_topic SET total_mileage = 0.65, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914701 AND total_mileage = 0.40;
-- 9914801 毕业清仓:70→65 分钟(简介 50–65 分钟)
UPDATE cms_topic SET total_time = 3900, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9914801 AND total_time = 4200;
-- 9915101 末日寒冬:120→135 分钟;1.53→3.90 km(站序直线 3.87 km)
UPDATE cms_topic SET total_time = 8100, total_mileage = 3.90, update_by = 'r17_L31_route_pacing', update_time = NOW() WHERE id = 9915101 AND total_time = 7200 AND total_mileage = 1.53;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE (id = 9913301 AND total_time = 4200 AND total_mileage = 0.62)
     OR (id = 9913401 AND total_time = 4200 AND total_mileage = 0.60)
     OR (id = 9913601 AND total_time = 5400 AND total_mileage = 2.50)
     OR (id = 9914101 AND total_time = 5040 AND total_mileage = 0.45)
     OR (id = 9914201 AND total_time = 4200 AND total_mileage = 0.85)
     OR (id = 9914401 AND total_time = 3600 AND total_mileage = 0.50)
     OR (id = 9914501 AND total_time = 3600 AND total_mileage = 0.66)
     OR (id = 9914601 AND total_time = 4500 AND total_mileage = 1.38)
     OR (id = 9914701 AND total_time = 4500 AND total_mileage = 0.65)
     OR (id = 9914801 AND total_time = 3900 AND total_mileage = 0.80)
     OR (id = 9915101 AND total_time = 8100 AND total_mileage = 3.90)) = 11 AS assertion_ok;
