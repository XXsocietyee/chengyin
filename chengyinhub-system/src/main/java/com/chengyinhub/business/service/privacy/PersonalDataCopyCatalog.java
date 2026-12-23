package com.chengyinhub.business.service.privacy;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 「我的数据副本」的唯一白名单：导出哪些表、每张表的每一列放进副本还是不放、为什么。
 *
 * <p>每张已登记表的<b>每一列</b>都必须在这里有决定（放入 / 不放 + 原因）。仓库里给这些表新增一列而没人在这里
 * 表态，{@code PersonalDataCopyCatalogCoverageTest} 就会失败。放入的列必须和
 * {@code PersonalDataCopyMapper.xml} 里该段 select 的列一一对应（同一测试校验）。
 * 人能读的完整清单与「注销时动了哪些表」的对照写在 docs/api/personal-data-copy.md。
 */
public final class PersonalDataCopyCatalog {

    /** 放入副本时怎么呈现。 */
    public enum Treatment {
        /** 原样（含 PiiCryptoTypeHandler 解密后的本人填写内容）。 */
        PLAIN,
        /** 第三方账号 id / 支付流水号：只显示「已绑定」与末 4 位。 */
        MASK_TAIL4,
        /** 页面路径：只给 ? 与 # 之前的部分（查询串里可能有邀请码、分享令牌或别的会员 id）。存的行不改。 */
        PATH_ONLY,
        /** JSON 文本：其中看起来是页面路径或网址的字符串值，同样去掉 ? 与 # 之后的部分。 */
        JSON_PATHS,
        /** 只用来分页，不写进文件（例如关注关系行的 id：对方是谁不能从 id 推出）。 */
        CURSOR_ONLY,
        /** 会话 id 不写；改写成「其他用户 / another member」、系统、客服或群名（{@code conversation} 字段）。 */
        CONVERSATION_LABEL,
        /** 提现资料：mapper 取密文（老行取明文），副本里解密后原样给本人（本人姓名、手机号、开户行）。 */
        WITHDRAWAL_PII,
        /** 提现资料：同上解密，但只给末 4 位（银行卡号），文件里有一行说明如需完整信息请联系客服。 */
        WITHDRAWAL_PII_MASKED,
        /**
         * JSON 文本：只留 {@link Column#keys()} 里列出的键（「a」顶层键、「a[].b」数组 a 里每个对象的 b、「[].b」顶层数组
         * 里每个对象的 b），其余一律丢掉；看起来是路径或网址的值去掉 ? 与 # 之后的部分。写入方的代码改了键也不会多带出东西。
         */
        JSON_KEYS
    }

    /** 不放入副本的原因。 */
    public enum Reason {
        OWNER("就是本人的会员 id，整份副本都是本人的"),
        SECRET("密码、令牌、核销码等凭据：放进文件等于把账号或票交给拿到文件的人"),
        HASH("哈希、盲索引或指纹：不是本人提供的信息，只用于比对"),
        INTERNAL_RISK("内部风控、审核、审计或运营字段"),
        STAFF("后台人员或系统写的字段"),
        OTHER_PERSON("另一个人的个人信息"),
        TECHNICAL("技术记账：幂等键、版本号、删除标记、更新时间等");

        private final String why;

        Reason(String why) {
            this.why = why;
        }

        public String why() {
            return why;
        }
    }

    public record Column(String name, Treatment treatment, Reason reason, List<String> keys) {
        public boolean included() {
            return treatment != null;
        }
    }

    /**
     * @param key         副本 JSON 里的段名，也是 mapper 里 select 的 id 后缀
     * @param table       来源表
     * @param description 给人看的一句话
     * @param paged       true = 按 id 分页（多行）；false = 单行
     */
    public record Section(String key, String table, String description, boolean paged, List<Column> columns) {
        public List<String> includedColumns() {
            List<String> names = new ArrayList<>();
            for (Column column : columns) {
                if (column.included()) names.add(column.name());
            }
            return names;
        }
    }

    private static final List<Section> SECTIONS;

    static {
        List<Section> sections = new ArrayList<>();
        sections.add(section("profile", "ums_member", "账号资料", false,
                in("id", "user_type", "role", "level_id", "name", "wechat", "status", "freeze_end_time", "login_time",
                        "nickname", "avatar", "sex", "area_id", "birthday", "tag_ids", "case_pics", "case_introducton",
                        "website", "work_address", "introduction", "point", "balance", "deregister_status",
                        "create_time", "deregister_apply_time", "deregister_execute_after", "hero_bg",
                        // 本人最近一次登录的 IP(只存最新一次;App 登录目前只更新 login_time)
                        "login_ip"),
                out(Reason.SECRET, "password"),
                out(Reason.OTHER_PERSON, "invite_user_id"),
                out(Reason.STAFF, "mark"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "del_flag", "update_time", "nickname_key")));
        // 本人手机号完整给出；第三方账号 id 只给末 4 位（文件里有「如需完整信息，请联系客服」一行）。
        sections.add(section("signInMethods", "ums_member", "登录方式（第三方账号 id 脱敏）", false,
                in("phone"),
                with(Treatment.MASK_TAIL4, "wx_open_id", "union_id", "apple_id", "app_open_id")));
        sections.add(section("addresses", "ums_member_address", "收货地址", true,
                in("id", "del_flag", "full_name", "area_code", "mobile_phone", "province", "detail_address",
                        "is_default", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "update_time", "request_id")));
        sections.add(section("consents", "consent_record", "同意与撤回记录", true,
                in("id", "doc_type", "doc_version", "scene", "event_type", "occurred_at", "scope_type", "scope_id",
                        "ip_address"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "request_id", "create_time")));
        sections.add(section("tickets", "cms_registration", "报名与门票", true,
                in("id", "registration_no", "parent_order_no", "owner_type", "owner_id", "activity_title", "ticket_id",
                        "ticket_name", "ticket_price", "real_name", "phone", "email", "address", "participate_date",
                        "order_num", "original_amount", "discount_amount", "total_amount", "point_used",
                        "point_deduct_amount", "payable_amount", "payment_status", "payment_type", "payment_time",
                        "point_payment_amount", "wechat_payment_amount", "registration_status", "pay_expire_time",
                        "create_time", "verification_status", "verification_time", "points_returned", "topic_id",
                        "purchase_kind", "expires_at", "refund_policy_code", "refund_policy_version",
                        "refund_deadline", "source_club_id", "first_successful_scan_at"),
                with(Treatment.MASK_TAIL4, "transaction_id"),
                out(Reason.OWNER, "member_id"),
                out(Reason.SECRET, "verification_code", "qrcode_url"),
                out(Reason.HASH, "request_fingerprint", "phone_hash"),
                out(Reason.OTHER_PERSON, "verifier_id", "party_snapshot_json"),
                out(Reason.INTERNAL_RISK, "point_deduct_rate", "max_point_deduct", "fee_platform_rate",
                        "source_channel_code"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "request_id", "address_id", "update_time", "source_frozen_at")));
        sections.add(section("orders", "oms_order", "商城订单", true,
                in("id", "del_flag", "order_type", "biz_type", "entitlement_max_usage", "entitlement_days", "order_sn",
                        "mms_merchant_id", "product_quantity", "product_total_amount", "delivery_fee", "pay_amount",
                        "tax_fee", "order_total_amount", "points_amount", "pay_type", "status", "aftersale_status",
                        "delivery_company", "delivery_sn", "receiver_name", "receiver_phone", "receiver_phone_code",
                        "receiver_province", "receiver_detail_address", "order_note", "confirm_status",
                        "payment_time", "delivery_time", "receive_time", "member_coupon_id", "coupon_amount",
                        "create_time"),
                with(Treatment.MASK_TAIL4, "payment_transaction_id"),
                out(Reason.OWNER, "member_id"),
                out(Reason.HASH, "receiver_phone_hash", "verified_payment_fact_hash"),
                out(Reason.INTERNAL_RISK, "merchant_note", "auto_confirm_day"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "pay_id", "update_time", "commerce_request_id",
                        "verified_payment_fact_id")));
        sections.add(section("points", "ums_member_points_detail", "积分流水", true,
                in("id", "del_flag", "current_points", "after_points", "change_points", "change_reason", "event_type", "event_id",
                        "change_type", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.INTERNAL_RISK, "points_rule_id", "points_rule_version", "points_rule_value",
                        "publisher_settlement_topic_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "reward_business_key", "update_time")));
        sections.add(section("stamps", "roam_stamp", "邮票册", true,
                in("id", "del_flag", "pic_url", "caption", "kind", "geohash7", "lat", "lng", "city_code", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.INTERNAL_RISK, "check_state", "check_trace"),
                out(Reason.TECHNICAL, "idem_key")));
        sections.add(section("posts", "community_post", "我发的社区帖", true,
                in("id", "community_id", "post_type", "title", "body", "audience", "comment_policy",
                        "reply_approval_enabled", "slow_mode_seconds", "lifecycle", "location_precision", "city_code",
                        "poi_name", "approximate_geohash", "interaction_enabled", "disclosure_type", "like_count",
                        "comment_count", "bookmark_count", "share_count", "published_at", "edited_at", "deleted_at",
                        "create_time"),
                out(Reason.OWNER, "author_id"),
                out(Reason.INTERNAL_RISK, "recommendation_eligible", "search_eligible", "safety_labels_json",
                        "guideline_version_id", "audit_level", "audit_before_publish", "review_flag"),
                out(Reason.TECHNICAL, "client_request_id", "version", "update_time")));
        sections.add(section("postComments", "community_post_comment", "我写的社区评论", true,
                in("id", "post_id", "root_id", "parent_id", "body", "lifecycle", "like_count", "published_at",
                        "deleted_at", "create_time"),
                out(Reason.OWNER, "author_id"),
                out(Reason.OTHER_PERSON, "replied_to_member_id"),
                out(Reason.INTERNAL_RISK, "author_approval_state"),
                out(Reason.TECHNICAL, "client_request_id", "version", "update_time")));
        sections.add(section("clubPosts", "club_post", "我发的俱乐部动态", true,
                in("id", "del_flag", "club_id", "content", "images", "type", "like_count", "comment_count", "repost_count",
                        "is_pinned", "pinned_at", "ref_type", "ref_id", "create_time"),
                out(Reason.OWNER, "author_member_id"),
                out(Reason.INTERNAL_RISK, "hide_lane"),
                out(Reason.TECHNICAL, "version", "update_time")));
        sections.add(section("clubPostComments", "club_post_comment", "我写的俱乐部评论", true,
                in("id", "del_flag", "post_id", "content", "create_time"),
                out(Reason.OWNER, "member_id")));
        sections.add(section("reviews", "ums_comment", "我写的评价", true,
                in("id", "del_flag", "owner_type", "owner_id", "rating", "contents", "reply_id", "img_arr", "status", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "update_time")));
        sections.add(section("messagesSent", "im_message", "我发出的私信（不含别人写的）", true,
                in("id"),
                with(Treatment.CONVERSATION_LABEL, "conversation_id"),
                in("msg_type", "content", "status", "create_time", "visible_at"),
                with(Treatment.JSON_PATHS, "extra_json"),
                out(Reason.OWNER, "sender_id"),
                out(Reason.OTHER_PERSON, "receiver_id"),
                out(Reason.INTERNAL_RISK, "check_status", "trace_id"),
                out(Reason.HASH, "request_hash"),
                out(Reason.TECHNICAL, "client_message_id")));
        sections.add(section("clubs", "club_member", "我加入的俱乐部", true,
                in("id", "del_flag", "club_id", "role", "status", "join_time", "join_message"),
                out(Reason.OWNER, "member_id"),
                out(Reason.OTHER_PERSON, "reviewer_member_id"),
                out(Reason.INTERNAL_RISK, "review_reason", "reviewed_at")));
        // 关注关系：只给对方公开昵称（mapper 里联 ums_member.nickname）与日期；不给对方 id，行 id 只用来分页。
        sections.add(section("following", "ums_member_follow", "我关注的人（公开昵称与日期）", true,
                with(Treatment.CURSOR_ONLY, "id"),
                in("create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.OTHER_PERSON, "follow_member_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "update_time")));
        sections.add(section("followers", "ums_member_follow", "关注我的人（公开昵称与日期）", true,
                with(Treatment.CURSOR_ONLY, "id"),
                in("create_time"),
                out(Reason.OWNER, "follow_member_id"),
                out(Reason.OTHER_PERSON, "member_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "update_time")));
        sections.add(section("reportsMade", "community_report_case", "我提交的举报", true,
                in("id", "target_type", "reason_code", "reason_label_snapshot", "description",
                        "evidence_asset_ids_json", "stage", "estimated_resolve_at", "create_time", "update_time"),
                out(Reason.OWNER, "reporter_member_id"),
                // 被举报的是谁:不给 id,也不给处理说明(处理人写的,可能写到被举报人)。
                out(Reason.OTHER_PERSON, "target_id"),
                out(Reason.STAFF, "decision_summary"),
                out(Reason.INTERNAL_RISK, "anonymity_policy", "policy_version", "priority_snapshot",
                        "first_response_minutes_snapshot"),
                out(Reason.HASH, "payload_hash"),
                out(Reason.TECHNICAL, "request_id", "version")));
        sections.add(section("shopVisits", "roam_shop_visit", "到店记录", true,
                in("id", "session_id", "source_type", "source_id", "shop_name", "visited_at"),
                out(Reason.OWNER, "member_id"),
                out(Reason.HASH, "claim_fingerprint")));
        sections.add(section("placesVisited", "member_visited_poi", "去过的地点", true,
                in("id", "geo_key", "poi_name", "lat", "lng", "first_visit_time", "poi_key"),
                out(Reason.OWNER, "member_id")));
        // 使用记录:App 与小程序上报的行为事件(/api/analytics/events/batch),按 (member_id, id) 索引分页。
        sections.add(section("usageEvents", "biz_event_log", "使用记录(App 与小程序上报的行为事件)", true,
                in("id", "event_name", "source", "biz_type", "biz_id", "city_code", "occurred_at"),
                with(Treatment.PATH_ONLY, "page_path"),
                with(Treatment.JSON_PATHS, "properties_json"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "anonymous_id", "session_id", "idempotency_key", "actor_scope", "create_time")));
        // 服务端自记的详情页浏览(目前只有活动详情页写)。
        sections.add(section("pageViews", "tms_browse_record", "浏览过的主题与活动详情页", true,
                in("id", "browse_type", "target_id", "target_title", "browse_time", "browse_duration",
                        "ip_address", "user_agent"),
                out(Reason.OWNER, "member_id"),
                out(Reason.STAFF, "create_by", "update_by"),
                out(Reason.TECHNICAL, "create_time", "update_time")));
        // 由使用记录算出的兴趣画像(一人一行)。创作者权重的键是别的会员的 id,不放。
        sections.add(section("interestProfile", "member_interest_profile", "由使用记录算出的兴趣画像", false,
                in("city_code", "category_weights_json", "last_event_at", "create_time", "update_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.OTHER_PERSON, "creator_weights_json")));
        // 客服工单(本人登录后提交的,member_id = 本人;游客提交的 member_id = 0,无法可靠对上本人,不在副本里)。
        // 不要和上面的 tickets(活动门票)混淆。
        sections.add(section("supportTickets", "cms_support_ticket", "我提交的客服工单", true,
                in("id", "ticket_no", "ticket_type", "contact", "order_no", "content", "status", "create_time",
                        "update_time", "source_ip"),
                out(Reason.OWNER, "member_id")));
        // ---- 2026-12-23 负责人决定加入的表(第一批:行走与轨迹;提现、余额与退款;其他订单与通行证) ----
        sections.add(section("walks", "roam_session", "漫游行走记录(含本人轨迹)", true,
                in("id", "started_at", "finished_at", "distance_m", "tiles_revealed", "pois_found", "xp_awarded",
                        "status", "create_time", "location_cleared_at", "presence_visible", "track_json", "last_lat",
                        "last_lng", "last_report_at"),
                // 结算结果(ApiRoamController.finish 写):只放本人的里程、经验、格子、地区、勋章名与故事;
                // badgeDelivery / shopMedal 是嵌套的发放状态,不放。
                keys("finish_result_json", "finishedAt", "distanceM", "zone", "tileXp", "poiXp", "totalXp", "newTiles",
                        "newPois", "tilesEver", "medal", "sessionShops", "routeStory"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "recall_sent_at", "recall_attempts", "recall_last_attempt_at",
                        "client_session_key")));
        sections.add(section("tracks", "track_draft", "录制的轨迹", true,
                in("id", "name", "polyline", "distance_m", "duration_s"),
                // 停靠点是 App 交来的数组(ApiTrackController 读 name/lng/lat/photo/note):只放这几个键。
                keys("waypoint_json", "[].name", "[].lng", "[].lat", "[].photo", "[].note"),
                in("lit_blocks", "status", "created_at", "updated_at"),
                with(Treatment.PATH_ONLY, "raw_oss_url"),
                out(Reason.OWNER, "member_id")));
        sections.add(section("timeCapsules", "member_time_capsule", "时光胶囊", true,
                in("id", "body", "photo_key", "unlock_at_ms", "created_at_ms", "deleted"),
                out(Reason.OWNER, "member_id"),
                out(Reason.HASH, "payload_hash"),
                out(Reason.TECHNICAL, "request_id")));
        sections.add(section("withdrawals", "ums_member_withdrawal", "提现申请(银行卡)", true,
                in("id", "del_flag", "withdrawal_amount", "service_fee", "received_amount", "status", "create_time",
                        "audit_time", "handle_time"),
                with(Treatment.WITHDRAWAL_PII, "realname", "bank_name", "mobilephone"),
                with(Treatment.WITHDRAWAL_PII_MASKED, "bank_account"),
                with(Treatment.MASK_TAIL4, "payout_reference"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "realname_enc", "bank_name_enc", "bank_account_enc", "mobilephone_enc",
                        "realname_mask", "bank_name_mask", "bank_account_mask", "mobilephone_mask",
                        "pii_cipher_version", "pii_migrated_at", "request_id", "pending_member_key", "update_time"),
                out(Reason.HASH, "request_fingerprint"),
                out(Reason.STAFF, "remark", "create_by", "update_by", "audit_by", "handle_by")));
        sections.add(section("wechatWithdrawals", "member_cash_withdraw", "提现到微信零钱", true,
                in("id", "del_flag", "amount", "status", "fail_reason", "create_time", "submit_time", "finish_time",
                        "audit_time"),
                with(Treatment.MASK_TAIL4, "openid"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "out_batch_no", "out_detail_no", "transfer_batch_id", "wechat_detail_id",
                        "channel_error_code", "wechat_batch_status", "last_query_time", "balance_deduct_id",
                        "balance_refund_id", "pending_member_key"),
                out(Reason.INTERNAL_RISK, "trace_id", "frozen", "frozen_reason", "frozen_at"),
                out(Reason.STAFF, "manual_operator", "manual_verifier", "manual_note", "audit_by", "frozen_by")));
        sections.add(section("balance", "ums_member_balance_detail", "余额流水", true,
                in("id", "del_flag", "current_balance", "after_balance", "change_balance", "change_reason",
                        "event_type", "event_id", "change_type", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "coop_settlement_payout_id", "update_time"),
                out(Reason.STAFF, "create_by", "update_by")));
        sections.add(section("refunds", "refund_application", "退款申请", true,
                in("id", "del_flag", "refund_no", "source_type", "source_id", "owner_type", "paid_amount",
                        "refund_amount", "status", "reason", "reject_reason",
                        "reviewed_at", "payout_status", "payout_method", "payout_handled_at", "create_time",
                        "update_time"),
                out(Reason.OWNER, "member_id"),
                // 视 owner_type 而定可能是主理人的会员号;merchant_id 在活动退款里也写主理人的会员号(RefundServiceImpl)。
                out(Reason.OTHER_PERSON, "owner_id", "merchant_id"),
                out(Reason.STAFF, "reviewer_id", "payout_handler_id", "payout_reviewer2_id", "payout_reviewed2_at",
                        "payout_remark", "payout_receipt_url", "created_by_user_id"),
                out(Reason.INTERNAL_RISK, "platform_takeover_at"),
                out(Reason.TECHNICAL, "adjustment_created", "idempotency_key", "payout_submission_state",
                        "payout_lease_token", "payout_lease_owner", "payout_lease_expires_at",
                        "fulfillment_sync_queue_at")));
        sections.add(section("passOrders", "platform_pass_order", "平台通行证订单", true,
                in("id", "order_no", "plan_id", "plan_code", "price_fen", "valid_days", "channel", "status",
                        "paid_time", "refund_no", "refund_reason", "refund_requested_time", "refunded_time",
                        "cancel_time", "create_time", "delivery_status", "coverage_snapshot", "refund_terms_ref",
                        "refund_amount_fen", "refund_source", "review_status", "review_apply_reason",
                        "review_decision", "review_time"),
                with(Treatment.MASK_TAIL4, "transaction_id"),
                out(Reason.OWNER, "member_id"),
                out(Reason.HASH, "request_fingerprint", "payment_fact_hash", "refund_fact_hash"),
                out(Reason.TECHNICAL, "request_id", "payment_fact_id", "refund_fact_id", "xpay_env",
                        "xpay_product_id", "xpay_offer_id", "delivery_attempts", "delivery_next_time",
                        "review_channel_receipt", "update_time"),
                out(Reason.INTERNAL_RISK, "review_usage_facts"),
                out(Reason.STAFF, "refund_requested_by", "review_handler")));
        sections.add(section("passes", "platform_pass_membership", "平台通行证有效期", true,
                in("id", "order_id", "valid_from", "valid_to", "status", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.TECHNICAL, "update_time")));
        sections.add(section("workshopOrders", "workshop_order", "创作工坊购买", true,
                in("id", "order_no", "version_id", "amount_fen", "currency", "amount_milliunits", "provider", "state",
                        "license_status", "paid_at", "refund_no", "refund_requested_at", "refunded_at", "revoked_at",
                        "revoke_reason", "created_at"),
                with(Treatment.MASK_TAIL4, "apple_transaction_id", "apple_original_transaction_id"),
                out(Reason.OWNER, "buyer_id"),
                out(Reason.SECRET, "app_account_token"),
                out(Reason.HASH, "request_hash", "payment_fact_hash", "refund_fact_hash", "apple_fact_hash",
                        "apple_revocation_hash", "version_review_hash"),
                out(Reason.TECHNICAL, "request_id", "payment_fact_id", "refund_fact_id", "refund_dispatch",
                        "apple_bundle_id", "apple_environment", "apple_product_id")));
        sections.add(section("bundleOrders", "explore_bundle_order", "探索套餐", true,
                in("id", "registration_id", "topic_id", "activity_id", "paid_amount", "valid_from", "valid_to",
                        "create_time"),
                out(Reason.OWNER, "holder_member_id"),
                // 快照里有合同与分账规则(业务方的结算数据),不放;本人看得到的价格与有效期已在上面。
                out(Reason.INTERNAL_RISK, "snapshot_json", "settlement_rule_version", "contract_version"),
                out(Reason.TECHNICAL, "product_version", "quota_version", "policy_version", "idempotency_key"),
                out(Reason.HASH, "request_fingerprint")));
        sections.add(section("productOrders", "marketing_product_order", "营销商品订单", true,
                in("id", "order_no", "product_id", "product_revision", "fulfillment_kind", "original_order_id",
                        "pay_mode", "quantity", "unit_cash_price", "unit_points_price", "total_cash_amount",
                        "total_points_amount", "currency"),
                // 下单时的商品快照(MarketingProductPurchaseServiceImpl.snapshot):商品与所含主题的公开信息。
                keys("product_snapshot_json", "productId", "productCode", "productName", "productKind", "purchaseKind",
                        "exploreCapacity", "revision", "termsVersion", "validityKind", "validDays", "fixedValidFrom",
                        "fixedValidTo", "fulfillmentKind", "quantity", "seatCount", "items[].topicId",
                        "items[].topicTitle", "items[].contentRevision"),
                in("status", "primary_registration_id", "primary_registration_no", "registration_ids_json",
                        "fulfillment_state", "paid_at", "refunded_at", "revoked_reason", "create_time"),
                out(Reason.OWNER, "member_id"),
                out(Reason.OTHER_PERSON, "gift_recipient_member_id"),
                out(Reason.HASH, "quote_sign", "request_fingerprint"),
                out(Reason.TECHNICAL, "quote_expires_at", "payment_fact_type", "payment_fact_id", "request_id",
                        "update_time")));
        // 门票权益:表里没有 member_id,经 cms_registration.member_id = 本人联查。
        sections.add(section("ticketEntitlements", "registration_entitlement", "门票里的章节权益", true,
                in("id", "registration_id", "chapter_id", "topic_id", "status", "invalid_reason", "redeemed_at",
                        "create_time", "update_time")));
        SECTIONS = Collections.unmodifiableList(sections);
    }

    private PersonalDataCopyCatalog() {
    }

    public static List<Section> sections() {
        return SECTIONS;
    }

    /** 下载页与文件里的提示(App 与小程序显示同一句,接口回答的 notice 字段)。 */
    public static final String SAFETY_NOTICE = "文件包含个人信息，请妥善保管 / This file contains personal information. Keep it safe.";

    /** 续下的起点必须是一个分页段的名字。 */
    public static boolean isContinuableSection(String key) {
        for (Section section : SECTIONS) {
            if (section.key().equals(key)) return section.paged();
        }
        return false;
    }

    /** 表 → 该表在所有段里的列决定（同一表可被多段读取，如 ums_member 的资料段与登录方式段）。 */
    public static Map<String, Map<String, Column>> decisionsByTable() {
        Map<String, Map<String, Column>> byTable = new LinkedHashMap<>();
        for (Section section : SECTIONS) {
            Map<String, Column> columns = byTable.computeIfAbsent(section.table(), t -> new LinkedHashMap<>());
            for (Column column : section.columns()) {
                Column previous = columns.get(column.name());
                if (previous == null || (!previous.included() && column.included())) {
                    columns.put(column.name(), column);
                }
            }
        }
        return byTable;
    }

    private static Section section(String key, String table, String description, boolean paged, List<?>... groups) {
        List<Column> columns = new ArrayList<>();
        for (List<?> group : groups) {
            for (Object column : group) columns.add((Column) column);
        }
        return new Section(key, table, description, paged, Collections.unmodifiableList(columns));
    }

    private static List<Column> in(String... names) {
        return with(Treatment.PLAIN, names);
    }

    private static List<Column> with(Treatment treatment, String... names) {
        List<Column> columns = new ArrayList<>();
        for (String name : names) columns.add(new Column(name, treatment, null, List.of()));
        return columns;
    }

    private static List<Column> out(Reason reason, String... names) {
        List<Column> columns = new ArrayList<>();
        for (String name : names) columns.add(new Column(name, null, reason, List.of()));
        return columns;
    }

    /** JSON 列只放列出的键（见 {@link Treatment#JSON_KEYS}）。 */
    private static List<Column> keys(String name, String... keys) {
        List<Column> columns = new ArrayList<>();
        columns.add(new Column(name, Treatment.JSON_KEYS, null, List.of(keys)));
        return columns;
    }
}
