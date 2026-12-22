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

-- 清理后重新执行本文件(保持或改回 @owner_approved = 0),第一部分的 leftover_rows 应全部为 0。
