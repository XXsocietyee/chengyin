package com.chengyinhub.business.it;

import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.UUID;

/** H2(MySQL 模式)版:只含被清理 SQL 与断言用到的列;真实表结构由 {@link AccountFootprintErasureMySqlIT} 验证。 */
public class AccountFootprintErasureTest extends AccountFootprintErasureScenarios {
    private static final String ID = "id bigint auto_increment primary key,";
    private static final String[] TABLES = {
            "account_deregistration(id bigint primary key,member_id bigint,status varchar(20),apply_time datetime,execute_after datetime,"
                    + "cancel_time datetime,complete_time datetime,failure_reason varchar(255),create_time datetime,update_time datetime)",
            "ums_member(" + ID + "user_type int,role varchar(20),phone varchar(50),password varchar(255),level_id int,name varchar(255),"
                    + "wechat varchar(255),status int,invite_user_id varchar(50),login_ip varchar(50),login_time datetime,nickname varchar(100),"
                    + "avatar varchar(255),sex tinyint,wx_open_id varchar(64),app_open_id varchar(64),union_id varchar(64),apple_id varchar(255),"
                    + "area_id bigint,birthday datetime,mark varchar(255),tag_ids varchar(255),case_pics varchar(255),hero_bg varchar(512),case_introducton varchar(255),"
                    + "website varchar(255),work_address varchar(255),introduction varchar(255),balance decimal(12,2),point int,del_flag int,"
                    + "deregister_status varchar(20),deregister_apply_time datetime,deregister_execute_after datetime,create_by varchar(64),"
                    + "create_time datetime,update_by varchar(64),update_time datetime)",
            "member_login_password(member_id bigint primary key,password_hash varbinary(100) not null,create_time datetime,update_time datetime)",
            "ums_member_address(" + ID + "member_id bigint)", "ums_member_identity(" + ID + "member_id bigint)",
            "ums_member_withdrawal(" + ID + "member_id bigint,realname varchar(9),bank_name varchar(9),bank_account varchar(9),mobilephone varchar(9),"
                    + "realname_enc varchar(9),bank_name_enc varchar(9),bank_account_enc varchar(9),mobilephone_enc varchar(9),"
                    + "realname_mask varchar(9),bank_name_mask varchar(9),bank_account_mask varchar(9),mobilephone_mask varchar(9))",
            "member_cash_withdraw(" + ID + "member_id bigint,openid varchar(64))",
            "oms_order(" + ID + "member_id bigint,receiver_name varchar(50),receiver_phone varchar(50),receiver_phone_hash varchar(64),"
                    + "receiver_phone_code varchar(50),receiver_province varchar(50),receiver_detail_address varchar(255),update_time datetime)",
            "refund_application(member_id bigint,del_flag int,status int,payout_status int)",
            "platform_pass_order(member_id bigint,status int,review_status int)",
            "platform_pass_apple_account(account_code varchar(36),member_id bigint,joined_member_id bigint)",
            "merchant_lead(" + ID + "member_id bigint,name varchar(50),phone varchar(50),address varchar(50),longitude varchar(50),latitude varchar(50))",
            "cms_registration(" + ID + "member_id bigint,topic_id bigint,owner_type int,owner_id bigint,payment_status int,real_name varchar(50),"
                    + "phone varchar(50),phone_hash varchar(64),email varchar(50),address varchar(50),address_id bigint,update_time datetime)",
            "cms_registration_scan(" + ID + "registration_type int,registration_id bigint,member_id bigint,question_answer varchar(50),"
                    + "feedback_text varchar(50),name varchar(50),address varchar(50),latitude varchar(50),longitude varchar(50))",
            "cms_registration_seat_invitation(" + ID + "registration_id bigint,owner_member_id bigint,invitee_member_id bigint,topic_id bigint,"
                    + "status int,recipient_name varchar(32),recipient_phone_hash varchar(64),recipient_phone_masked varchar(16))",
            "gift_entitlement(" + ID + "buyer_member_id bigint,claimed_member_id bigint,status int)",
            "play_team(" + ID + "owner_type int,owner_id bigint,leader_member_id bigint,status int)",
            "play_team_member(" + ID + "team_id bigint,member_id bigint,status int)",
            "player_node_progress(" + ID + "member_id bigint,activity_id bigint,topic_id bigint,node_id bigint,status int,checkin_time datetime,"
                    + "pic_url varchar(255),review_status int,longitude varchar(32),latitude varchar(32),visit_method int,visit_time datetime,"
                    + "play_instance_id varchar(64),del_flag int)",
            "orient_task_completion(" + ID + "member_id bigint,activity_id bigint,topic_id bigint,task_id bigint,"
                    + "completed_time datetime default timestamp '2026-01-01 00:00:00')",
            "topic_route_session(" + ID + "member_id bigint,topic_id bigint,activity_id bigint,play_instance_id varchar(64),"
                    + "state_json varchar(500),status int,current_node_id bigint,recommended_node_id bigint)",
            "topic_route_action(" + ID + "session_id bigint,member_id bigint,node_id bigint)",
            "orient_task_attempt(" + ID + "member_id bigint,status int,pic_url varchar(50),report_coord_sys varchar(50),wgs84_lng decimal(10,7),"
                    + "wgs84_lat decimal(10,7),distance_m int)",
            "game_task_submission(" + ID + "member_id bigint,evidence_json varchar(500),status varchar(20))",
            "event_arrival_verification(" + ID + "member_id bigint,distance_m int,accuracy_bucket varchar(20))",
            "circle_explore_record(" + ID + "member_id bigint,note varchar(50))",
            "roam_hangout(" + ID + "member_id bigint,latitude decimal(10,7) not null,longitude decimal(10,7) not null,address_name varchar(50),"
                    + "description varchar(50),cover_url varchar(50),start_at datetime,status int)",
            "ums_creative_square(" + ID + "member_id bigint,address varchar(50),longitude varchar(50),latitude varchar(50),route_preview_img varchar(50))",
            "merchant_customer_profile(" + ID + "member_id bigint,member_nickname varchar(50),member_phone varchar(50),city_code varchar(50),tags_json varchar(50))",
            "cms_support_ticket(" + ID + "member_id bigint,contact varchar(50) not null,source_ip varchar(50),status int)",
            "fund_action_preflight(" + ID + "member_id bigint,state int,risk_level varchar(16),context_where varchar(50),context_device varchar(50))",
            "player_growth(" + ID + "member_id bigint,last_checkin_date date)",
            "club_lead_checkin(" + ID + "activity_id bigint not null,member_id bigint not null,arrived_at datetime not null,"
                    + "method varchar(16),distance_m int,unique(activity_id,member_id))",
            "player_badge(" + ID + "member_id bigint,badge_code varchar(50),source_type int)",
            "roam_poi_reward_log(" + ID + "member_id bigint,poi_id bigint,coupon_id bigint,trigger_lat decimal(10,6),trigger_lng decimal(10,6),"
                    + "photo_url varchar(50),submitted_answer varchar(50))",
            "content_draft(" + ID + "owner_member_id bigint,business_type varchar(20),status varchar(20),version int)",
            "play_run_feedback(" + ID + "member_id bigint,category varchar(20),status int)",
            "photo_check_intent(" + ID + "member_id bigint,state varchar(20))",
            "npc_chat_log(" + ID + "user_id bigint,profile_id bigint,activity_id bigint,user_msg varchar(200),npc_reply varchar(200))",
            "npc_chat_request(" + ID + "user_id bigint,request_id varchar(64),session_id bigint,status varchar(16),safety_decision varchar(16),"
                    + "error_code varchar(64),retryable tinyint,safe_text varchar(200),audio_asset_id bigint,lease_token varchar(64),"
                    + "lease_until datetime,active_slot tinyint,update_time datetime)",
            "npc_asr_intent(" + ID + "user_id bigint,request_id varchar(64),state varchar(12),transcript varchar(200),"
                    + "body_erased tinyint default 0,update_time datetime(6))",
            "ai_generation_log(" + ID + "member_id bigint,biz_type varchar(32),input_brief varchar(512),output_brief varchar(512),"
                    + "safety_flag tinyint default 0,trace_id varchar(40))",
            "app_media_asset(" + ID + "member_id bigint not null,object_key varchar(255) not null unique,media_type varchar(16) not null,"
                    + "review_state varchar(16) default 'HOLD' not null,review_reason varchar(255),version int default 0 not null,audit_task_id bigint,"
                    + "owner_type varchar(16) default 'APP' not null,storage_type varchar(16) default 'OSS' not null,public_url varchar(1024),"
                    + "source_type varchar(32),license_note varchar(2000),attribution varchar(255),ai_model varchar(100),source_created_at datetime,"
                    + "safety_rejected tinyint default 0 not null,create_time datetime not null,update_time datetime not null)",
            "community_post_media(" + ID + "owner_member_id bigint not null,upload_request_id varchar(96) not null,upload_receipt_hash char(64),"
                    + "post_id bigint,media_type varchar(20) not null,object_key varchar(500) not null,derived_object_key varchar(500),"
                    + "mime_type varchar(100) not null,byte_size bigint not null,alt_text varchar(500),content_hash char(64) not null,"
                    + "upload_state varchar(16) not null,review_state varchar(16) not null,retention_state varchar(16) not null,"
                    + "delete_after datetime,create_time datetime not null,update_time datetime not null)",
            "club_event_rsvp(" + ID + "activity_id bigint not null,club_id bigint not null,member_id bigint,response varchar(16) not null,"
                    + "source varchar(8) default 'APP' not null,guest_key char(64),create_time datetime not null,update_time datetime not null,"
                    + "check (member_id is null or guest_key is null))",
            "club_event_share_link(" + ID + "activity_id bigint not null,token varchar(32) not null unique,created_by_member_id bigint not null,"
                    + "create_time datetime not null,revoked_at datetime)",
            "club_event_photo(" + ID + "activity_id bigint not null,club_id bigint not null,member_id bigint not null,"
                    + "media_asset_id bigint not null unique,state varchar(12) default 'VISIBLE' not null,hidden_by_member_id bigint,"
                    + "create_time datetime not null,update_time datetime not null)",
            "play_invite(" + ID + "sender_member_id bigint not null,receiver_member_id bigint not null)",
            "club_calendar_feed(" + ID + "member_id bigint not null,club_key bigint default 0 not null,token_hash char(64) not null unique,"
                    + "create_time datetime not null,revoked_at datetime,last_fetched_at datetime)",
            "im_message(" + ID + "conversation_id bigint,sender_id bigint,receiver_id bigint,msg_type int,content varchar(2000),"
                    + "extra_json varchar(1000),status int)",
            "im_message_revision(" + ID + "message_id bigint not null,conversation_id bigint not null,actor_member_id bigint not null,"
                    + "action varchar(16) not null,actor_role varchar(16) not null,previous_content varchar(2000),"
                    + "previous_extra_json varchar(1000),new_content varchar(2000),create_time datetime(3) default current_timestamp not null)",
            "im_message_pin(" + ID + "conversation_id bigint not null,message_id bigint not null,pinned_by bigint not null,"
                    + "create_time datetime default current_timestamp)",
            "im_group_setting(conversation_id bigint primary key,slow_mode_seconds int default 0 not null,update_by bigint,"
                    + "create_time datetime default current_timestamp,update_time datetime default current_timestamp)",
            "im_dm_request(" + ID + "conversation_id bigint not null unique,requester_id bigint not null,recipient_id bigint not null,"
                    + "status varchar(16) default 'PENDING' not null,first_message_id bigint,decided_by bigint,decision_source varchar(16),"
                    + "decided_at datetime(3),create_time datetime(3) default current_timestamp,update_time datetime(3) default current_timestamp)",
            "im_conversation_member(" + ID + "conversation_id bigint not null,member_id bigint not null,deleted int default 0 not null)",
            "audit_task(" + ID + "biz_type varchar(40) not null,biz_id bigint not null,status int default 0 not null,update_time datetime)",
            // 列与 migration_20261222_account_link.sql 一致:AccountMediaErasureTest 借用本夹具,再 create if not exists 同一张表
            "account_link_audit(" + ID + "survivor_member_id bigint not null,retired_member_id bigint not null unique,"
                    + "requested_by_member_id bigint,moved_identifiers varchar(100) default '' not null,create_time datetime)",
            "account_media_erasure(" + ID + "member_id bigint not null,object_key varchar(255) not null,source varchar(128) not null,"
                    + "upload_receipt_proven tinyint default 0 not null,"
                    + "state varchar(16) not null,keep_reason varchar(32),asset_prior_state varchar(16),claim_token varchar(32),"
                    + "attempt_count int default 0 not null,next_attempt_at datetime,last_error_code varchar(64),completed_at datetime,"
                    + "create_time datetime not null,update_time datetime not null,unique(object_key,member_id))"};

    @BeforeEach
    void open() throws Exception {
        String name = "footprint_" + UUID.randomUUID().toString().replace("-", "");
        // 库名与 schema 同名,使 database() 与 information_schema.table_schema 的关系和 MySQL 一致
        DriverManagerDataSource h2 = new DriverManagerDataSource("jdbc:h2:mem:" + name
                + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1"
                + ";INIT=CREATE SCHEMA IF NOT EXISTS " + name + "\\;SET SCHEMA " + name, "sa", "");
        JdbcTemplate ddl = new JdbcTemplate(h2);
        ddl.execute("create alias sha2 for '" + AccountFootprintErasureTest.class.getName() + ".sha2'");
        for (String table : TABLES) {
            ddl.execute("create table " + table);
        }
        for (String table : DELETED.keySet()) {
            ddl.execute("create table if not exists " + table + "(" + ID + "member_id bigint)");
        }
        for (AccountMediaErasureService.Source source : AccountMediaErasureService.SOURCES) {
            ddl.execute("create table if not exists " + source.table() + "(" + ID + "member_id bigint)");
            for (String column : source.columns()) {
                ddl.execute("alter table " + source.table() + " add column if not exists " + column + " varchar(2000)");
            }
        }
        wire(h2);
    }

    /** H2 没有 MySQL 的 SHA2 函数。 */
    public static String sha2(String value, int bits) throws Exception {
        return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-" + bits)
                .digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    @AfterEach
    void close() {
        db.execute("shutdown");
    }
}
