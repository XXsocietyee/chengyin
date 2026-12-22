-- 俱乐部聚会 · 到场签到 /「亲临现场」印章 / 到场与领队勋章(Bet ③ club loop,feature.flag.clubMeetupCheckin 默认关)。
--
-- 做什么(只加列、加索引、补字典行;不建新表,不改不删既有数据):
--   1) club_lead_checkin 加 method / distance_m 两个可空列。
--      club_lead_checkin(UNIQUE activity_id+member_id)仍是唯一的到场事实;本功能写入时标
--      method='SELF_GPS'(集合点 200 米内,一次性定位)或 'GROUP_CODE'(领队出示的团码)。
--      NULL = 既有 /api/club/lead/arrive 写入的旧行,语义不变。distance_m 只存服务端算出的
--      整数米数;成员坐标不落库,不存轨迹。
--   2) club_lead_checkin 加 (member_id, activity_id) 索引,供按成员数到场次数(勋章)。
--   3) club_lead_state 加 checkin_code_hash / checkin_code_expires_at 两个可空列:
--      团码只存 SHA-256(activityId:code),明文只在领队签发那次响应里返回一次;过期时间=本场签到窗口结束。
--   5) 领队勋章计数用的四个二级索引:club_lead_state(leader_member_id)、
--      club_role_assignment(target_member_id, scope_type, role_code, status)、cms_activity(club_id)、cms_activity(member_id)。
--   4) growth_badge 补 7 行勋章字典(CLUB_INPERSON_* 4 档 / CLUB_LEADER_* 3 档),
--      status='1'(停用):功能开关打开前不上任何人的徽章墙;开功能时由运营改为 '0'。
--      实际发放写 player_badge(UNIQUE member_id+badge_code+source_id,source_type=6 俱乐部,source_id=0)。
--
-- 前置:club_lead_checkin / club_lead_state 来自 migration_club_lead.sql;club_role_assignment 来自 migration_club_role_assignment_20260823.sql;growth_badge 的
--      name_en / statement / unlock_hint / badge_family / unlock_rule_json 等列已在 sql/base_schema_20260818.sql。
-- 落库顺序:可先于新 jar 执行。旧 jar 的 SELECT/INSERT 都是显式列名,不读写新列;新 jar 只在开关打开后读写。
-- 幂等:每条 DDL 先查 information_schema,已存在即跳过;字典行 INSERT ... WHERE NOT EXISTS。可重复执行。
--
-- 回滚(功能确认下线后再执行;先关 feature.flag.clubMeetupCheckin):
--   ALTER TABLE club_lead_checkin DROP INDEX idx_club_lead_checkin_member;
--   ALTER TABLE club_lead_state DROP INDEX idx_club_lead_state_leader;
--   ALTER TABLE club_role_assignment DROP INDEX idx_club_role_assignment_target;
--   ALTER TABLE cms_activity DROP INDEX idx_cms_activity_club, DROP INDEX idx_cms_activity_member;
--   ALTER TABLE club_lead_checkin DROP COLUMN distance_m, DROP COLUMN method;
--   ALTER TABLE club_lead_state DROP COLUMN checkin_code_expires_at, DROP COLUMN checkin_code_hash;
--   DELETE FROM growth_badge WHERE badge_code IN ('CLUB_INPERSON_BRONZE','CLUB_INPERSON_SILVER','CLUB_INPERSON_GOLD',
--     'CLUB_INPERSON_PLATINUM','CLUB_LEADER_BRONZE','CLUB_LEADER_SILVER','CLUB_LEADER_GOLD');
--   已发放的勋章是玩家已获得的事实,默认保留;确需撤回时:
--   DELETE FROM player_badge WHERE source_type = 6 AND source_id = 0 AND badge_code IN (上面 7 个 code);

-- ── 1) club_lead_checkin.method ─────────────────────────────────────────
SET @club_checkin_method_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_checkin' AND column_name = 'method'
);
SET @club_checkin_method_sql = IF(
  @club_checkin_method_exists = 0,
  'ALTER TABLE club_lead_checkin ADD COLUMN method VARCHAR(16) NULL DEFAULT NULL COMMENT ''签到方式:SELF_GPS/GROUP_CODE;NULL=旧集合签到'''
  ,
  'SELECT 1'
);
PREPARE club_checkin_method_stmt FROM @club_checkin_method_sql;
EXECUTE club_checkin_method_stmt;
DEALLOCATE PREPARE club_checkin_method_stmt;

-- ── 1) club_lead_checkin.distance_m ─────────────────────────────────────
SET @club_checkin_distance_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_checkin' AND column_name = 'distance_m'
);
SET @club_checkin_distance_sql = IF(
  @club_checkin_distance_exists = 0,
  'ALTER TABLE club_lead_checkin ADD COLUMN distance_m INT NULL DEFAULT NULL COMMENT ''签到时距集合点米数(服务端计算;不存坐标)'''
  ,
  'SELECT 1'
);
PREPARE club_checkin_distance_stmt FROM @club_checkin_distance_sql;
EXECUTE club_checkin_distance_stmt;
DEALLOCATE PREPARE club_checkin_distance_stmt;

-- ── 2) club_lead_checkin (member_id, activity_id) 索引 ──────────────────
SET @club_checkin_member_idx_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_checkin'
    AND index_name = 'idx_club_lead_checkin_member'
);
SET @club_checkin_member_idx_sql = IF(
  @club_checkin_member_idx_exists = 0,
  'ALTER TABLE club_lead_checkin ADD INDEX idx_club_lead_checkin_member (member_id, activity_id)',
  'SELECT 1'
);
PREPARE club_checkin_member_idx_stmt FROM @club_checkin_member_idx_sql;
EXECUTE club_checkin_member_idx_stmt;
DEALLOCATE PREPARE club_checkin_member_idx_stmt;

-- ── 3) club_lead_state.checkin_code_hash ────────────────────────────────
SET @club_state_code_hash_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_state' AND column_name = 'checkin_code_hash'
);
SET @club_state_code_hash_sql = IF(
  @club_state_code_hash_exists = 0,
  'ALTER TABLE club_lead_state ADD COLUMN checkin_code_hash CHAR(64) NULL DEFAULT NULL COMMENT ''团码 SHA-256(activityId:code);不存明文'''
  ,
  'SELECT 1'
);
PREPARE club_state_code_hash_stmt FROM @club_state_code_hash_sql;
EXECUTE club_state_code_hash_stmt;
DEALLOCATE PREPARE club_state_code_hash_stmt;

-- ── 3) club_lead_state.checkin_code_expires_at ──────────────────────────
SET @club_state_code_exp_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_state' AND column_name = 'checkin_code_expires_at'
);
SET @club_state_code_exp_sql = IF(
  @club_state_code_exp_exists = 0,
  'ALTER TABLE club_lead_state ADD COLUMN checkin_code_expires_at DATETIME NULL DEFAULT NULL COMMENT ''团码失效时间=本场签到窗口结束'''
  ,
  'SELECT 1'
);
PREPARE club_state_code_exp_stmt FROM @club_state_code_exp_sql;
EXECUTE club_state_code_exp_stmt;
DEALLOCATE PREPARE club_state_code_exp_stmt;

-- 领队勋章计数(countLedEvents)从「本人可能领队的场次」出发,不再扫整张 club_lead_checkin;
-- 下面四个索引分别对应领队口径的四个来源(已落 state 的领队 / EVENT_LEAD 委派 / 俱乐部 owner / 活动创建者)。
-- 只加二级索引,在线 DDL(INPLACE, LOCK=NONE),不改数据。

-- ── 5) club_lead_state idx_club_lead_state_leader (leader_member_id):已落 state 的领队
SET @club_lead_state_leader_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'club_lead_state' AND index_name = 'idx_club_lead_state_leader'
);
SET @club_lead_state_leader_sql = IF(
  @club_lead_state_leader_exists = 0,
  'ALTER TABLE club_lead_state ADD INDEX idx_club_lead_state_leader (leader_member_id), ALGORITHM=INPLACE, LOCK=NONE',
  'SELECT 1'
);
PREPARE club_lead_state_leader_stmt FROM @club_lead_state_leader_sql;
EXECUTE club_lead_state_leader_stmt;
DEALLOCATE PREPARE club_lead_state_leader_stmt;

-- ── 5) club_role_assignment idx_club_role_assignment_target (target_member_id, scope_type, role_code, status):按被委派人找 EVENT_LEAD
SET @club_role_assignment_target_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'club_role_assignment' AND index_name = 'idx_club_role_assignment_target'
);
SET @club_role_assignment_target_sql = IF(
  @club_role_assignment_target_exists = 0,
  'ALTER TABLE club_role_assignment ADD INDEX idx_club_role_assignment_target (target_member_id, scope_type, role_code, status), ALGORITHM=INPLACE, LOCK=NONE',
  'SELECT 1'
);
PREPARE club_role_assignment_target_stmt FROM @club_role_assignment_target_sql;
EXECUTE club_role_assignment_target_stmt;
DEALLOCATE PREPARE club_role_assignment_target_stmt;

-- ── 5) cms_activity idx_cms_activity_club (club_id):俱乐部 owner 名下的场次
SET @cms_activity_club_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND index_name = 'idx_cms_activity_club'
);
SET @cms_activity_club_sql = IF(
  @cms_activity_club_exists = 0,
  'ALTER TABLE cms_activity ADD INDEX idx_cms_activity_club (club_id), ALGORITHM=INPLACE, LOCK=NONE',
  'SELECT 1'
);
PREPARE cms_activity_club_stmt FROM @cms_activity_club_sql;
EXECUTE cms_activity_club_stmt;
DEALLOCATE PREPARE cms_activity_club_stmt;

-- ── 5) cms_activity idx_cms_activity_member (member_id):活动创建者
SET @cms_activity_member_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND index_name = 'idx_cms_activity_member'
);
SET @cms_activity_member_sql = IF(
  @cms_activity_member_exists = 0,
  'ALTER TABLE cms_activity ADD INDEX idx_cms_activity_member (member_id), ALGORITHM=INPLACE, LOCK=NONE',
  'SELECT 1'
);
PREPARE cms_activity_member_stmt FROM @cms_activity_member_sql;
EXECUTE cms_activity_member_stmt;
DEALLOCATE PREPARE cms_activity_member_stmt;

-- ── 4) growth_badge 字典(停用态;开功能时运营改 status='0')──────────────
INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_INPERSON_BRONZE', '亲临现场 · 铜章', '到场签到 1 次', 'In person · Bronze', '第一次亲临现场', '',
       '俱乐部活动到场签到满 1 次', '到俱乐部活动集合点 200 米内签到一次',
       'GROWTH', 'CONNECT', 'CLUB_INPERSON', '{"aggregate":"count","threshold":1}', 1, '1', 610, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_INPERSON_BRONZE');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_INPERSON_SILVER', '亲临现场 · 银章', '到场签到 10 次', 'In person · Silver', '十次亲临现场', '',
       '俱乐部活动到场签到满 10 次', '再去几场俱乐部活动并到场签到',
       'GROWTH', 'CONNECT', 'CLUB_INPERSON', '{"aggregate":"count","threshold":10}', 1, '1', 611, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_INPERSON_SILVER');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_INPERSON_GOLD', '亲临现场 · 金章', '到场签到 25 次', 'In person · Gold', '二十五次亲临现场', '',
       '俱乐部活动到场签到满 25 次', '再去几场俱乐部活动并到场签到',
       'GROWTH', 'CONNECT', 'CLUB_INPERSON', '{"aggregate":"count","threshold":25}', 1, '1', 612, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_INPERSON_GOLD');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_INPERSON_PLATINUM', '亲临现场 · 铂金章', '到场签到 50 次', 'In person · Platinum', '五十次亲临现场', '',
       '俱乐部活动到场签到满 50 次', '再去几场俱乐部活动并到场签到',
       'GROWTH', 'CONNECT', 'CLUB_INPERSON', '{"aggregate":"count","threshold":50}', 1, '1', 613, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_INPERSON_PLATINUM');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_LEADER_BRONZE', '领队 · 铜章', '带过 3 场(每场至少 3 人到场签到)', 'Leader · Bronze', '带过三场俱乐部活动', '',
       '担任领队的俱乐部活动满 3 场,每场至少 3 名成员到场签到', '带一场至少 3 人到场签到的活动',
       'GROWTH', 'ORGANIZE', 'CLUB_LEADER', '{"aggregate":"count","threshold":3}', 1, '1', 620, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_LEADER_BRONZE');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_LEADER_SILVER', '领队 · 银章', '带过 10 场(每场至少 3 人到场签到)', 'Leader · Silver', '带过十场俱乐部活动', '',
       '担任领队的俱乐部活动满 10 场,每场至少 3 名成员到场签到', '再带几场至少 3 人到场签到的活动',
       'GROWTH', 'ORGANIZE', 'CLUB_LEADER', '{"aggregate":"count","threshold":10}', 1, '1', 621, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_LEADER_SILVER');

INSERT INTO growth_badge
  (badge_code, badge_name, badge_desc, name_en, statement, icon_url, unlock_rule, unlock_hint,
   asset_type, category, badge_family, unlock_rule_json, rule_version, status, sort_no, club_id, create_time)
SELECT 'CLUB_LEADER_GOLD', '领队 · 金章', '带过 30 场(每场至少 3 人到场签到)', 'Leader · Gold', '带过三十场俱乐部活动', '',
       '担任领队的俱乐部活动满 30 场,每场至少 3 名成员到场签到', '再带几场至少 3 人到场签到的活动',
       'GROWTH', 'ORGANIZE', 'CLUB_LEADER', '{"aggregate":"count","threshold":30}', 1, '1', 622, NULL, NOW()
WHERE NOT EXISTS (SELECT 1 FROM growth_badge WHERE badge_code = 'CLUB_LEADER_GOLD');

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS migration_assertion
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'club_lead_checkin'
  AND ((column_name = 'method' AND data_type = 'varchar' AND character_maximum_length = 16 AND is_nullable = 'YES')
    OR (column_name = 'distance_m' AND data_type = 'int' AND is_nullable = 'YES'));

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS migration_assertion
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'club_lead_checkin'
  AND index_name = 'idx_club_lead_checkin_member' AND seq_in_index = 1 AND column_name = 'member_id';

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS migration_assertion
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'club_lead_state'
  AND ((column_name = 'checkin_code_hash' AND data_type = 'char' AND character_maximum_length = 64 AND is_nullable = 'YES')
    OR (column_name = 'checkin_code_expires_at' AND data_type = 'datetime' AND is_nullable = 'YES'));

-- runner: assert=scalar-true
SELECT COUNT(*) = 7 AS migration_assertion
FROM growth_badge
WHERE badge_code IN ('CLUB_INPERSON_BRONZE', 'CLUB_INPERSON_SILVER', 'CLUB_INPERSON_GOLD', 'CLUB_INPERSON_PLATINUM',
                     'CLUB_LEADER_BRONZE', 'CLUB_LEADER_SILVER', 'CLUB_LEADER_GOLD')
  AND club_id IS NULL;

-- runner: assert=scalar-true
SELECT COUNT(*) = 4 AS migration_assertion
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND seq_in_index = 1
  AND ((table_name = 'club_lead_state' AND index_name = 'idx_club_lead_state_leader' AND column_name = 'leader_member_id')
    OR (table_name = 'club_role_assignment' AND index_name = 'idx_club_role_assignment_target' AND column_name = 'target_member_id')
    OR (table_name = 'cms_activity' AND index_name = 'idx_cms_activity_club' AND column_name = 'club_id')
    OR (table_name = 'cms_activity' AND index_name = 'idx_cms_activity_member' AND column_name = 'member_id'));
