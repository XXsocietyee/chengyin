-- 2026-12-22 注销关系清理待续表(account deletion coverage: follows, club membership, points, reports)。
-- 开关 chengyin.deregistration.erase-relations.enabled=true 且 count-only=false 时,注销把本人的关注、俱乐部成员行、
-- 积分流水、时光胶囊删除,已结案举报去掉举报人编号与文字。两种情况当场做不完,在这里记一行,由注销作业后续补完:
--   owned_clubs  本人仍是未关闭俱乐部(club.del_flag=0)的主理人:该俱乐部的成员行保留,等有新主理人或俱乐部关闭;
--   open_reports 本人作为举报人、尚未结案(stage 不是 CLOSED)的举报数:结案后再去掉举报人编号与文字。
-- 只记会员编号和两个计数,不记姓名、俱乐部名或举报内容。两项都为 0 时整行删除。
-- 开关关着(默认)不读不写本表。
--
-- 可重复执行:CREATE TABLE IF NOT EXISTS。
-- 回滚(先把开关关掉或回退读这张表的 jar 再执行;会丢弃待续清单,已注销账号剩下的主理人俱乐部成员行与未结案举报从此不再自动补完):
--   DROP TABLE IF EXISTS account_relation_erasure_followup;
CREATE TABLE IF NOT EXISTS account_relation_erasure_followup (
  member_id BIGINT NOT NULL COMMENT '已注销会员ID',
  owned_clubs INT NOT NULL DEFAULT 0 COMMENT '仍由本人当主理人、未关闭的俱乐部数',
  open_reports INT NOT NULL DEFAULT 0 COMMENT '本人作为举报人、未结案的举报数',
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (member_id),
  KEY idx_account_relation_followup_time (update_time, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='注销关系清理待续(只记编号与计数)';
