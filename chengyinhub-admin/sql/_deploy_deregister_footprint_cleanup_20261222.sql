-- 已完成注销账号的存量足迹一次性清理(2026-12-22)。
--
-- ★★★ 未经负责人批准不得在生产执行。只在 CI 的一次性测试库里跑过,从未连接过任何共享库或生产库;它不是 migration,不进发布迁移清单。★★★
-- 默认只读:@owner_approved = 0 时只输出每张表的剩余行数,不改任何数据。
-- 负责人看过行数并书面批准、且目标库已有可恢复备份之后,才把下面这一行改成 1 再执行一次。
SET @owner_approved = 0;
--
-- 范围:只处理 account_deregistration.status='COMPLETED' 且会员行已注销(del_flag=2)或已不存在的账号;
--   冷静期中、已撤销、执行失败的账号都不在内。
-- 规则与 AccountFootprintEraser(新注销账号在注销事务内执行的那一套)逐条相同:
--   只属于本人的行删除;队伍成绩、到场、结算、退款取证要用的行保留,只清坐标、照片和文字;资金流水不动。
-- 可重复执行:每一步只碰仍有残留的行;第二次执行所有计数应为 0。当前库没有的表自动跳过。
-- 不可回滚:删除与清空没有反向脚本,只能从备份恢复。
-- 执行:用 mysql 客户端在一个会话里整份执行(依赖会话变量与 PREPARE)。每步单独提交,请在低峰执行:
--   play_attempt_log、cms_registration_scan 等表没有会员索引,会全表扫描并短暂持锁。
-- 顺序:先发布带 AccountFootprintEraser 的版本,再执行本脚本,避免两者之间完成注销的账号漏掉。
-- ★ 照片文件:必须先执行 migration_20261222_account_media_erasure.sql。脚本会先把这些账号的文件地址写进删除队列再清行;
--   如果在建表之前清行,这些地址就永久丢失,对象存储里的文件再也找不到、删不掉。所以没有队列表时本脚本拒绝清理(只读)。
--   本脚本只排队,不删文件;文件由 accountMediaErasureTask 在开关打开后删除。

SET @done_members = '(SELECT member_id FROM (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id WHERE d.status = ''COMPLETED'' AND (m.id IS NULL OR m.del_flag = 2)) AS done_members)';

-- ==================== 第一部分:只读计数(始终执行) ====================

SELECT COUNT(*) AS completed_deregistrations FROM account_deregistration WHERE status = 'COMPLETED';

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('ums_member')) = 1,
  REPLACE('SELECT ''ums_member (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM ums_member WHERE id IN @D AND (app_open_id IS NOT NULL OR wx_open_id IS NOT NULL OR union_id IS NOT NULL OR apple_id IS NOT NULL OR login_ip IS NOT NULL OR login_time IS NOT NULL OR area_id IS NOT NULL OR birthday IS NOT NULL OR NOT (sex <=> 0))', '@D', @done_members),
  'SELECT ''ums_member (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- hero_bg 由 migration_20261217_member_hero_bg.sql 加列;库里还没有这一列时跳过。
SET @step = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'ums_member' AND column_name = 'hero_bg') = 1,
  REPLACE('SELECT ''ums_member.hero_bg (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM ums_member WHERE id IN @D AND hero_bg IS NOT NULL', '@D', @done_members),
  'SELECT ''ums_member.hero_bg (当前库无此列)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('merchant_lead')) = 1,
  REPLACE('SELECT ''merchant_lead (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM merchant_lead WHERE member_id IN @D AND (longitude IS NOT NULL OR latitude IS NOT NULL)', '@D', @done_members),
  'SELECT ''merchant_lead (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_visited_poi')) = 1,
  REPLACE('SELECT ''member_visited_poi'' AS item, COUNT(*) AS leftover_rows FROM member_visited_poi WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''member_visited_poi (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_fog_tile')) = 1,
  REPLACE('SELECT ''roam_fog_tile'' AS item, COUNT(*) AS leftover_rows FROM roam_fog_tile WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_fog_tile (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_found')) = 1,
  REPLACE('SELECT ''roam_poi_found'' AS item, COUNT(*) AS leftover_rows FROM roam_poi_found WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_poi_found (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_shop_visit')) = 1,
  REPLACE('SELECT ''roam_shop_visit'' AS item, COUNT(*) AS leftover_rows FROM roam_shop_visit WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_shop_visit (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_session_record_archive')) = 1,
  REPLACE('SELECT ''roam_session_record_archive'' AS item, COUNT(*) AS leftover_rows FROM roam_session_record_archive WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_session_record_archive (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_share_snapshot')) = 1,
  REPLACE('SELECT ''roam_share_snapshot'' AS item, COUNT(*) AS leftover_rows FROM roam_share_snapshot WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_share_snapshot (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_session')) = 1,
  REPLACE('SELECT ''roam_session'' AS item, COUNT(*) AS leftover_rows FROM roam_session WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_session (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_reward_log')) = 1,
  REPLACE('SELECT ''roam_poi_reward_log'' AS item, COUNT(*) AS leftover_rows FROM roam_poi_reward_log WHERE member_id IN @D AND COALESCE(coupon_id, 0) = 0', '@D', @done_members),
  'SELECT ''roam_poi_reward_log (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_badge_delivery')) = 1,
  REPLACE('SELECT ''roam_badge_delivery'' AS item, COUNT(*) AS leftover_rows FROM roam_badge_delivery WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_badge_delivery (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_badge')) = 1,
  REPLACE('SELECT ''player_badge'' AS item, COUNT(*) AS leftover_rows FROM player_badge WHERE member_id IN @D AND COALESCE(source_type, 0) <> 2', '@D', @done_members),
  'SELECT ''player_badge (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_stamp_exchange')) = 1,
  REPLACE('SELECT ''roam_stamp_exchange'' AS item, COUNT(*) AS leftover_rows FROM roam_stamp_exchange WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_stamp_exchange (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_stamp')) = 1,
  REPLACE('SELECT ''roam_stamp'' AS item, COUNT(*) AS leftover_rows FROM roam_stamp WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''roam_stamp (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('track_draft')) = 1,
  REPLACE('SELECT ''track_draft'' AS item, COUNT(*) AS leftover_rows FROM track_draft WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''track_draft (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('tms_browse_record')) = 1,
  REPLACE('SELECT ''tms_browse_record'' AS item, COUNT(*) AS leftover_rows FROM tms_browse_record WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''tms_browse_record (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('biz_event_log')) = 1,
  REPLACE('SELECT ''biz_event_log'' AS item, COUNT(*) AS leftover_rows FROM biz_event_log WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''biz_event_log (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_arrive_guard_log')) = 1,
  REPLACE('SELECT ''play_arrive_guard_log'' AS item, COUNT(*) AS leftover_rows FROM play_arrive_guard_log WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_arrive_guard_log (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_attempt_log')) = 1,
  REPLACE('SELECT ''play_attempt_log'' AS item, COUNT(*) AS leftover_rows FROM play_attempt_log WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_attempt_log (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_run_session')) = 1,
  REPLACE('SELECT ''player_run_session'' AS item, COUNT(*) AS leftover_rows FROM player_run_session WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''player_run_session (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_run_start_mode')) = 1,
  REPLACE('SELECT ''play_run_start_mode'' AS item, COUNT(*) AS leftover_rows FROM play_run_start_mode WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_run_start_mode (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_note')) = 1,
  REPLACE('SELECT ''play_note'' AS item, COUNT(*) AS leftover_rows FROM play_note WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_note (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('xmas_tree_line')) = 1,
  REPLACE('SELECT ''xmas_tree_line'' AS item, COUNT(*) AS leftover_rows FROM xmas_tree_line WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''xmas_tree_line (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_run_feedback')) = 1,
  REPLACE('SELECT ''play_run_feedback'' AS item, COUNT(*) AS leftover_rows FROM play_run_feedback WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_run_feedback (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_object_card')) = 1,
  REPLACE('SELECT ''player_object_card'' AS item, COUNT(*) AS leftover_rows FROM player_object_card WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''player_object_card (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_topic_tag')) = 1,
  REPLACE('SELECT ''player_topic_tag'' AS item, COUNT(*) AS leftover_rows FROM player_topic_tag WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''player_topic_tag (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_interest_profile')) = 1,
  REPLACE('SELECT ''member_interest_profile'' AS item, COUNT(*) AS leftover_rows FROM member_interest_profile WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''member_interest_profile (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('recommendation_score_daily')) = 1,
  REPLACE('SELECT ''recommendation_score_daily'' AS item, COUNT(*) AS leftover_rows FROM recommendation_score_daily WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''recommendation_score_daily (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_analytics_preference')) = 1,
  REPLACE('SELECT ''member_analytics_preference'' AS item, COUNT(*) AS leftover_rows FROM member_analytics_preference WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''member_analytics_preference (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('content_draft')) = 1,
  REPLACE('SELECT ''content_draft'' AS item, COUNT(*) AS leftover_rows FROM content_draft WHERE owner_member_id IN @D', '@D', @done_members),
  'SELECT ''content_draft (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('photo_check_intent')) = 1,
  REPLACE('SELECT ''photo_check_intent'' AS item, COUNT(*) AS leftover_rows FROM photo_check_intent WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''photo_check_intent (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_collectible')) = 1,
  REPLACE('SELECT ''member_collectible'' AS item, COUNT(*) AS leftover_rows FROM member_collectible WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''member_collectible (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 俱乐部聚会(club_loop):回复、分享链接、本人照片墙引用、日历订阅整行删除;照片文件经 app_media_asset 排队。
SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_rsvp')) = 1,
  REPLACE('SELECT ''club_event_rsvp'' AS item, COUNT(*) AS leftover_rows FROM club_event_rsvp WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''club_event_rsvp (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_share_link')) = 1,
  REPLACE('SELECT ''club_event_share_link'' AS item, COUNT(*) AS leftover_rows FROM club_event_share_link WHERE created_by_member_id IN @D', '@D', @done_members),
  'SELECT ''club_event_share_link (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_photo')) = 1,
  REPLACE('SELECT ''club_event_photo'' AS item, COUNT(*) AS leftover_rows FROM club_event_photo WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''club_event_photo (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_calendar_feed')) = 1,
  REPLACE('SELECT ''club_calendar_feed'' AS item, COUNT(*) AS leftover_rows FROM club_calendar_feed WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''club_calendar_feed (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_presence_choice')) = 1,
  REPLACE('SELECT ''play_presence_choice'' AS item, COUNT(*) AS leftover_rows FROM play_presence_choice WHERE member_id IN @D', '@D', @done_members),
  'SELECT ''play_presence_choice (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_invite')) = 1,
  REPLACE('SELECT ''play_invite'' AS item, COUNT(*) AS leftover_rows FROM play_invite WHERE sender_member_id IN @D OR receiver_member_id IN @D', '@D', @done_members),
  'SELECT ''play_invite (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_crew_open','play_team')) = 2,
  REPLACE('SELECT ''play_crew_open'' AS item, COUNT(*) AS leftover_rows FROM play_crew_open WHERE team_id IN (SELECT t.id FROM play_team t WHERE t.owner_type = 91 AND t.leader_member_id IN @D)', '@D', @done_members),
  'SELECT ''play_crew_open (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('topic_route_action','topic_route_session')) = 2,
  REPLACE('SELECT ''topic_route_action'' AS item, COUNT(*) AS leftover_rows FROM topic_route_action WHERE session_id IN (SELECT s.id FROM topic_route_session s WHERE s.member_id IN @D)', '@D', @done_members),
  'SELECT ''topic_route_action (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_node_progress','cms_registration','cms_registration_seat_invitation','gift_entitlement','play_team','play_team_member')) = 6,
  REPLACE('SELECT ''player_node_progress'' AS item, COUNT(*) AS leftover_rows FROM player_node_progress WHERE member_id IN @D AND activity_id = 0 AND NOT EXISTS (SELECT 1 FROM cms_registration r WHERE r.member_id = player_node_progress.member_id AND (r.topic_id = player_node_progress.topic_id OR (r.owner_type = 1 AND r.owner_id = player_node_progress.topic_id))) AND NOT EXISTS (SELECT 1 FROM cms_registration_seat_invitation i WHERE i.invitee_member_id = player_node_progress.member_id AND i.topic_id = player_node_progress.topic_id) AND NOT EXISTS (SELECT 1 FROM gift_entitlement g WHERE g.claimed_member_id = player_node_progress.member_id) AND NOT EXISTS (SELECT 1 FROM play_team_member tm JOIN play_team t ON t.id = tm.team_id WHERE tm.member_id = player_node_progress.member_id AND t.owner_type = 1 AND t.owner_id = player_node_progress.topic_id)', '@D', @done_members),
  'SELECT ''player_node_progress (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_node_progress')) = 1,
  REPLACE('SELECT ''player_node_progress (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM player_node_progress WHERE member_id IN @D AND (longitude IS NOT NULL OR latitude IS NOT NULL OR pic_url IS NOT NULL OR visit_method IS NOT NULL OR visit_time IS NOT NULL)', '@D', @done_members),
  'SELECT ''player_node_progress (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('topic_route_session')) = 1,
  REPLACE('SELECT ''topic_route_session (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM topic_route_session WHERE member_id IN @D AND (JSON_LENGTH(state_json) > 0 OR current_node_id IS NOT NULL OR recommended_node_id IS NOT NULL)', '@D', @done_members),
  'SELECT ''topic_route_session (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('orient_task_attempt')) = 1,
  REPLACE('SELECT ''orient_task_attempt (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM orient_task_attempt WHERE member_id IN @D AND (status = 0 OR pic_url IS NOT NULL OR report_coord_sys IS NOT NULL OR wgs84_lng IS NOT NULL OR wgs84_lat IS NOT NULL OR distance_m IS NOT NULL)', '@D', @done_members),
  'SELECT ''orient_task_attempt (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('game_task_submission')) = 1,
  REPLACE('SELECT ''game_task_submission (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM game_task_submission WHERE member_id IN @D AND (JSON_LENGTH(evidence_json) > 0)', '@D', @done_members),
  'SELECT ''game_task_submission (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_registration_scan','cms_registration')) = 2,
  REPLACE('SELECT ''cms_registration_scan (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM cms_registration_scan WHERE registration_id IN (SELECT r.id FROM cms_registration r WHERE r.member_id IN @D) AND (question_answer IS NOT NULL OR feedback_text IS NOT NULL OR name IS NOT NULL OR address IS NOT NULL OR latitude IS NOT NULL OR longitude IS NOT NULL)', '@D', @done_members),
  'SELECT ''cms_registration_scan (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_reward_log')) = 1,
  REPLACE('SELECT ''roam_poi_reward_log (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM roam_poi_reward_log WHERE member_id IN @D AND (trigger_lat IS NOT NULL OR trigger_lng IS NOT NULL OR photo_url IS NOT NULL OR submitted_answer IS NOT NULL)', '@D', @done_members),
  'SELECT ''roam_poi_reward_log (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('event_arrival_verification')) = 1,
  REPLACE('SELECT ''event_arrival_verification (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM event_arrival_verification WHERE member_id IN @D AND (distance_m IS NOT NULL OR accuracy_bucket IS NOT NULL)', '@D', @done_members),
  'SELECT ''event_arrival_verification (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('circle_explore_record')) = 1,
  REPLACE('SELECT ''circle_explore_record (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM circle_explore_record WHERE member_id IN @D AND (note IS NOT NULL)', '@D', @done_members),
  'SELECT ''circle_explore_record (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_hangout')) = 1,
  REPLACE('SELECT ''roam_hangout (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM roam_hangout WHERE member_id IN @D AND (latitude <> 0 OR longitude <> 0 OR address_name IS NOT NULL OR description IS NOT NULL OR cover_url IS NOT NULL OR start_at IS NOT NULL)', '@D', @done_members),
  'SELECT ''roam_hangout (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('ums_creative_square')) = 1,
  REPLACE('SELECT ''ums_creative_square (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM ums_creative_square WHERE member_id IN @D AND (address IS NOT NULL OR longitude IS NOT NULL OR latitude IS NOT NULL OR route_preview_img IS NOT NULL)', '@D', @done_members),
  'SELECT ''ums_creative_square (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('merchant_customer_profile')) = 1,
  REPLACE('SELECT ''merchant_customer_profile (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM merchant_customer_profile WHERE member_id IN @D AND (COALESCE(member_nickname, '''') <> ''已注销用户'' OR member_phone IS NOT NULL OR city_code IS NOT NULL)', '@D', @done_members),
  'SELECT ''merchant_customer_profile (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_registration_seat_invitation')) = 1,
  REPLACE('SELECT ''cms_registration_seat_invitation (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM cms_registration_seat_invitation WHERE invitee_member_id IN @D AND (recipient_name IS NOT NULL OR recipient_phone_hash IS NOT NULL OR recipient_phone_masked IS NOT NULL)', '@D', @done_members),
  'SELECT ''cms_registration_seat_invitation (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_support_ticket')) = 1,
  REPLACE('SELECT ''cms_support_ticket (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM cms_support_ticket WHERE member_id IN @D AND (source_ip IS NOT NULL OR (status = 2 AND contact <> ''''))', '@D', @done_members),
  'SELECT ''cms_support_ticket (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('fund_action_preflight')) = 1,
  REPLACE('SELECT ''fund_action_preflight (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM fund_action_preflight WHERE member_id IN @D AND (context_where IS NOT NULL OR context_device IS NOT NULL)', '@D', @done_members),
  'SELECT ''fund_action_preflight (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_growth')) = 1,
  REPLACE('SELECT ''player_growth (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM player_growth WHERE member_id IN @D AND (last_checkin_date IS NOT NULL)', '@D', @done_members),
  'SELECT ''player_growth (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 别人的照片被已注销账号隐藏过:行保留、仍隐藏,只清隐藏人。
SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_photo')) = 1,
  REPLACE('SELECT ''club_event_photo.hidden_by_member_id (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM club_event_photo WHERE hidden_by_member_id IN @D', '@D', @done_members),
  'SELECT ''club_event_photo (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- club_lead_checkin:到场行保留给领队与结算,只清签到距离;distance_m 由 migration_20261219_club_loop_checkin.sql 加,没有这一列时跳过。
SET @step = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'club_lead_checkin' AND column_name = 'distance_m') = 1,
  REPLACE('SELECT ''club_lead_checkin.distance_m (保留行,清字段)'' AS item, COUNT(*) AS leftover_rows FROM club_lead_checkin WHERE member_id IN @D AND distance_m IS NOT NULL', '@D', @done_members),
  'SELECT ''club_lead_checkin.distance_m (当前库无此列)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('account_media_erasure','app_media_asset')) = 2,
  REPLACE('SELECT ''app_media_asset (待排队的上传文件)'' AS item, COUNT(*) AS leftover_rows FROM app_media_asset a WHERE a.member_id IN @D AND a.owner_type = ''APP'' AND a.storage_type = ''OSS'' AND NOT EXISTS (SELECT 1 FROM account_media_erasure q WHERE q.object_key = a.object_key AND q.member_id = a.member_id)', '@D', @done_members),
  'SELECT ''app_media_asset (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('community_post_media')) = 1,
  REPLACE('SELECT ''community_post_media 未挂帖 (先排队,再匿名化)'' AS item, COUNT(*) AS leftover_rows FROM community_post_media WHERE owner_member_id IN @D AND post_id IS NULL AND retention_state IN (''ACTIVE'',''ORPHANED'')', '@D', @done_members),
  'SELECT ''community_post_media (当前库无所需表)'' AS item, 0 AS leftover_rows');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 帖文媒体由广场擦除任务按各自的到期时间删除,本脚本只报数、不改这些行;这一项不为 0 不代表清理失败。
SET @step = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('community_post_media')) = 1,
  REPLACE('SELECT ''community_post_media 帖文媒体 (只计数,等广场任务)'' AS item, COUNT(*) AS waiting_rows, MIN(delete_after) AS earliest_due, MAX(delete_after) AS latest_due FROM community_post_media WHERE owner_member_id IN @D AND post_id IS NOT NULL AND retention_state <> ''DELETED''', '@D', @done_members),
  'SELECT ''community_post_media (当前库无所需表)'' AS item, 0 AS waiting_rows, NULL AS earliest_due, NULL AS latest_due');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- ==================== 第二部分之前:照片文件地址先进队列(仅 @owner_approved = 1 时执行) ====================
-- 行一清,对象存储里的文件就再也找不到了,所以必须排在所有清理之前。来源与 AccountMediaErasureService.SOURCES 相同(另加未挂帖的广场媒体),
-- 认地址的规则与 FileAddresses 相同;这里只排队,能不能删由定时任务逐个证明归属和无人使用后决定。
-- 队列表不存在时强制退回只读:继续清理会永久丢失这些地址。

SELECT IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name = 'account_media_erasure') = 0,
  'BLOCKED: 先执行 migration_20261222_account_media_erasure.sql;本次未改任何数据', 'ok') AS photo_queue_check;
SET @owner_approved = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name = 'account_media_erasure') = 0, 0, @owner_approved);

-- 一格里可能有多个地址:按出现次数逐个取出,最多 1000 个。
SET @digits = '(SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9)';
SET @numbers = CONCAT('(SELECT a.d + 10 * b.d + 100 * c.d + 1 AS n FROM ', @digits, ' a, ', @digits, ' b, ', @digits, ' c)');
SET @queue_files = REPLACE('INSERT INTO account_media_erasure(member_id, object_key, source, state, attempt_count, next_attempt_at, create_time, update_time) SELECT DISTINCT found.member_id, found.object_key, ''@SOURCE'', ''PENDING'', 0, NOW(), NOW(), NOW() FROM (SELECT v.member_id, REGEXP_SUBSTR(v.val, ''(/profile/)?upload/([0-9a-f]{32}[.][a-z0-9]{1,10}|[A-Za-z0-9_./-]*[.][A-Za-z0-9]{1,10})'', 1, n.n, ''c'') AS object_key FROM (@VALUES) v JOIN @N n ON n.n <= (CHAR_LENGTH(v.val) - CHAR_LENGTH(REPLACE(v.val, ''upload/'', ''''))) / 7 UNION ALL SELECT v.member_id, a.object_key FROM (@VALUES) v JOIN @N n ON n.n <= (CHAR_LENGTH(v.val) - CHAR_LENGTH(REPLACE(v.val, ''media-asset:'', ''''))) / 12 JOIN app_media_asset a ON a.id = CAST(SUBSTRING(REGEXP_SUBSTR(v.val, ''media-asset:[1-9][0-9]{0,17}'', 1, n.n, ''c''), 13) AS UNSIGNED)) found WHERE found.object_key IS NOT NULL AND CHAR_LENGTH(found.object_key) <= 255 ON DUPLICATE KEY UPDATE id = account_media_erasure.id', '@N', @numbers);
SET @file_values = 'SELECT @OWNER AS member_id, REPLACE(REPLACE(REPLACE(CAST(t.@COLUMN AS CHAR), CONCAT(CHAR(92 USING utf8mb4), ''/''), ''/''), ''%2F'', ''/''), ''%2f'', ''/'') AS val FROM @TABLE t @VIA WHERE @OWNER IN @D AND t.@COLUMN IS NOT NULL';

-- 照片来源: ums_member.avatar
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_member','avatar'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_member.avatar'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'avatar'), '@TABLE', 'ums_member'), '@VIA', ''), '@OWNER', 't.id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: ums_member.hero_bg
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_member','hero_bg'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_member.hero_bg'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'hero_bg'), '@TABLE', 'ums_member'), '@VIA', ''), '@OWNER', 't.id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: ums_member.case_pics
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_member','case_pics'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_member.case_pics'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'case_pics'), '@TABLE', 'ums_member'), '@VIA', ''), '@OWNER', 't.id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: ums_member.wechat
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_member','wechat'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_member.wechat'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'wechat'), '@TABLE', 'ums_member'), '@VIA', ''), '@OWNER', 't.id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: ums_member_profile_version.avatar_ref
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_member_profile_version','avatar_ref'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_member_profile_version.avatar_ref'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'avatar_ref'), '@TABLE', 'ums_member_profile_version'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: roam_stamp.pic_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('roam_stamp','pic_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'roam_stamp.pic_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'pic_url'), '@TABLE', 'roam_stamp'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: roam_poi_reward_log.photo_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('roam_poi_reward_log','photo_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'roam_poi_reward_log.photo_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'photo_url'), '@TABLE', 'roam_poi_reward_log'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: roam_share_snapshot.snapshot_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('roam_share_snapshot','snapshot_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'roam_share_snapshot.snapshot_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'snapshot_json'), '@TABLE', 'roam_share_snapshot'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: track_draft.raw_oss_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('track_draft','raw_oss_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'track_draft.raw_oss_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'raw_oss_url'), '@TABLE', 'track_draft'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: play_attempt_log.result_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('play_attempt_log','result_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'play_attempt_log.result_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'result_json'), '@TABLE', 'play_attempt_log'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: play_note.content
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('play_note','content'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'play_note.content'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'content'), '@TABLE', 'play_note'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: play_run_feedback.content
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('play_run_feedback','content'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'play_run_feedback.content'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'content'), '@TABLE', 'play_run_feedback'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: player_object_card.source_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('player_object_card','source_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'player_object_card.source_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'source_url'), '@TABLE', 'player_object_card'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: player_object_card.cutout_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('player_object_card','cutout_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'player_object_card.cutout_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'cutout_url'), '@TABLE', 'player_object_card'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: player_object_card.model_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('player_object_card','model_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'player_object_card.model_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'model_url'), '@TABLE', 'player_object_card'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: member_collectible.content
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('member_collectible','content'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'member_collectible.content'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'content'), '@TABLE', 'member_collectible'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: content_draft.payload_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('content_draft','payload_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'content_draft.payload_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'payload_json'), '@TABLE', 'content_draft'), '@VIA', ''), '@OWNER', 't.owner_member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: photo_check_intent.image_reference
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('photo_check_intent','image_reference'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'photo_check_intent.image_reference'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'image_reference'), '@TABLE', 'photo_check_intent'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: photo_check_intent.context_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('photo_check_intent','context_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'photo_check_intent.context_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'context_json'), '@TABLE', 'photo_check_intent'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: player_node_progress.pic_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('player_node_progress','pic_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'player_node_progress.pic_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'pic_url'), '@TABLE', 'player_node_progress'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: topic_route_session.state_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('topic_route_session','state_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'topic_route_session.state_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'state_json'), '@TABLE', 'topic_route_session'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: topic_route_action.response_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('topic_route_action','response_json'),('topic_route_session','member_id'))) = 2,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'topic_route_action.response_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'response_json'), '@TABLE', 'topic_route_action'), '@VIA', 'JOIN topic_route_session via ON via.id = t.session_id'), '@OWNER', 'via.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: orient_task_attempt.pic_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('orient_task_attempt','pic_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'orient_task_attempt.pic_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'pic_url'), '@TABLE', 'orient_task_attempt'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: game_task_submission.evidence_json
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('game_task_submission','evidence_json'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'game_task_submission.evidence_json'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'evidence_json'), '@TABLE', 'game_task_submission'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: cms_registration_scan.question_answer
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('cms_registration_scan','question_answer'),('cms_registration','member_id'))) = 2,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'cms_registration_scan.question_answer'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'question_answer'), '@TABLE', 'cms_registration_scan'), '@VIA', 'JOIN cms_registration via ON via.id = t.registration_id'), '@OWNER', 'via.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: cms_registration_scan.feedback_text
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('cms_registration_scan','feedback_text'),('cms_registration','member_id'))) = 2,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'cms_registration_scan.feedback_text'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'feedback_text'), '@TABLE', 'cms_registration_scan'), '@VIA', 'JOIN cms_registration via ON via.id = t.registration_id'), '@OWNER', 'via.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: roam_hangout.cover_url
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('roam_hangout','cover_url'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'roam_hangout.cover_url'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'cover_url'), '@TABLE', 'roam_hangout'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: ums_creative_square.route_preview_img
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('ums_creative_square','route_preview_img'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'ums_creative_square.route_preview_img'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@file_values, '@COLUMN', 'route_preview_img'), '@TABLE', 'ums_creative_square'), '@VIA', ''), '@OWNER', 't.member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: community_post_media.object_key(只含没有挂在任何帖上的行:传了没发,或编辑时从帖里拿掉;第二部分会匿名化这些行)
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('community_post_media','object_key'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'community_post_media.object_key'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(CONCAT(@file_values, ' AND t.post_id IS NULL AND t.retention_state IN (''ACTIVE'',''ORPHANED'')'), '@COLUMN', 'object_key'), '@TABLE', 'community_post_media'), '@VIA', ''), '@OWNER', 't.owner_member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: community_post_media.derived_object_key(同上)
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND (table_name, column_name) IN (('community_post_media','derived_object_key'))) = 1,
  REPLACE(REPLACE(@queue_files, '@SOURCE', 'community_post_media.derived_object_key'), '@VALUES', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(CONCAT(@file_values, ' AND t.post_id IS NULL AND t.retention_state IN (''ACTIVE'',''ORPHANED'')'), '@COLUMN', 'derived_object_key'), '@TABLE', 'community_post_media'), '@VIA', ''), '@OWNER', 't.owner_member_id'), '@D', @done_members)),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 上传回执证明与 AccountMediaErasureService.collectPostMedia 相同;第二部分会清掉回执哈希,必须先记下来。
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('account_media_erasure','community_post_media')) = 2,
  REPLACE('UPDATE account_media_erasure q JOIN community_post_media m ON m.owner_member_id = q.member_id AND m.object_key = q.object_key SET q.upload_receipt_proven = 1 WHERE m.owner_member_id IN @D AND m.upload_receipt_hash IS NOT NULL AND m.post_id IS NULL AND m.retention_state IN (''ACTIVE'',''ORPHANED'')', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 照片来源: app_media_asset.object_key(本人在 App 里上传过的全部文件;早先注销的账号主要靠它找回)
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('account_media_erasure','app_media_asset')) = 2,
  REPLACE('INSERT INTO account_media_erasure(member_id, object_key, source, state, attempt_count, next_attempt_at, create_time, update_time) SELECT a.member_id, a.object_key, ''app_media_asset.object_key'', ''PENDING'', 0, NOW(), NOW(), NOW() FROM app_media_asset a WHERE a.member_id IN @D AND a.owner_type = ''APP'' AND a.storage_type = ''OSS'' ON DUPLICATE KEY UPDATE id = account_media_erasure.id', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- ==================== 第二部分:清理(仅 @owner_approved = 1 时执行) ====================

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('ums_member')) = 1,
  REPLACE('UPDATE ums_member SET app_open_id = NULL, wx_open_id = NULL, union_id = NULL, apple_id = NULL, login_ip = NULL, login_time = NULL, area_id = NULL, birthday = NULL, sex = 0 WHERE id IN @D AND (app_open_id IS NOT NULL OR wx_open_id IS NOT NULL OR union_id IS NOT NULL OR apple_id IS NOT NULL OR login_ip IS NOT NULL OR login_time IS NOT NULL OR area_id IS NOT NULL OR birthday IS NOT NULL OR NOT (sex <=> 0))', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- hero_bg 由 migration_20261217_member_hero_bg.sql 加列;库里还没有这一列时跳过。
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'ums_member' AND column_name = 'hero_bg') = 1,
  REPLACE('UPDATE ums_member SET hero_bg = NULL WHERE id IN @D AND hero_bg IS NOT NULL', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('merchant_lead')) = 1,
  REPLACE('UPDATE merchant_lead SET longitude = NULL, latitude = NULL WHERE member_id IN @D AND (longitude IS NOT NULL OR latitude IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_visited_poi')) = 1,
  REPLACE('DELETE FROM member_visited_poi WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_fog_tile')) = 1,
  REPLACE('DELETE FROM roam_fog_tile WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_found')) = 1,
  REPLACE('DELETE FROM roam_poi_found WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_shop_visit')) = 1,
  REPLACE('DELETE FROM roam_shop_visit WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_session_record_archive')) = 1,
  REPLACE('DELETE FROM roam_session_record_archive WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_share_snapshot')) = 1,
  REPLACE('DELETE FROM roam_share_snapshot WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_session')) = 1,
  REPLACE('DELETE FROM roam_session WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_reward_log')) = 1,
  REPLACE('DELETE FROM roam_poi_reward_log WHERE member_id IN @D AND COALESCE(coupon_id, 0) = 0', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_badge_delivery')) = 1,
  REPLACE('DELETE FROM roam_badge_delivery WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_badge')) = 1,
  REPLACE('DELETE FROM player_badge WHERE member_id IN @D AND COALESCE(source_type, 0) <> 2', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_stamp_exchange')) = 1,
  REPLACE('DELETE FROM roam_stamp_exchange WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_stamp')) = 1,
  REPLACE('DELETE FROM roam_stamp WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('track_draft')) = 1,
  REPLACE('DELETE FROM track_draft WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('tms_browse_record')) = 1,
  REPLACE('DELETE FROM tms_browse_record WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('biz_event_log')) = 1,
  REPLACE('DELETE FROM biz_event_log WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_arrive_guard_log')) = 1,
  REPLACE('DELETE FROM play_arrive_guard_log WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_attempt_log')) = 1,
  REPLACE('DELETE FROM play_attempt_log WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_run_session')) = 1,
  REPLACE('DELETE FROM player_run_session WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_run_start_mode')) = 1,
  REPLACE('DELETE FROM play_run_start_mode WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_note')) = 1,
  REPLACE('DELETE FROM play_note WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('xmas_tree_line')) = 1,
  REPLACE('DELETE FROM xmas_tree_line WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_run_feedback')) = 1,
  REPLACE('DELETE FROM play_run_feedback WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_object_card')) = 1,
  REPLACE('DELETE FROM player_object_card WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_topic_tag')) = 1,
  REPLACE('DELETE FROM player_topic_tag WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_interest_profile')) = 1,
  REPLACE('DELETE FROM member_interest_profile WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('recommendation_score_daily')) = 1,
  REPLACE('DELETE FROM recommendation_score_daily WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_analytics_preference')) = 1,
  REPLACE('DELETE FROM member_analytics_preference WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('content_draft')) = 1,
  REPLACE('DELETE FROM content_draft WHERE owner_member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('photo_check_intent')) = 1,
  REPLACE('DELETE FROM photo_check_intent WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('member_collectible')) = 1,
  REPLACE('DELETE FROM member_collectible WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 俱乐部聚会:与 AccountFootprintEraser 同序;照片文件地址已在上面经 app_media_asset 排队。
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_rsvp')) = 1,
  REPLACE('DELETE FROM club_event_rsvp WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_share_link')) = 1,
  REPLACE('DELETE FROM club_event_share_link WHERE created_by_member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_photo')) = 1,
  REPLACE('DELETE FROM club_event_photo WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_calendar_feed')) = 1,
  REPLACE('DELETE FROM club_calendar_feed WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_presence_choice')) = 1,
  REPLACE('DELETE FROM play_presence_choice WHERE member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_invite')) = 1,
  REPLACE('DELETE FROM play_invite WHERE sender_member_id IN @D OR receiver_member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('play_crew_open','play_team')) = 2,
  REPLACE('DELETE FROM play_crew_open WHERE team_id IN (SELECT t.id FROM play_team t WHERE t.owner_type = 91 AND t.leader_member_id IN @D)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('topic_route_action','topic_route_session')) = 2,
  REPLACE('DELETE FROM topic_route_action WHERE session_id IN (SELECT s.id FROM topic_route_session s WHERE s.member_id IN @D)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_node_progress','cms_registration','cms_registration_seat_invitation','gift_entitlement','play_team','play_team_member')) = 6,
  REPLACE('DELETE FROM player_node_progress WHERE member_id IN @D AND activity_id = 0 AND NOT EXISTS (SELECT 1 FROM cms_registration r WHERE r.member_id = player_node_progress.member_id AND (r.topic_id = player_node_progress.topic_id OR (r.owner_type = 1 AND r.owner_id = player_node_progress.topic_id))) AND NOT EXISTS (SELECT 1 FROM cms_registration_seat_invitation i WHERE i.invitee_member_id = player_node_progress.member_id AND i.topic_id = player_node_progress.topic_id) AND NOT EXISTS (SELECT 1 FROM gift_entitlement g WHERE g.claimed_member_id = player_node_progress.member_id) AND NOT EXISTS (SELECT 1 FROM play_team_member tm JOIN play_team t ON t.id = tm.team_id WHERE tm.member_id = player_node_progress.member_id AND t.owner_type = 1 AND t.owner_id = player_node_progress.topic_id)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_node_progress')) = 1,
  REPLACE('UPDATE player_node_progress SET longitude = NULL, latitude = NULL, pic_url = NULL, visit_method = NULL, visit_time = NULL WHERE member_id IN @D AND (longitude IS NOT NULL OR latitude IS NOT NULL OR pic_url IS NOT NULL OR visit_method IS NOT NULL OR visit_time IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('topic_route_session')) = 1,
  REPLACE('UPDATE topic_route_session SET state_json = ''{}'', current_node_id = NULL, recommended_node_id = NULL WHERE member_id IN @D AND (JSON_LENGTH(state_json) > 0 OR current_node_id IS NOT NULL OR recommended_node_id IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('orient_task_attempt')) = 1,
  REPLACE('UPDATE orient_task_attempt SET pic_url = NULL, report_coord_sys = NULL, wgs84_lng = NULL, wgs84_lat = NULL, distance_m = NULL, status = CASE WHEN status = 0 THEN 2 ELSE status END WHERE member_id IN @D AND (status = 0 OR pic_url IS NOT NULL OR report_coord_sys IS NOT NULL OR wgs84_lng IS NOT NULL OR wgs84_lat IS NOT NULL OR distance_m IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('game_task_submission')) = 1,
  REPLACE('UPDATE game_task_submission SET evidence_json = ''{}'' WHERE member_id IN @D AND (JSON_LENGTH(evidence_json) > 0)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_registration_scan','cms_registration')) = 2,
  REPLACE('UPDATE cms_registration_scan SET question_answer = NULL, feedback_text = NULL, name = NULL, address = NULL, latitude = NULL, longitude = NULL WHERE registration_id IN (SELECT r.id FROM cms_registration r WHERE r.member_id IN @D) AND (question_answer IS NOT NULL OR feedback_text IS NOT NULL OR name IS NOT NULL OR address IS NOT NULL OR latitude IS NOT NULL OR longitude IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_poi_reward_log')) = 1,
  REPLACE('UPDATE roam_poi_reward_log SET trigger_lat = NULL, trigger_lng = NULL, photo_url = NULL, submitted_answer = NULL WHERE member_id IN @D AND (trigger_lat IS NOT NULL OR trigger_lng IS NOT NULL OR photo_url IS NOT NULL OR submitted_answer IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('event_arrival_verification')) = 1,
  REPLACE('UPDATE event_arrival_verification SET distance_m = NULL, accuracy_bucket = NULL WHERE member_id IN @D AND (distance_m IS NOT NULL OR accuracy_bucket IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('circle_explore_record')) = 1,
  REPLACE('UPDATE circle_explore_record SET note = NULL WHERE member_id IN @D AND (note IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('roam_hangout')) = 1,
  REPLACE('UPDATE roam_hangout SET latitude = 0, longitude = 0, address_name = NULL, description = NULL, cover_url = NULL, start_at = NULL WHERE member_id IN @D AND (latitude <> 0 OR longitude <> 0 OR address_name IS NOT NULL OR description IS NOT NULL OR cover_url IS NOT NULL OR start_at IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('ums_creative_square')) = 1,
  REPLACE('UPDATE ums_creative_square SET address = NULL, longitude = NULL, latitude = NULL, route_preview_img = NULL WHERE member_id IN @D AND (address IS NOT NULL OR longitude IS NOT NULL OR latitude IS NOT NULL OR route_preview_img IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('merchant_customer_profile')) = 1,
  REPLACE('UPDATE merchant_customer_profile SET member_nickname = ''已注销用户'', member_phone = NULL, city_code = NULL WHERE member_id IN @D AND (COALESCE(member_nickname, '''') <> ''已注销用户'' OR member_phone IS NOT NULL OR city_code IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_registration_seat_invitation')) = 1,
  REPLACE('UPDATE cms_registration_seat_invitation SET recipient_name = NULL, recipient_phone_hash = NULL, recipient_phone_masked = NULL WHERE invitee_member_id IN @D AND (recipient_name IS NOT NULL OR recipient_phone_hash IS NOT NULL OR recipient_phone_masked IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('cms_support_ticket')) = 1,
  REPLACE('UPDATE cms_support_ticket SET source_ip = NULL, contact = CASE WHEN status = 2 THEN '''' ELSE contact END WHERE member_id IN @D AND (source_ip IS NOT NULL OR (status = 2 AND contact <> ''''))', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('fund_action_preflight')) = 1,
  REPLACE('UPDATE fund_action_preflight SET context_where = NULL, context_device = NULL WHERE member_id IN @D AND (context_where IS NOT NULL OR context_device IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('player_growth')) = 1,
  REPLACE('UPDATE player_growth SET last_checkin_date = NULL WHERE member_id IN @D AND (last_checkin_date IS NOT NULL)', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
    AND table_name IN ('club_event_photo')) = 1,
  REPLACE('UPDATE club_event_photo SET hidden_by_member_id = NULL WHERE hidden_by_member_id IN @D', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'club_lead_checkin' AND column_name = 'distance_m') = 1,
  REPLACE('UPDATE club_lead_checkin SET distance_m = NULL WHERE member_id IN @D AND distance_m IS NOT NULL', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 与 CommunityPostMapper.anonymizeUnattachedAccountMedia 相同;文件地址已在上面排队。
SET @step = IF(@owner_approved = 1 AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name IN ('account_media_erasure','community_post_media')) = 2,
  REPLACE('UPDATE community_post_media SET owner_member_id = 0, upload_request_id = CONCAT(''erased-media-'', id), upload_receipt_hash = NULL, object_key = CONCAT(''deleted://'', id), derived_object_key = NULL, alt_text = NULL, mime_type = ''application/octet-stream'', byte_size = 0, content_hash = SHA2(CONCAT(''deleted:'', id), 256), retention_state = ''DELETED'', update_time = NOW() WHERE owner_member_id IN @D AND post_id IS NULL AND retention_state IN (''ACTIVE'',''ORPHANED'')', '@D', @done_members),
  'DO 0');
PREPARE footprint_step FROM @step;
EXECUTE footprint_step;
DEALLOCATE PREPARE footprint_step;

-- 清理后重新执行本文件(保持或改回 @owner_approved = 0),第一部分的 leftover_rows 应全部为 0。
-- waiting_rows(帖文媒体)由广场擦除任务到期清理,可以不为 0。
