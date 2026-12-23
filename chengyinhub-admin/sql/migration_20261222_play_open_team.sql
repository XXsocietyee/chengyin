-- 一起玩·公开队伍(游戏频道页上能看到还有空位的免费队,点一下加入)。说明见 docs/api/play-open-teams.md。
-- 类别:① 新表 1 张(IF NOT EXISTS)。可重复执行。不改任何既有表;开关沿用 feature.flag.playTogether(play_crew 迁移已种,默认 false)。
-- 一行 = 一支免费队(play_team.owner_type=91)建队时带的游戏(scope)与「公开」开关。本表不存成员 id;
-- 成员、人数、到期仍以 play_team / play_team_member 为真源。被队长移出的人在 play_team_member 里是 status=3(既有状态)。
-- 账号注销时删掉此人当队长的队的行(PlayCrewService.eraseMember,在 AccountDeregistrationServiceImpl.executeOne 里)。
-- 上线前走 chengyin-db-migrate 只读预检 + 用户确认;迁移先于 jar 落库。开关在 #453 年龄门禁上线前必须保持关闭。
-- 回滚(先把开关关掉或确认未开,再撤 jar,最后执行;队伍本身不受影响,只是不再出现在公开列表里):
--   DROP TABLE IF EXISTS play_crew_open;

CREATE TABLE IF NOT EXISTS play_crew_open (
  team_id BIGINT NOT NULL COMMENT 'play_team.id(owner_type=91)',
  scope_kind VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'TOPIC / CITY_GAME',
  scope_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '主题 id / 城市玩法名',
  scope_city CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' COMMENT 'CITY_GAME 的城市代码;没有城市为空串',
  is_open TINYINT NOT NULL DEFAULT 0 COMMENT '1 = 出现在这个游戏的公开队伍列表里',
  updated_ms BIGINT NOT NULL COMMENT '最后一次改开关的时刻,epoch 毫秒',
  PRIMARY KEY (team_id),
  KEY idx_play_crew_open_list (scope_kind, scope_id, scope_city, is_open, team_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='一起玩免费队的游戏与公开开关;不是票务或报名凭证';

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'play_crew_open' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_crew_open'
         AND column_name IN ('team_id','scope_kind','scope_id','scope_city','is_open','updated_ms')) = 6
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_crew_open') = 6
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_crew_open' AND index_name = 'PRIMARY') = 'team_id'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_crew_open' AND index_name = 'idx_play_crew_open_list')
      = 'scope_kind,scope_id,scope_city,is_open,team_id'
  AS assertion_ok;
