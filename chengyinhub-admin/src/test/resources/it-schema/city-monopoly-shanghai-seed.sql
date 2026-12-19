-- 城市大富翁 上海·徐汇衡复街区 TEST_FIXTURE(可安全重复执行)。
-- PRODUCTION: DO NOT EXECUTE。只用于测试 VPS 的测试库与 MonopolyGameMySqlIT;不进发布清单的可执行 migrations 列表。
-- 前置:migration_20261219_city_monopoly.sql。坐标为 WGS-84 近似值;「测试·」开头的店名是虚构测试店,不对应真实商户。
-- 生产店铺只来自 mms_merchant / roam_poi 的只读导入(monopolyTask.importShops),不用本文件。

INSERT INTO monopoly_district(city_code, district_code, name, min_lat, max_lat, min_lng, max_lng, status)
VALUES ('310104', 'SH-XH-HF-TEST', '徐汇·衡复(测试)', 31.1980000, 31.2200000, 121.4320000, 121.4560000, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT IGNORE INTO monopoly_shop(source_type, source_id, district_id, name, category, tier, lat, lng, level, state, status)
SELECT v.source_type, v.source_id, d.id, v.name, v.category, v.tier, v.lat, v.lng, 1, 'EMPTY', 1
FROM monopoly_district d JOIN (
  SELECT 'SEED' AS source_type, 900001 AS source_id, '武康大楼' AS name, 'LANDMARK' AS category, 4 AS tier, 31.2047000 AS lat, 121.4380000 AS lng
  UNION ALL SELECT 'SEED', 900002, '上海图书馆(淮海中路)', 'LANDMARK', 4, 31.2077000, 121.4405000
  UNION ALL SELECT 'SEED', 900003, '襄阳公园', 'PARK', 3, 31.2160000, 121.4513000
  UNION ALL SELECT 'SEED', 900004, '衡山公园', 'PARK', 3, 31.2003000, 121.4404000
  UNION ALL SELECT 'SEED', 900005, '测试·武康路弄堂', 'LANE', 3, 31.2060000, 121.4369000
  UNION ALL SELECT 'SEED', 900006, '测试·安福路里弄', 'LANE', 3, 31.2126000, 121.4393000
  UNION ALL SELECT 'SEED', 900007, '测试·安福路咖啡一号', 'CAFE', 2, 31.2120000, 121.4410000
  UNION ALL SELECT 'SEED', 900008, '测试·武康路咖啡二号', 'CAFE', 2, 31.2075000, 121.4372000
  UNION ALL SELECT 'SEED', 900009, '测试·湖南路咖啡三号', 'CAFE', 2, 31.2088000, 121.4362000
  UNION ALL SELECT 'SEED', 900010, '测试·五原路面包房', 'BAKERY', 2, 31.2108000, 121.4386000
  UNION ALL SELECT 'SEED', 900011, '测试·复兴西路甜品', 'BAKERY', 2, 31.2095000, 121.4378000
  UNION ALL SELECT 'SEED', 900012, '测试·永福路酒馆', 'BAR', 2, 31.2083000, 121.4393000
  UNION ALL SELECT 'SEED', 900013, '测试·东平路精酿', 'BAR', 2, 31.2034000, 121.4432000
  UNION ALL SELECT 'SEED', 900014, '测试·武康路书店', 'BOOKSTORE', 2, 31.2052000, 121.4390000
  UNION ALL SELECT 'SEED', 900015, '测试·乌鲁木齐路书局', 'BOOKSTORE', 2, 31.2101000, 121.4450000
  UNION ALL SELECT 'SEED', 900016, '测试·高安路面馆', 'RESTAURANT', 2, 31.2040000, 121.4445000
  UNION ALL SELECT 'SEED', 900017, '测试·岳阳路小馆', 'RESTAURANT', 2, 31.2019000, 121.4470000
  UNION ALL SELECT 'SEED', 900018, '测试·安福路小店', 'STORE', 1, 31.2131000, 121.4421000
  UNION ALL SELECT 'SEED', 900019, '测试·华山路杂货', 'STORE', 1, 31.2112000, 121.4352000
) v ON d.district_code = 'SH-XH-HF-TEST';

-- runner: assert=scalar-true
SELECT COUNT(*) = 19 FROM monopoly_shop WHERE source_type = 'SEED' AND source_id BETWEEN 900001 AND 900019;
