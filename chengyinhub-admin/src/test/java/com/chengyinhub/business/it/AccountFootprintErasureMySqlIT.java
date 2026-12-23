package com.chengyinhub.business.it;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/** 同一套用例跑在真 MySQL 与仓库真实 DDL 上,并验证存量清理脚本与在线清理的结果一致。 */
class AccountFootprintErasureMySqlIT extends AccountFootprintErasureScenarios {
    private static final String SUITE = "account_footprint";
    private static final String CLEANUP = "_deploy_deregister_footprint_cleanup_20261222.sql";
    private static final String[] BASE = {"account_deregistration", "ums_member", "ums_member_address", "ums_member_withdrawal",
            "member_cash_withdraw", "oms_order", "refund_application", "merchant_lead", "cms_registration", "cms_registration_scan",
            "member_visited_poi", "roam_stamp", "player_node_progress", "roam_fog_tile", "roam_poi_found", "roam_poi_reward_log",
            "roam_session", "roam_shop_visit", "track_draft", "tms_browse_record", "play_attempt_log",
            "event_arrival_verification", "biz_event_log", "member_interest_profile", "recommendation_score_daily", "ums_creative_square",
            "merchant_customer_profile", "player_growth", "member_collectible", "player_badge", "sys_config",
            "npc_chat_log", "npc_chat_request", "ai_generation_log", "club_lead_checkin",
            "im_message", "im_conversation_member", "audit_task"};
    /** 快照之后才有的表 → 建表的 migration(只截取该表的 CREATE TABLE 原文)。 */
    private static final String[][] LATER = {
            {"member_login_password", "migration_20261222_member_login_password.sql"},
            {"ums_member_identity", "migration_ums_member_identity_20260919.sql"},
            {"platform_pass_order", "migration_20261110_platform_pass.sql"},
            {"platform_pass_apple_account", "migration_20261222_apple_pass.sql"},
            {"roam_stamp_exchange", "migration_roam_stamp_exchange_20260909.sql"},
            {"roam_session_record_archive", "migration_20261013_roam_session_record_archive.sql"},
            {"roam_share_snapshot", "migration_20260917_roam_share_snapshot.sql"},
            {"roam_badge_delivery", "migration_20261013_roam_badge_delivery.sql"},
            {"orient_task_attempt", "migration_orient_geo_ar_team_20261022.sql"},
            {"orient_task_completion", "migration_orient_geo_ar_team_20261022.sql"},
            {"play_arrive_guard_log", "migration_play_arrive_guard_log_20261022.sql"},
            {"player_run_session", "migration_20260917_player_run_session.sql"},
            {"play_run_start_mode", "migration_20261119_run_start_mode.sql"},
            {"play_note", "migration_20260917_play_note.sql"},
            {"xmas_tree_line", "migration_xmas_tree_line_20261214.sql"},
            {"play_run_feedback", "migration_20261109_play_run_feedback.sql"},
            {"player_object_card", "migration_player_object_card_20260922.sql"},
            {"player_topic_tag", "migration_20260820_new_city_preference_chain.sql"},
            {"content_draft", "migration_content_draft_im_poll_20260828.sql"},
            {"photo_check_intent", "migration_photo_check_intent_20261023.sql"},
            {"member_analytics_preference", "migration_20261222_analytics_opt_out.sql"},
            {"topic_route_session", "migration_20260823_topic_route_graph.sql"},
            {"topic_route_action", "migration_20260823_topic_route_graph.sql"},
            {"circle_explore_record", "migration_circle_theme_batch2_20260821.sql"},
            {"roam_hangout", "migration_roam_hangout_20260905.sql"},
            {"cms_registration_seat_invitation", "migration_20261108_registration_seat_invitation.sql"},
            {"cms_support_ticket", "migration_20261203_support_ticket.sql"},
            {"fund_action_preflight", "migration_fund_action_preflight_20260828.sql"},
            {"game_task_submission", "migration_20260823_game_session_runtime.sql"},
            {"ums_member_profile_version", "migration_member_profile_version_20261022.sql"},
            {"gift_entitlement", "migration_marketing_product_20261108.sql"},
            {"community_post_media", "migration_community_post_platform_20260909.sql"},
            {"play_team", "migration_20260820_play_team_core.sql"},
            {"play_team_member", "migration_20260820_play_team_core.sql"},
            {"npc_asr_intent", "migration_20261024_d_npc_asr_intent.sql"},
            {"club_event_rsvp", "migration_20261219_club_loop_rsvp.sql"},
            {"club_event_share_link", "migration_20261219_club_loop_rsvp.sql"},
            {"club_event_photo", "migration_20261219_club_loop_rsvp.sql"},
            {"club_calendar_feed", "migration_20261219_club_loop_calendar.sql"},
            {"play_presence_choice", "migration_20261222_play_presence_choice.sql"},
            {"play_invite", "migration_20261222_play_invite.sql"},
            {"play_crew_open", "migration_20261222_play_open_team.sql"},
            {"account_link_audit", "migration_20261222_account_link.sql"},
            {"im_dm_request", "migration_20261219_im_dm_gate_group_extras.sql"},
            {"im_message_revision", "migration_20261219_im_dm_gate_group_extras.sql"},
            {"im_message_pin", "migration_20261219_im_dm_gate_group_extras.sql"},
            {"im_group_setting", "migration_20261219_im_dm_gate_group_extras.sql"}};
    /** 快照之后新增、且被清理或断言用到的列;类型照抄对应 migration。 */
    private static final String[] COLUMNS = {
            "player_node_progress ADD COLUMN play_instance_id VARCHAR(64) NOT NULL DEFAULT 'default',"
                    + " ADD COLUMN visit_method TINYINT NULL, ADD COLUMN visit_time DATETIME NULL",
            "platform_pass_order ADD COLUMN review_status TINYINT NOT NULL DEFAULT 0",
            "play_attempt_log ADD COLUMN result_json JSON NULL",
            "roam_poi_reward_log ADD COLUMN photo_url VARCHAR(512) NULL, ADD COLUMN submitted_answer VARCHAR(255) NULL",
            "cms_registration_seat_invitation ADD COLUMN recipient_name VARCHAR(32) NULL,"
                    + " ADD COLUMN recipient_phone_hash CHAR(64) NULL, ADD COLUMN recipient_phone_masked VARCHAR(16) NULL",
            "npc_chat_request ADD COLUMN audio_asset_id BIGINT NULL",
            "club_lead_checkin ADD COLUMN method VARCHAR(16) NULL DEFAULT NULL, ADD COLUMN distance_m INT NULL DEFAULT NULL"};

    private DriverManagerDataSource mysql;

    @BeforeEach
    void open() throws Exception {
        // 每个用例一个空库;只建用得到的表,所以关掉外键检查
        mysql = new DriverManagerDataSource(MybatisItDatabase.url(SUITE) + "&sessionVariables=FOREIGN_KEY_CHECKS=0",
                MybatisItDatabase.user(), MybatisItDatabase.password());
        JdbcTemplate ddl = new JdbcTemplate(mysql);
        for (Map<String, Object> table : ddl.queryForList("select table_name as name from information_schema.tables"
                + " where table_schema=database()")) {
            ddl.execute("drop table `" + table.get("name") + "`");
        }
        P0AcceptanceSchema.baseTables(ddl, BASE);
        for (String[] table : LATER) {
            ddl.execute(createTable(table[0], table[1]));
        }
        P0AcceptanceSchema.migrations(mysql, "migration_app_open_id.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20261012_app_media_asset.sql", "migration_20261012_app_media_asset_namespaces.sql",
                "migration_20261109_app_media_provenance.sql", "migration_20261222_account_media_erasure.sql");
        ddl.execute("ALTER TABLE app_media_asset ADD COLUMN safety_rejected TINYINT UNSIGNED NOT NULL DEFAULT 0");
        for (String columns : COLUMNS) {
            ddl.execute("ALTER TABLE " + columns);
        }
        wire(mysql);
    }

    @AfterEach
    void close() {
        // 库由 MybatisItDatabase 一类一库建出;每个用例开头清表,最后一次的残留随 CI 容器销毁
        assertTrue(db.queryForObject("select database()", String.class).startsWith("chengyin_mybatis_" + SUITE));
    }

    @Test
    void cleanupScriptIsReadOnlyUntilApprovedThenMatchesTheOnlineErasureAndCanRepeat() throws Exception {
        seedEverything(A);
        seedEverything(B);
        // 旧版本完成的注销:账号已匿名化,但足迹和 App 标识还在;B 仍是正常账号,另有一张已撤销的申请
        db.update("update ums_member set del_flag=2, deregister_status='COMPLETED' where id=?", A);
        db.update("update merchant_lead set phone=null, address=null where member_id=?", A); // 旧流程本来就清了这两列
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?),(2,?,'CANCELLED',?,?,null,?)",
                A, new Date(0), new Date(1000), new Date(2000), new Date(0), B, new Date(0), new Date(1000), new Date(0));
        Map<String, String> beforeA = snapshot(A);
        Map<String, String> beforeB = snapshot(B);

        runCleanup(false);
        assertEquals(beforeA, snapshot(A), "未批准时只能计数");
        assertEquals(beforeB, snapshot(B));

        runCleanup(true);
        assertCleared(A);
        assertScrubbedMember(A);
        assertNull(db.queryForObject("select hero_bg from ums_member where id=?", String.class, A));
        assertEquals(beforeB, snapshot(B), "未注销的账号不得被脚本碰到");
        Map<String, String> once = snapshot(A);

        runCleanup(true);
        assertEquals(once, snapshot(A));
        assertEquals(beforeB, snapshot(B));
        eraser.erase(A);
        assertEquals(once, snapshot(A), "脚本与在线清理结果必须一致");
    }

    /** 已注销账号隐藏过别人的俱乐部照片:脚本与在线清理一样留行、仍隐藏,只清隐藏人。 */
    @Test
    void cleanupScriptForgetsWhoHidClubPhotosLikeTheOnlineErasure() throws Exception {
        member(A);
        member(B);
        long photo = insert("club_event_photo", values("member_id", B, "state", "HIDDEN", "hidden_by_member_id", A));
        db.update("update ums_member set del_flag=2 where id=?", A);
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?)", A, new Date(0), new Date(1000), new Date(2000), new Date(0));

        runCleanup(false);
        assertEquals(A, db.queryForObject("select hidden_by_member_id from club_event_photo where id=?", Long.class, photo));
        runCleanup(true);

        Map<String, Object> row = db.queryForMap("select member_id,state,hidden_by_member_id from club_event_photo where id=?", photo);
        assertEquals(B, ((Number) row.get("member_id")).longValue());
        assertEquals("HIDDEN", row.get("state"));
        assertNull(row.get("hidden_by_member_id"));
    }

    /** hero_bg 是 12-17 才加的列;脚本在还没有这一列的库上也要能跑完,其余字段照清。 */
    @Test
    void cleanupScriptStillWorksWhenTheHeroBackgroundColumnIsMissing() throws Exception {
        seedEverything(A);
        db.update("update ums_member set del_flag=2 where id=?", A);
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,complete_time,create_time)"
                + " values(1,?,'COMPLETED',?,?,?,?)", A, new Date(0), new Date(1000), new Date(2000), new Date(0));
        db.execute("alter table ums_member drop column hero_bg");

        runCleanup(false);
        runCleanup(true);

        assertScrubbedMember(A);
    }

    private void assertScrubbedMember(long id) {
        assertEquals(1, db.queryForObject("select count(*) from ums_member where id=? and app_open_id is null and wx_open_id is null"
                + " and union_id is null and apple_id is null and login_ip is null and area_id is null and birthday is null and sex=0", Integer.class, id));
    }

    void runCleanup(boolean approved) throws Exception {
        String script = new String(Files.readAllBytes(P0AcceptanceSchema.repoRoot().resolve("chengyinhub-admin/sql").resolve(CLEANUP)),
                StandardCharsets.UTF_8);
        String locked = "SET @owner_approved = 0;";
        assertEquals(1, script.split(Pattern.quote(locked), -1).length - 1, "入库的脚本必须默认只读");
        ResourceDatabasePopulator populator = new ResourceDatabasePopulator(new ByteArrayResource(
                (approved ? script.replace(locked, "SET @owner_approved = 1;") : script).getBytes(StandardCharsets.UTF_8)));
        populator.setSqlScriptEncoding("UTF-8");
        populator.execute(mysql);
    }

    static String createTable(String table, String file) throws Exception {
        StringBuilder text = new StringBuilder();
        for (String line : Files.readAllLines(P0AcceptanceSchema.repoRoot().resolve("chengyinhub-admin/sql").resolve(file),
                StandardCharsets.UTF_8)) {
            if (!line.trim().startsWith("--")) text.append(line).append('\n');
        }
        Pattern head = Pattern.compile("create table (if not exists )?`?" + table + "`?\\s*\\(.*", Pattern.DOTALL);
        for (String statement : ItSchema.splitStatements(text.toString())) {
            if (head.matcher(statement.toLowerCase(Locale.ROOT)).matches()) return statement;
        }
        throw new IllegalStateException("migration 里没有建表语句:" + table + " @ " + file);
    }
}
