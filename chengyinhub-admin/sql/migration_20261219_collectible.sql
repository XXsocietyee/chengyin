-- ================= migration_20261219_collectible.sql =================
SELECT 'migration_20261219_collectible.sql' AS running;
-- Questify 2026 bet ② 扫码收藏品(be-collectibles,2026-12-19):商家招牌收藏品定义 + 玩家找到记录 + 功能开关。
-- 只新增两张表与一行默认关闭的 sys_config,不改任何既有表、不回填。可重复执行(IF NOT EXISTS + NOT EXISTS)。
-- 表名刻意避开既有 member_collectible(FE-01 碎片 / 彩蛋 / 徽章账本,语义不同,见 lane 报告)。
-- 回读断言按列核对,同名旧表撞上时会红而不是静默跳过。
-- 新 jar 在开关关闭(含键缺失)时不读写这两张表。表缺失时打开开关会报错,所以必须先落库再开开关。
-- 时间列一律存 UTC(列名带 _utc),坐标一律存 WGS84 并带 coord_system 列。
-- 3D 模型与缩略图不存地址,只存 app_media_asset.id,读时按审核态签名(审核走既有 audit_task / 媒体审核)。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认,本 PR 不在任何库上执行。
-- 回滚(确认 feature.flag.collectibles 已关且没有代码读写后):
--   DROP TABLE merchant_collectible_find, merchant_collectible_item,
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.collectibles'
--
-- 落库前只读预检:
--   SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()
--     AND table_name IN ('merchant_collectible_item', 'merchant_collectible_find')
--   SELECT config_key, config_value FROM sys_config WHERE config_key = 'feature.flag.collectibles'

CREATE TABLE IF NOT EXISTS merchant_collectible_item (
    id BIGINT NOT NULL AUTO_INCREMENT,
    merchant_id BIGINT NOT NULL COMMENT 'mms_merchant.id,只在这家店能找到',
    created_by_member_id BIGINT NULL COMMENT '创建它的商家账号(ums_member.id),该账号注销后置空,收藏品仍归门店',
    request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '创建幂等键(客户端生成)',
    name VARCHAR(40) NOT NULL COMMENT '收藏品名',
    story VARCHAR(255) NOT NULL COMMENT '一句故事,不带价格与促销',
    rarity VARCHAR(12) CHARACTER SET ascii NOT NULL COMMENT 'COMMON 常驻 / LIMITED 限时 / HIDDEN 隐藏款',
    variant_of_item_id BIGINT NULL COMMENT 'HIDDEN 款对应的常驻款 id(同店)',
    window_start_utc DATETIME NULL COMMENT 'LIMITED 开始(UTC)',
    window_end_utc DATETIME NULL COMMENT 'LIMITED 结束(UTC,不含)',
    hidden_rule_json VARCHAR(500) NULL COMMENT 'HIDDEN 出现条件 JSON(固定条件,不含随机)',
    hidden_hint VARCHAR(80) NULL COMMENT 'HIDDEN 未找到时给玩家的提示',
    hidden_switch_on TINYINT NOT NULL DEFAULT 0 COMMENT 'MERCHANT_SWITCH 条件:店里此刻开着(活动/雨天)',
    time_zone VARCHAR(40) CHARACTER SET ascii NOT NULL DEFAULT 'Asia/Shanghai' COMMENT '门店 IANA 时区,条件与本周统计按它算',
    city_name VARCHAR(40) NOT NULL COMMENT '城市(收藏册按城分)',
    district_name VARCHAR(40) NULL COMMENT '区(收藏册筛选)',
    lat DECIMAL(10,7) NOT NULL COMMENT '门店点 WGS84 纬度',
    lng DECIMAL(10,7) NOT NULL COMMENT '门店点 WGS84 经度',
    coord_system VARCHAR(8) CHARACTER SET ascii NOT NULL DEFAULT 'WGS84' COMMENT '存储坐标系,恒为 WGS84',
    radius_m INT NOT NULL DEFAULT 100 COMMENT '到店判定半径(米)',
    shop_code VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '柜台店码(GPS 不准时的到店凭证),可重置',
    model_asset_id BIGINT NULL COMMENT 'app_media_asset.id,MODEL3D(USDZ 主 / GLB 兼容)',
    model_format VARCHAR(8) CHARACTER SET ascii NULL COMMENT 'USDZ / GLB',
    thumbnail_asset_id BIGINT NULL COMMENT 'app_media_asset.id,IMAGE(走图片机审)',
    status VARCHAR(12) CHARACTER SET ascii NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/REVIEW/LIVE/REJECTED/PAUSED/RETIRED',
    review_reason VARCHAR(255) NULL COMMENT '未通过原因(来自媒体审核)',
    collector_seq INT NOT NULL DEFAULT 0 COMMENT '已发出的收藏编号,只增不减、不复用',
    version INT NOT NULL DEFAULT 0 COMMENT '乐观锁',
    submitted_at_utc DATETIME NULL,
    live_at_utc DATETIME NULL,
    retired_at_utc DATETIME NULL,
    created_at_utc DATETIME NOT NULL,
    updated_at_utc DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_collectible_item_request (merchant_id, request_id),
    KEY idx_collectible_item_merchant (merchant_id, status),
    KEY idx_collectible_item_city (city_name, status),
    KEY idx_collectible_item_model (model_asset_id),
    KEY idx_collectible_item_thumb (thumbnail_asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='商家招牌收藏品(不可买卖、不可转让)';

CREATE TABLE IF NOT EXISTS merchant_collectible_find (
    id BIGINT NOT NULL AUTO_INCREMENT,
    member_id BIGINT NOT NULL COMMENT 'ums_member.id',
    item_id BIGINT NOT NULL COMMENT 'merchant_collectible_item.id',
    merchant_id BIGINT NOT NULL COMMENT '冗余 mms_merchant.id,商家统计用',
    collector_no INT NOT NULL COMMENT '第几位收下的人',
    proof VARCHAR(12) CHARACTER SET ascii NOT NULL COMMENT 'GEOFENCE 定位到店 / SHOP_CODE 柜台店码',
    found_at_utc DATETIME NOT NULL COMMENT '收下时间(UTC)',
    location_consent TINYINT NOT NULL DEFAULT 0 COMMENT '玩家单独同意记录地点才为 1',
    found_lat DECIMAL(10,7) NULL COMMENT '仅同意时保存,WGS84',
    found_lng DECIMAL(10,7) NULL COMMENT '仅同意时保存,WGS84',
    coord_system VARCHAR(8) CHARACTER SET ascii NULL COMMENT '有坐标时为 WGS84',
    request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '客户端请求号(回执用)',
    PRIMARY KEY (id),
    UNIQUE KEY uk_collectible_find_member (member_id, item_id),
    UNIQUE KEY uk_collectible_find_no (item_id, collector_no),
    KEY idx_collectible_find_member (member_id, found_at_utc),
    KEY idx_collectible_find_merchant (merchant_id, found_at_utc),
    KEY idx_collectible_find_item (item_id, found_at_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='玩家找到的收藏品(每人每件一条,可删除)';

INSERT INTO sys_config
  (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-扫码收藏品', 'feature.flag.collectibles', 'false', 'N', 'admin', NOW(),
       '默认关闭。关闭时 /api/collectible/* 与 /api/merchant/collectible/* 返回 404,不读写收藏品表。'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.collectibles');

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
          AND CONCAT(table_name, '.', column_name) IN (
            'merchant_collectible_item.shop_code', 'merchant_collectible_item.collector_seq',
            'merchant_collectible_find.collector_no', 'merchant_collectible_find.found_at_utc')) = 4
   AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.collectibles') = 1 AS assertion_ok;
