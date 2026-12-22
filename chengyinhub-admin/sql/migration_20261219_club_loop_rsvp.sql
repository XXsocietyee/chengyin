-- be-clubs(bet ③ 俱乐部聚会闭环):活动回复(我去/感兴趣/下次吧)、分享链接落地页、活动后照片墙。
-- 对象:俱乐部活动 = cms_activity 中 club_id 非空的行(系列场次经 club_event_occurrence 关联,不改动)。
-- 回复只是意向,不是报名/票/席位;付费与名额真源仍是 cms_registration / oms_ticket / club_event_waitlist。
-- 照片墙不建审核队列:照片引用 app_media_asset(既有上传 + 媒体审核 audit_task),只有 APPROVED 才公开。
-- 前置:cms_activity、club、app_media_asset 已存在(base_schema_20260818 / migration_20261012_app_media_asset)。
-- 幂等:三张新表均 CREATE TABLE IF NOT EXISTS;不改任何既有表、不回填数据;可重复执行。
-- 开关:feature.flag.clubRsvp(sys_config 无此行 = 关),本文件不写 sys_config。
-- 来宾(免登录)回复另有开关 feature.flag.clubGuestReply(无此行 = 关),且要求 chengyin.pii.key 已配置:
--   联系方式只存 PiiCryptoService 密文(guest_contact_enc),guest_key 为盲索引;活动结束 30 天后由留存任务清空来宾资料、保留人数。
-- 生产落库须走 chengyin-db-migrate 只读预检 + 业主确认;本文件不在任何库上自动执行。
-- 回滚(仅在新 jar 未上线或已回退后执行;会丢弃回复、分享链接与照片墙引用,媒体文件本身不受影响):
--   DROP TABLE IF EXISTS club_event_photo;
--   DROP TABLE IF EXISTS club_event_share_link;
--   DROP TABLE IF EXISTS club_event_rsvp;

CREATE TABLE IF NOT EXISTS club_event_rsvp (
  id BIGINT NOT NULL AUTO_INCREMENT,
  activity_id BIGINT NOT NULL COMMENT 'cms_activity.id(俱乐部活动)',
  club_id BIGINT NOT NULL COMMENT '冗余 cms_activity.club_id,写入时由服务端读出',
  member_id BIGINT DEFAULT NULL COMMENT '登录回复=会员ID;链接免登录回复为 NULL',
  response VARCHAR(16) CHARACTER SET ascii NOT NULL COMMENT 'GOING/INTERESTED/CANT',
  source VARCHAR(8) CHARACTER SET ascii NOT NULL DEFAULT 'APP' COMMENT 'APP=登录回复 LINK=分享链接免登录回复',
  share_link_id BIGINT DEFAULT NULL COMMENT '经哪条分享链接回复(仅统计,不发奖励)',
  guest_name VARCHAR(32) DEFAULT NULL COMMENT '免登录回复的称呼(机审后入库)',
  guest_contact_type VARCHAR(8) CHARACTER SET ascii DEFAULT NULL COMMENT 'PHONE/EMAIL',
  guest_contact_enc VARCHAR(512) CHARACTER SET ascii DEFAULT NULL COMMENT 'PiiCryptoService 密文(v1:…),只用于本场变动通知;明文不落库',
  guest_key CHAR(64) CHARACTER SET ascii DEFAULT NULL COMMENT 'PiiCryptoService.blindIndex(类型:规范化联系方式),同场同人唯一',
  guest_erased_at DATETIME DEFAULT NULL COMMENT '活动结束 30 天后清空来宾称呼/联系方式/盲索引的时间;行与回复保留(人数不变)',
  version INT NOT NULL DEFAULT 0,
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_club_event_rsvp_member (activity_id, member_id),
  UNIQUE KEY uk_club_event_rsvp_guest (activity_id, guest_key),
  KEY idx_club_event_rsvp_list (activity_id, response, update_time, id),
  KEY idx_club_event_rsvp_mine (member_id, update_time),
  CONSTRAINT chk_club_event_rsvp_response CHECK (response IN ('GOING','INTERESTED','CANT')),
  CONSTRAINT chk_club_event_rsvp_source CHECK (source IN ('APP','LINK')),
  CONSTRAINT chk_club_event_rsvp_identity CHECK
    ((member_id IS NOT NULL AND guest_key IS NULL)
     OR (member_id IS NULL AND (guest_key IS NOT NULL OR guest_erased_at IS NOT NULL)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部活动回复(意向,非报名)';

CREATE TABLE IF NOT EXISTS club_event_share_link (
  id BIGINT NOT NULL AUTO_INCREMENT,
  activity_id BIGINT NOT NULL,
  token VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '128 位随机 base64url,链接即凭据',
  created_by_member_id BIGINT NOT NULL,
  create_time DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_club_event_share_token (token),
  UNIQUE KEY uk_club_event_share_owner (activity_id, created_by_member_id),
  KEY idx_club_event_share_creator (created_by_member_id) COMMENT '注销按创建人删除'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部活动分享链接(免登录落地页)';

CREATE TABLE IF NOT EXISTS club_event_photo (
  id BIGINT NOT NULL AUTO_INCREMENT,
  activity_id BIGINT NOT NULL,
  club_id BIGINT NOT NULL,
  member_id BIGINT NOT NULL COMMENT '上传者,必须是 media_asset 的所有者',
  media_asset_id BIGINT NOT NULL COMMENT 'app_media_asset.id;公开前必须 review_state=APPROVED',
  state VARCHAR(12) CHARACTER SET ascii NOT NULL DEFAULT 'VISIBLE' COMMENT 'VISIBLE/HIDDEN(主理人隐藏)/DELETED(本人删除)',
  hidden_by_member_id BIGINT DEFAULT NULL,
  create_time DATETIME NOT NULL,
  update_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_club_event_photo_media (media_asset_id),
  KEY idx_club_event_photo_wall (activity_id, state, id),
  KEY idx_club_event_photo_member (member_id, activity_id),
  KEY idx_club_event_photo_hider (hidden_by_member_id) COMMENT '注销时清空隐藏人',
  CONSTRAINT chk_club_event_photo_state CHECK (state IN ('VISIBLE','HIDDEN','DELETED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='俱乐部活动照片墙(引用已审核媒体)';

-- runner: assert=scalar-true
SELECT COUNT(*)=3 FROM information_schema.tables
WHERE table_schema=DATABASE() AND table_name IN ('club_event_rsvp','club_event_share_link','club_event_photo');
-- runner: assert=scalar-true
SELECT COUNT(*)=2 FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='club_event_rsvp'
  AND index_name IN ('uk_club_event_rsvp_member','uk_club_event_rsvp_guest') AND seq_in_index=1;
-- runner: assert=scalar-true
SELECT COUNT(*)=1 FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='club_event_share_link' AND index_name='uk_club_event_share_token';
