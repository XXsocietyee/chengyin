-- routes-v11 map-public-layers(2026-12-19):iOS 地图公开图层 POST /api/map/public-layers 的功能开关。
-- 类别:③ 数据迁移(sys_config 一行功能开关,默认 false)。无表结构改动:store 图层读既有 mms_merchant
--   (location_lat / location_lng 见 migration_merchant_geo_20260708.sql)的公开字段。
-- 生产执行须负责人另行授权(push ≠ 部署)。
-- 回滚:DELETE FROM sys_config WHERE config_key = 'feature.flag.mapPublicLayers';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-地图公开图层', 'feature.flag.mapPublicLayers', 'false', 'N', 'admin', NOW(),
       'POST /api/map/public-layers;关时返回 403 且不查库,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.mapPublicLayers');
