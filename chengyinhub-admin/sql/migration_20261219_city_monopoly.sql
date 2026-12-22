-- cloud-1219 backend:城市大富翁(City Monopoly)独立模块,与漫游/迷雾分开。业主 2026-12-19 批准(决策 #60)。
-- 规则真源:chein-app handoff/CITY-MONOPOLY-PLAN-1204.md §2(分支 native/launch-1217)。
-- 类别:① 新表(全部 IF NOT EXISTS,不改任何既有表)。生产执行须负责人另行授权。
-- 店铺来源:mms_merchant(审核通过且有坐标)与 roam_poi(上架)经 MonopolyShopImportService 只读导入,
--           原表一行不改;monopoly_shop.source_type + source_id 唯一,重复导入幂等。
-- 回滚:bak_20261219_city_monopoly_rollback.sql。

CREATE TABLE IF NOT EXISTS monopoly_district (
  id BIGINT NOT NULL AUTO_INCREMENT,
  city_code VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '城市编码',
  district_code VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '街区编码(色组口径)',
  name VARCHAR(60) NOT NULL,
  min_lat DECIMAL(10,7) NOT NULL,
  max_lat DECIMAL(10,7) NOT NULL,
  min_lng DECIMAL(10,7) NOT NULL,
  max_lng DECIMAL(10,7) NOT NULL,
  status TINYINT NOT NULL DEFAULT 1 COMMENT '1 开放 0 关闭',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_district_code (district_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁街区(色组范围)';

CREATE TABLE IF NOT EXISTS monopoly_shop (
  id BIGINT NOT NULL AUTO_INCREMENT,
  source_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'MERCHANT=mms_merchant POI=roam_poi SEED=仅测试环境种子',
  source_id BIGINT NOT NULL,
  district_id BIGINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'RESTAURANT/CAFE/BAKERY/BAR/BOOKSTORE/STORE/LANDMARK/PARK/LANE',
  tier TINYINT NOT NULL COMMENT '价格档 1..4',
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  cover_url VARCHAR(500) NULL,
  holder_member_id BIGINT NULL COMMENT '当前持有人;NULL=空店',
  level TINYINT NOT NULL DEFAULT 1 COMMENT '1 插旗 2 前哨 3 据点 4 地标旗',
  state VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EMPTY' COMMENT 'EMPTY/HELD/WEATHERED/FADED',
  claimed_at DATETIME NULL,
  protected_until DATETIME NULL COMMENT '圈下后 24h 保护',
  shield_until DATETIME NULL,
  tended_at DATETIME NULL COMMENT '风化时钟:圈下或本人到店',
  faded_at DATETIME NULL,
  faded_holder_member_id BIGINT NULL COMMENT '褪色前的持有人(半价收回资格)',
  reclaim_until DATETIME NULL,
  status TINYINT NOT NULL DEFAULT 1 COMMENT '1 上架 0 下架(店主申请移除等)',
  version INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_shop_source (source_type, source_id),
  KEY idx_monopoly_shop_geo (lat, lng),
  KEY idx_monopoly_shop_holder (holder_member_id, state),
  KEY idx_monopoly_shop_district (district_id, category),
  KEY idx_monopoly_shop_state (state, tended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁店铺(真实地图上的商家/POI)';

CREATE TABLE IF NOT EXISTS monopoly_wallet (
  member_id BIGINT NOT NULL,
  coins BIGINT NOT NULL DEFAULT 0 COMMENT '城币余额,永不为负',
  reputation BIGINT NOT NULL DEFAULT 0 COMMENT '声望',
  title VARCHAR(30) NULL COMMENT '赛季称号',
  show_status TINYINT NOT NULL DEFAULT 1 COMMENT '在地图上显示我的状态;0=打卡匿名',
  version INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id),
  CONSTRAINT chk_monopoly_wallet_coins CHECK (coins >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁钱包(城币 + 声望)';

CREATE TABLE IF NOT EXISTS monopoly_coin_ledger (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  delta BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  reason VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  ref_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ref_id BIGINT NULL,
  ledger_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '幂等键:同一业务事件只记一次',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_ledger_key (ledger_key),
  KEY idx_monopoly_ledger_member (member_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁城币流水(审计,只增不改)';

CREATE TABLE IF NOT EXISTS monopoly_reputation_log (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  delta INT NOT NULL,
  reputation_after BIGINT NOT NULL,
  reason VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  ref_id BIGINT NULL,
  log_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_rep_key (log_key),
  KEY idx_monopoly_rep_member (member_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁声望流水';

CREATE TABLE IF NOT EXISTS monopoly_request (
  member_id BIGINT NOT NULL,
  request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  response_json TEXT NULL COMMENT '首次成功的响应;重放原样返回',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁写接口幂等回执';

CREATE TABLE IF NOT EXISTS monopoly_visit (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  shop_id BIGINT NOT NULL,
  holder_member_id BIGINT NULL COMMENT '打卡时的持有人',
  kind VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'CHECKIN/CLAIM/ARRIVAL',
  visit_no INT NOT NULL DEFAULT 1 COMMENT '该玩家在该店第几次打卡',
  rent_paid INT NOT NULL DEFAULT 0,
  reputation_gain INT NOT NULL DEFAULT 0,
  photo_url VARCHAR(500) NULL,
  anonymous TINYINT NOT NULL DEFAULT 0 COMMENT '打卡时隐藏了状态',
  visit_date DATE NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_visit_daily (member_id, shop_id, kind, visit_date),
  KEY idx_monopoly_visit_shop (shop_id, id),
  KEY idx_monopoly_visit_holder (holder_member_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁打卡/到店记录(同店同类每日一次)';

CREATE TABLE IF NOT EXISTS monopoly_presence (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  shop_id BIGINT NOT NULL,
  kind VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'CLAIM/ARRIVAL',
  status VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN/DONE/EXPIRED',
  started_at DATETIME NOT NULL,
  done_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_monopoly_presence_member (member_id, shop_id, kind, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁停留会话(圈店 60s / 到店 30s)';

CREATE TABLE IF NOT EXISTS monopoly_location_fix (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  shop_id BIGINT NOT NULL,
  shop_lat DECIMAL(10,7) NOT NULL,
  shop_lng DECIMAL(10,7) NOT NULL,
  distance_m INT NULL,
  accuracy_m INT NULL,
  accepted TINYINT NOT NULL,
  reason_code VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  device_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  create_time DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_monopoly_fix_member (member_id, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁位置守卫判定记录(只记店铺坐标,不落玩家原始轨迹)';

CREATE TABLE IF NOT EXISTS monopoly_device_link (
  device_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id BIGINT NOT NULL,
  first_seen DATETIME NOT NULL,
  last_seen DATETIME NOT NULL,
  PRIMARY KEY (device_id, member_id),
  KEY idx_monopoly_device_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁反小号:设备与账号关联';

CREATE TABLE IF NOT EXISTS monopoly_battle (
  id BIGINT NOT NULL AUTO_INCREMENT,
  shop_id BIGINT NOT NULL,
  attacker_type VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'PLAYER/AI',
  attacker_member_id BIGINT NULL,
  defender_member_id BIGINT NOT NULL,
  raised TINYINT NOT NULL DEFAULT 0 COMMENT '加注 ×2',
  stake INT NOT NULL DEFAULT 0 COMMENT '攻方已付押金(销毁)',
  attack_roll INT NOT NULL,
  attack_mod INT NOT NULL DEFAULT 0,
  defend_roll INT NULL,
  defend_mod INT NULL,
  defend_auto TINYINT NOT NULL DEFAULT 0 COMMENT '守方未到场,窗口结束由系统代掷(无加成)',
  status VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN/DEFENDED/TAKEN/VOID(窗口内已易主,押金退回)',
  defend_deadline DATETIME NOT NULL,
  resolved_at DATETIME NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_monopoly_battle_shop (shop_id, status),
  KEY idx_monopoly_battle_open (status, defend_deadline),
  KEY idx_monopoly_battle_ai (attacker_type, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁抢夺(d20)';

CREATE TABLE IF NOT EXISTS monopoly_dice_roll (
  id BIGINT NOT NULL AUTO_INCREMENT,
  purpose VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'ATTACK/DEFEND/DEFEND_AUTO/AI_ATTACK/CHANCE/ROUTE',
  ref_id BIGINT NULL,
  member_id BIGINT NULL,
  sides INT NOT NULL,
  value INT NOT NULL,
  modifier INT NOT NULL DEFAULT 0,
  create_time DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_monopoly_dice_ref (purpose, ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁服务端随机数审计(全部掷骰/抽卡)';

CREATE TABLE IF NOT EXISTS monopoly_buyout_offer (
  id BIGINT NOT NULL AUTO_INCREMENT,
  shop_id BIGINT NOT NULL,
  buyer_member_id BIGINT NOT NULL,
  holder_member_id BIGINT NOT NULL,
  price INT NOT NULL COMMENT '出价=店价值×1.6,发出时从买方扣下(托管)',
  status VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/ACCEPTED/DECLINED/EXPIRED/CANCELLED',
  expires_at DATETIME NOT NULL,
  resolved_at DATETIME NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_monopoly_offer_holder (holder_member_id, status),
  KEY idx_monopoly_offer_buyer (buyer_member_id, status),
  KEY idx_monopoly_offer_shop (shop_id, status),
  KEY idx_monopoly_offer_expiry (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁收购报价(24h 内接受)';

CREATE TABLE IF NOT EXISTS monopoly_deed (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  shop_id BIGINT NOT NULL,
  visit_id BIGINT NOT NULL,
  district_id BIGINT NOT NULL,
  category VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  shop_name VARCHAR(120) NOT NULL,
  photo_url VARCHAR(500) NOT NULL,
  visit_no INT NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_deed_visit (visit_id),
  KEY idx_monopoly_deed_member (member_id, district_id, shop_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁地契(打卡照片)';

CREATE TABLE IF NOT EXISTS monopoly_daily_route (
  member_id BIGINT NOT NULL,
  route_date DATE NOT NULL,
  own_shop_id BIGINT NULL,
  rival_shop_id BIGINT NULL,
  empty_shop_id BIGINT NULL,
  own_done TINYINT NOT NULL DEFAULT 0,
  rival_done TINYINT NOT NULL DEFAULT 0,
  empty_done TINYINT NOT NULL DEFAULT 0,
  bonus_granted TINYINT NOT NULL DEFAULT 0 COMMENT '三家走完多给一次机会卡',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, route_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁今日路线';

CREATE TABLE IF NOT EXISTS monopoly_chance_draw (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL,
  draw_date DATE NOT NULL,
  draw_no INT NOT NULL COMMENT '当日第几次',
  card_code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  reward INT NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_chance_daily (member_id, draw_date, draw_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁机会卡';

CREATE TABLE IF NOT EXISTS monopoly_season (
  id BIGINT NOT NULL AUTO_INCREMENT,
  season_no INT NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  status VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'ACTIVE' COMMENT 'ACTIVE/SETTLED',
  settled_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_monopoly_season_no (season_no),
  KEY idx_monopoly_season_status (status, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁赛季(28 天)';

CREATE TABLE IF NOT EXISTS monopoly_season_result (
  season_id BIGINT NOT NULL,
  member_id BIGINT NOT NULL,
  shops_held INT NOT NULL,
  sets_completed INT NOT NULL,
  reputation_level INT NOT NULL,
  goals_met TINYINT NOT NULL,
  prize_coins INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (season_id, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁赛季结算';

CREATE TABLE IF NOT EXISTS monopoly_city_toll (
  member_id BIGINT NOT NULL,
  week_code CHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'ISO 周,如 2026-W51',
  shops_count INT NOT NULL,
  amount_due INT NOT NULL,
  amount_paid INT NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, week_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='城市大富翁每周城市局过路费(无每日街道过路费)';

-- runner: assert=scalar-true
SELECT COUNT(*) = 19 FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name IN ('monopoly_district','monopoly_shop','monopoly_wallet',
  'monopoly_coin_ledger','monopoly_reputation_log','monopoly_request','monopoly_visit','monopoly_presence',
  'monopoly_location_fix','monopoly_device_link','monopoly_battle','monopoly_dice_roll','monopoly_buyout_offer',
  'monopoly_deed','monopoly_daily_route','monopoly_chance_draw','monopoly_season','monopoly_season_result',
  'monopoly_city_toll');
