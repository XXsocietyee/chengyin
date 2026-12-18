-- ================= migration_20261219_passport.sql =================
-- 护照 2.0 · 季节印章(bet ①,cloud 1218 be-passport 车道)。合同见 docs/api/passport.md。
--
-- 做什么:
--   ① 5 张新表 passport_set / passport_set_station / passport_stamp / passport_set_reward / passport_reward_claim
--   ② 功能开关 feature.flag.passportSets,默认 false(关)
--   ③ 定时任务 passportRewardExpiryTask.run(),注册即暂停(status='1')
-- 不改任何存量表。集齐徽章写既有 member_badge(uk_member_badge 幂等),核销审计写既有 business_audit_event。
--
-- 为什么不扩 roam_stamp:roam_stamp 是玩家自拍 UGC 邮票(pic_url NOT NULL、送机审、可被「投一张换一张」换走),
--   站点印章没有图片、不能交易、按站点一人一枚,塞进去要给相册 / 交换 / 机审三处读路径都加 kind 过滤,
--   漏一处就会把站点印章换给陌生人。新表把这条边界放在结构上。
--
-- 隐私:passport_stamp 不存玩家坐标,只存这次判定的距离和定位精度(整数米)。
-- 时间:所有 *_utc 列都是 UTC,由应用层写入 LocalDateTime(UTC),不用 NOW()。
-- 坐标:站点点位一律 WGS-84,coord_system 列显式标注,客户端上报的 GCJ-02 在服务端边界转换一次。
--
-- 【注释与字面量禁 ASCII 分号】沿用 migration_p6_roam_stamp.sql 的约定:按分号拆句的执行器会劈开。
--
-- 可重复执行:建表全部 IF NOT EXISTS,开关与任务 WHERE NOT EXISTS。
-- 回滚(仅在功能从未开过、无玩家数据时):
--   DELETE FROM sys_job WHERE invoke_target = 'passportRewardExpiryTask.run()'
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.passportSets'
--   DROP TABLE passport_reward_claim, passport_set_reward, passport_stamp, passport_set_station, passport_set
--   开过之后不要 DROP:把开关置 false 即可停用,数据留作玩家记录。
-- 顺序:先落本文件,再发包含 PassportService 的 jar(jar 先到会因缺表在开关打开时报错,开关默认关所以不炸)。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认。
--
-- 落库前只读预检:
--   SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'passport%'
--   SELECT config_key, config_value FROM sys_config WHERE config_key = 'feature.flag.passportSets'

CREATE TABLE IF NOT EXISTS passport_set (
  id             BIGINT       NOT NULL AUTO_INCREMENT,
  set_code       VARCHAR(64)  NOT NULL COMMENT '稳定短码,如 sh-winter-old-2026',
  name           VARCHAR(64)  NOT NULL,
  name_en        VARCHAR(96)  NULL,
  region_code    CHAR(2)      NOT NULL COMMENT 'CN / US',
  city_code      VARCHAR(16)  NOT NULL,
  time_zone      VARCHAR(40)  NOT NULL COMMENT 'IANA 时区,隐藏款时间窗按它算',
  kind           VARCHAR(16)  NOT NULL DEFAULT 'LIMITED' COMMENT 'LIMITED 限时 / ALWAYS 常驻',
  starts_at_utc  DATETIME     NULL COMMENT '开始(UTC),常驻可空',
  ends_at_utc    DATETIME     NULL COMMENT '结束(UTC,不含),常驻可空',
  status         VARCHAR(16)  NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT / LIVE / ARCHIVED',
  glyph          VARCHAR(4)   NULL COMMENT '封面印文单字',
  tone           CHAR(7)      NULL COMMENT '主色 #RRGGBB',
  cover_url      VARCHAR(500) NULL,
  sort_no        INT          NOT NULL DEFAULT 0,
  create_time    DATETIME     NOT NULL,
  update_time    DATETIME     NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_passport_set_code (set_code),
  KEY idx_passport_set_city (city_code, status, sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='护照季节印章册定义';

CREATE TABLE IF NOT EXISTS passport_set_station (
  id                BIGINT        NOT NULL AUTO_INCREMENT,
  set_id            BIGINT        NOT NULL COMMENT 'passport_set.id',
  station_code      VARCHAR(64)   NOT NULL COMMENT '册内稳定短码',
  name              VARCHAR(64)   NOT NULL,
  name_en           VARCHAR(96)   NULL,
  place_name        VARCHAR(96)   NULL COMMENT '站牌名,如 豫园站',
  glyph             VARCHAR(4)    NOT NULL COMMENT '印文单字',
  poi_id            BIGINT        NULL COMMENT '可选 roam_poi.id,只用于地图联动',
  lat               DECIMAL(10,7) NOT NULL,
  lng               DECIMAL(10,7) NOT NULL,
  coord_system      VARCHAR(8)    NOT NULL DEFAULT 'WGS84' COMMENT '恒为 WGS84,入库前已转换',
  radius_m          INT           NOT NULL DEFAULT 50 COMMENT '到站围栏半径(米)',
  plate_code_sha256 CHAR(64)      NOT NULL COMMENT 'SHA2(UPPER(TRIM(站牌码)),256),库里不存明文',
  hidden            TINYINT       NOT NULL DEFAULT 0 COMMENT '1 = 隐藏款,不计入基础枚数',
  hint              VARCHAR(120)  NULL COMMENT '隐藏款线索(公开)',
  reveal_rule_json  JSON          NULL COMMENT '隐藏款出现规则,见 docs/api/passport.md',
  merchant_id       BIGINT        NULL COMMENT '彩色版合作商家 mms_merchant.id,空 = 无彩色版',
  merchant_tone1    CHAR(7)       NULL,
  merchant_tone2    CHAR(7)       NULL,
  sort_no           INT           NOT NULL DEFAULT 0,
  create_time       DATETIME      NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_passport_station_code (set_id, station_code),
  KEY idx_passport_station_set (set_id, sort_no),
  KEY idx_passport_station_merchant (merchant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='印章册里的站点(含隐藏款)';

CREATE TABLE IF NOT EXISTS passport_stamp (
  id                 BIGINT      NOT NULL AUTO_INCREMENT,
  member_id          BIGINT      NOT NULL,
  set_id             BIGINT      NOT NULL,
  station_id         BIGINT      NOT NULL COMMENT 'passport_set_station.id',
  variant            VARCHAR(16) NOT NULL COMMENT 'BASE 基础(免费) / MERCHANT 商家彩色版(纪念,不计入集齐)',
  source             VARCHAR(24) NOT NULL COMMENT 'ARRIVAL_SCAN 到站+扫站牌码 / MERCHANT_VERIFY 到店核销',
  earned_at_utc      DATETIME(3) NOT NULL,
  distance_m         INT         NULL COMMENT '判定时距站点的距离,不存坐标',
  accuracy_m         INT         NULL,
  merchant_id        BIGINT      NULL COMMENT '彩色版:核销商家 mms_merchant.id',
  verifier_member_id BIGINT      NULL COMMENT '彩色版:扫码店员 memberId',
  idem_key           VARCHAR(64) NULL COMMENT '客户端幂等键,不送为 NULL',
  PRIMARY KEY (id),
  UNIQUE KEY uk_passport_stamp_member_station (member_id, station_id, variant),
  UNIQUE KEY uk_passport_stamp_member_idem (member_id, idem_key),
  KEY idx_passport_stamp_member_set (member_id, set_id),
  KEY idx_passport_stamp_station (station_id, variant)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='玩家获得的站点印章,一人一站一枚';

CREATE TABLE IF NOT EXISTS passport_set_reward (
  id                  BIGINT       NOT NULL AUTO_INCREMENT,
  set_id              BIGINT       NOT NULL,
  tier                VARCHAR(8)   NOT NULL COMMENT 'WHITE 集齐基础 / GOLD 集齐+隐藏款',
  item_kind           VARCHAR(16)  NOT NULL COMMENT 'PIN 珐琅徽章 / POSTCARD 明信片',
  name                VARCHAR(64)  NOT NULL,
  name_en             VARCHAR(96)  NULL,
  stock               INT          NOT NULL COMMENT '限量份数,编号 1..stock',
  issued              INT          NOT NULL DEFAULT 0 COMMENT '已发出的最大新号,原子自增',
  hold_days           INT          NOT NULL DEFAULT 14 COMMENT '号码保留天数',
  pickup_merchant_ids VARCHAR(255) NOT NULL DEFAULT '' COMMENT '可取件商家 mms_merchant.id,逗号分隔',
  claim_ends_at_utc   DATETIME     NULL COMMENT '最晚领取时间(UTC),空 = 不限',
  create_time         DATETIME     NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_passport_reward_tier (set_id, tier)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='印章册集齐奖励(实物,免费,限量编号)';

CREATE TABLE IF NOT EXISTS passport_reward_claim (
  id                     BIGINT      NOT NULL AUTO_INCREMENT,
  reward_id              BIGINT      NOT NULL,
  set_id                 BIGINT      NOT NULL,
  tier                   VARCHAR(8)  NOT NULL,
  member_id              BIGINT      NOT NULL COMMENT '领取人,一人一册一份',
  holder_member_id       BIGINT      NOT NULL COMMENT '当前持有人(转赠后是好友)',
  claim_no               INT         NOT NULL COMMENT '#n / stock',
  status                 VARCHAR(16) NOT NULL COMMENT 'HELD 保留中 / PICKED_UP 已取 / EXPIRED 过期退回 / FORFEITED 放弃',
  active_no              INT GENERATED ALWAYS AS (CASE WHEN status IN ('HELD','PICKED_UP') THEN claim_no ELSE NULL END) STORED,
  pickup_merchant_id     BIGINT      NOT NULL COMMENT '选定的取件商家 mms_merchant.id',
  pickup_code            CHAR(6)     NOT NULL COMMENT '6 位取件码',
  active_pickup_code     CHAR(6) GENERATED ALWAYS AS (CASE WHEN status = 'HELD' THEN pickup_code ELSE NULL END) STORED,
  hold_until_utc         DATETIME    NOT NULL,
  claimed_at_utc         DATETIME(3) NOT NULL,
  picked_up_at_utc       DATETIME    NULL,
  picked_up_by_member_id BIGINT      NULL COMMENT '核销店员 memberId',
  released_at_utc        DATETIME    NULL COMMENT '过期或放弃的时刻',
  gifted_from_member_id  BIGINT      NULL,
  gifted_at_utc          DATETIME    NULL,
  idem_key               VARCHAR(64) NULL,
  version                INT         NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_passport_claim_set_member (set_id, member_id),
  UNIQUE KEY uk_passport_claim_active_no (reward_id, active_no),
  UNIQUE KEY uk_passport_claim_active_code (active_pickup_code),
  KEY idx_passport_claim_holder (holder_member_id, status),
  KEY idx_passport_claim_due (status, hold_until_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='集齐奖励领取单:编号、取件码、转赠、核销';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-护照季节印章', 'feature.flag.passportSets', 'false', 'N', 'admin', NOW(),
       '护照 2.0 季节印章与集齐奖励 /api/passport 下全部接口,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.passportSets');

INSERT INTO sys_job
    (job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '护照奖励号码过期退回','DEFAULT','passportRewardExpiryTask.run()',
       '0 7 * * * ?','3','1','1','system',NOW(),
       '默认暂停。触发时机:开 feature.flag.passportSets 时同步启用。负责人:be-passport 车道。到期日:2027-03-31 前随首个限时册上线启用'
FROM DUAL WHERE NOT EXISTS (
    SELECT 1 FROM sys_job WHERE invoke_target = 'passportRewardExpiryTask.run()'
);

-- 回读断言:5 张表、3 把关键唯一键、开关与任务各一行。
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('passport_set','passport_set_station','passport_stamp','passport_set_reward','passport_reward_claim')) = 5
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE()
     AND table_name = 'passport_stamp' AND index_name = 'uk_passport_stamp_member_station' AND non_unique = 0) = 3
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE()
     AND table_name = 'passport_reward_claim' AND index_name = 'uk_passport_claim_active_no' AND non_unique = 0) = 2
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE()
     AND table_name = 'passport_reward_claim' AND index_name = 'uk_passport_claim_set_member' AND non_unique = 0) = 2
  AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.passportSets') = 1
  AND (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'passportRewardExpiryTask.run()') = 1
) AS migration_assertion;
