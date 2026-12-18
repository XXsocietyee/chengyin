-- be-clubs(bet ③ 俱乐部聚会闭环):俱乐部日历订阅源(ICS)。
-- 每人每个范围(某俱乐部 / 全部俱乐部)一条可撤销的订阅;库里只存 token 的 SHA-256,明文只在订阅/换新时返回一次。
-- 日历内容实时从 cms_activity(俱乐部活动)与 club_event_rsvp 读,不另存排期副本。
-- 前置:DDL 无依赖(不引用任何其它迁移建的对象)。
-- 运行期:新 jar 读日历时还会联表 club_event_rsvp / club_event_photo(同批 club_loop_rsvp 迁移建),两份迁移随同一 jar 落库。
-- 幂等:CREATE TABLE IF NOT EXISTS;不改既有表、不回填;可重复执行。
-- 开关:feature.flag.clubCalendarFeed(sys_config 无此行 = 关),本文件不写 sys_config。
-- 生产落库须走 chengyin-db-migrate 只读预检 + 业主确认;本文件不在任何库上自动执行。
-- 回滚(新 jar 未上线或已回退后执行;已订阅的日历 App 会拿到 404,不影响其它功能):
--   DROP TABLE IF EXISTS club_calendar_feed;

CREATE TABLE IF NOT EXISTS club_calendar_feed (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL COMMENT '订阅人;ICS 只出此人可见的活动',
  club_key BIGINT NOT NULL DEFAULT 0 COMMENT '0=我所有俱乐部 + 我回复过的活动;>0=只这个俱乐部',
  token_hash CHAR(64) CHARACTER SET ascii NOT NULL COMMENT 'SHA-256(token),明文不落库',
  create_time DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  last_fetched_at DATETIME DEFAULT NULL COMMENT '日历 App 最近一次拉取(小时粒度回写)',
  PRIMARY KEY (id),
  UNIQUE KEY uk_club_calendar_feed_token (token_hash),
  UNIQUE KEY uk_club_calendar_feed_scope (member_id, club_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部日历订阅源(可撤销)';

-- runner: assert=scalar-true
SELECT COUNT(*)=1 FROM information_schema.tables
WHERE table_schema=DATABASE() AND table_name='club_calendar_feed';
-- runner: assert=scalar-true
SELECT COUNT(*)=2 FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='club_calendar_feed'
  AND index_name IN ('uk_club_calendar_feed_token','uk_club_calendar_feed_scope') AND seq_in_index=1;
