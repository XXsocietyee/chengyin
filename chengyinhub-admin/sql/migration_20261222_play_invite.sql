-- 一起玩·邀请(从在场名单邀请一个人一起玩;接受时才建免费队或进活动队)。说明见 docs/api/play-invites.md。
-- 类别:① 新表 1 张(IF NOT EXISTS)。可重复执行。不改任何既有表;开关沿用 feature.flag.playTogether(play_crew 迁移已种,默认 false)。
-- 一条邀请只活 10 分钟;写入时顺手删掉 48 小时前的旧行(每次最多 20 行),不需要定时任务。
-- 账号注销时按 sender_member_id / receiver_member_id 两列删本人相关的全部行(AccountDeregistrationServiceImpl.executeOne)。
-- invite_ref 是随机 22 位公开编号(不是自增序号);request_key = SHA-256(发起人 id + requestId),只用于重试幂等。
-- 上线前走 chengyin-db-migrate 只读预检 + 用户确认;迁移先于 jar 落库。开关在 #453 年龄门禁上线前必须保持关闭。
-- 回滚(先把开关关掉或确认未开,再撤 jar,最后执行;队伍与群聊在 play_team / im_* 里,不受影响):
--   DROP TABLE IF EXISTS play_invite;

CREATE TABLE IF NOT EXISTS play_invite (
  id BIGINT NOT NULL AUTO_INCREMENT COMMENT '内部主键,不出接口',
  invite_ref CHAR(22) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '随机公开编号(base64url 16 字节)',
  request_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA-256(发起人 id + requestId),发送幂等',
  sender_member_id BIGINT NOT NULL COMMENT '发起人 ums_member.id',
  receiver_member_id BIGINT NOT NULL COMMENT '被邀请人 ums_member.id',
  scope_kind VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'TOPIC / EVENT / CITY_GAME',
  scope_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '主题 id / 活动 id / 城市玩法名',
  scope_city CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'CITY_GAME 的城市代码,可空',
  title VARCHAR(100) NOT NULL COMMENT '发出时的游戏名快照',
  state VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SENT / ACCEPTED / DECLINED / CANCELLED;过期按 expires_ms 计算,不落库',
  team_id BIGINT NULL COMMENT '接受后进入的 play_team.id',
  created_ms BIGINT NOT NULL COMMENT '发出时刻,epoch 毫秒',
  expires_ms BIGINT NOT NULL COMMENT '到期时刻 = created_ms + 10 分钟',
  declined_ms BIGINT NULL COMMENT '被拒时刻;发起人 24 小时内不能再邀请同一人',
  closed_ms BIGINT NULL COMMENT '接受 / 取消时刻',
  PRIMARY KEY (id),
  UNIQUE KEY uk_play_invite_ref (invite_ref),
  UNIQUE KEY uk_play_invite_request (request_key),
  KEY idx_play_invite_sender (sender_member_id, receiver_member_id, created_ms),
  KEY idx_play_invite_receiver (receiver_member_id, sender_member_id, expires_ms),
  KEY idx_play_invite_created (created_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='一起玩邀请,10 分钟有效,48 小时后删除;不是票务或报名凭证';

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'play_invite' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_invite'
         AND column_name IN ('id','invite_ref','request_key','sender_member_id','receiver_member_id','scope_kind',
                             'scope_id','scope_city','title','state','team_id','created_ms','expires_ms',
                             'declined_ms','closed_ms')) = 15
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'play_invite') = 15
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_invite' AND index_name = 'uk_play_invite_ref'
         AND non_unique = 0) = 'invite_ref'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_invite' AND index_name = 'uk_play_invite_request'
         AND non_unique = 0) = 'request_key'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'play_invite' AND index_name = 'idx_play_invite_receiver')
      = 'receiver_member_id,sender_member_id,expires_ms'
  AS assertion_ok;
