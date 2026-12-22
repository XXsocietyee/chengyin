package com.chengyinhub.business.it;

import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.mapper.MemberCapabilityMapper;
import com.chengyinhub.business.mapper.MerchantOperatorInviteMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.mapper.OmsOrderMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.ICashWithdrawService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IRoamHangoutService;
import com.chengyinhub.business.service.IUmsMemberWithdrawalService;
import com.chengyinhub.business.service.impl.AccountDeregistrationServiceImpl;
import com.chengyinhub.business.service.impl.AccountFootprintEraser;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.CapabilityServiceImpl;
import com.chengyinhub.business.service.impl.MmsMerchantServiceImpl;
import com.chengyinhub.business.service.impl.RoleServiceImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

/** 商家注销:店铺未了结事项的计数 SQL,以及店铺软删与会员匿名化同一事务。生产 DDL + 生产 mapper。 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AccountDeregistrationShopMySqlIT {
    private static final String SUITE = "deregistration_shop";
    private static final long OWNER = 5101L;
    private static final long OTHER = 5102L;
    private static final long STAFF = 5103L;
    private static final long SHOP = 71L;
    private static final long OTHER_SHOP = 72L;
    private static final String[] TABLES = {"account_deregistration", "ums_member", "cms_registration", "oms_order",
            "refund_application", "ums_member_withdrawal", "member_cash_withdraw", "merchant_lead", "ums_member_address",
            "mms_merchant", "merchant_chapter_offer", "coop_order", "coop_settlement", "coop_invite",
            "settlement_detail", "merchant_payable", "merchant_payable_batch", "sms_coupon", "sms_coupon_history",
            "cms_activity", "cms_topic", "member_capability"};

    private JdbcTemplate db;
    private AccountDeregistrationMapper counts;
    private AccountDeregistrationServiceImpl deregistration;
    private final CommunityPostMapper community = mock(CommunityPostMapper.class);

    @BeforeAll
    void setUp() throws Exception {
        DriverManagerDataSource dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        P0AcceptanceSchema.baseTables(db, TABLES);
        P0AcceptanceSchema.baseTables(db, "club", "sys_job", "sys_config");
        P0AcceptanceSchema.migrations(dataSource, "migration_app_open_id.sql", "migration_20261217_member_hero_bg.sql",
                "migration_20261110_platform_pass.sql", "migration_20261113_platform_pass_hardening.sql",
                "migration_ums_member_identity_20260919.sql",
                "migration_20260930_registration_first_successful_scan.sql",
                "migration_20260821_commerce_order_idempotency.sql",
                "migration_business_audit_event_20260823.sql",
                "migration_club_role_membership_20260823.sql",
                "migration_wx_payment_callback_inbox_outbox_20260725.sql",
                "migration_20261024_wx_verified_payment_fact.sql",
                "migration_20261024_clm_commerce_payment_proof.sql",
                "migration_merchant_service_line_20260820.sql",
                "migration_merchant_derivative_benefits_20260912.sql",
                "migration_20260915_merchant_disable_reason.sql",
                "migration_merchant_category_ids_20261022.sql",
                "migration_merchant_wechat_qrcode_20261022.sql",
                "migration_merchant_operator_20260823.sql",
                "migration_coop_deposit_refund_state_20260913.sql",
                "migration_doc2_f3_bundle_ledger_20261022.sql",
                "migration_complaint_period_funds_gate_20260917.sql");

        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource, "AccountDeregistrationMapper", "UmsMemberMapper",
                "CmsRegistrationMapper", "OmsOrderMapper", "MmsMerchantMapper", "MerchantOperatorMapper",
                "MerchantOperatorInviteMapper", "MemberCapabilityMapper");
        counts = sql.getMapper(AccountDeregistrationMapper.class);

        MmsMerchantServiceImpl shops = new MmsMerchantServiceImpl();
        ReflectionTestUtils.setField(shops, "mmsMerchantMapper", sql.getMapper(MmsMerchantMapper.class));
        ReflectionTestUtils.setField(shops, "merchantOperatorMapper", sql.getMapper(MerchantOperatorMapper.class));
        ReflectionTestUtils.setField(shops, "merchantOperatorInviteMapper", sql.getMapper(MerchantOperatorInviteMapper.class));
        ReflectionTestUtils.setField(shops, "umsMemberMapper", sql.getMapper(UmsMemberMapper.class));
        RoleServiceImpl roles = new RoleServiceImpl();
        CapabilityServiceImpl capabilities = new CapabilityServiceImpl();
        for (Object target : new Object[] {roles, capabilities}) {
            ReflectionTestUtils.setField(target, "umsMemberMapper", sql.getMapper(UmsMemberMapper.class));
            ReflectionTestUtils.setField(target, "memberCapabilityMapper", sql.getMapper(MemberCapabilityMapper.class));
        }
        ReflectionTestUtils.setField(capabilities, "roleService", roles);
        ReflectionTestUtils.setField(shops, "capabilityService", capabilities);

        deregistration = new AccountDeregistrationServiceImpl();
        ReflectionTestUtils.setField(deregistration, "deregistrationMapper", counts);
        ReflectionTestUtils.setField(deregistration, "memberMapper", sql.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(deregistration, "orderMapper", sql.getMapper(OmsOrderMapper.class));
        ReflectionTestUtils.setField(deregistration, "registrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(deregistration, "merchantMapper", sql.getMapper(MmsMerchantMapper.class));
        ReflectionTestUtils.setField(deregistration, "merchantService", shops);
        // 足迹清理的表由 AccountFootprintErasureMySqlIT 验证,这里只看店铺
        ReflectionTestUtils.setField(deregistration, "footprintEraser", mock(AccountFootprintEraser.class));
        ReflectionTestUtils.setField(deregistration, "clubMapper", mock(ClubMapper.class));
        ReflectionTestUtils.setField(deregistration, "transactionManager", new DataSourceTransactionManager(dataSource));
        ReflectionTestUtils.setField(deregistration, "cashWithdrawService", mock(ICashWithdrawService.class));
        ReflectionTestUtils.setField(deregistration, "memberWithdrawalService", mock(IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(deregistration, "alarmService", mock(AlarmService.class));
        IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
        when(sessions.beginMemberMutation(anyLong())).thenReturn("shop-mutation");
        ReflectionTestUtils.setField(deregistration, "appSessionRegistryService", sessions);
        ReflectionTestUtils.setField(deregistration, "communityPostMapper", community);
        ReflectionTestUtils.setField(deregistration, "roamHangoutService", mock(IRoamHangoutService.class));
        ReflectionTestUtils.setField(deregistration, "imService", mock(IImService.class));
    }

    @AfterAll
    void dropSchema() {
        if (db != null) P0AcceptanceSchema.drop(db, SUITE);
    }

    @BeforeEach
    void seed() {
        reset(community);
        for (String table : TABLES) db.update("delete from " + table);
        for (String table : new String[] {"explore_bundle_reservation", "cms_activity_settlement_hold",
                "merchant_operator", "merchant_operator_invite"}) db.update("delete from " + table);
        for (long id : new long[] {OWNER, OTHER, STAFF}) {
            db.update("insert into ums_member(id,user_type,role,nickname,status,balance,del_flag,deregister_status)"
                    + " values (?,1,?,'fixture',1,0,0,'NORMAL')", id, id == STAFF ? "player" : "merchant");
        }
        shop(SHOP, OWNER);
        shop(OTHER_SHOP, OTHER);
    }

    @Test
    void offersCountOnlyActiveUnexpiredRowsOfTheOwner() {
        offer(1, OWNER, 1, "null");
        offer(2, OWNER, 1, "now() + interval 1 day");
        offer(3, OWNER, 1, "now() - interval 1 day");
        offer(4, OWNER, 0, "null");
        offer(5, OTHER, 1, "null");
        offer(6, SHOP, 1, "null"); // merchant_id 是会员 ID,不是店铺行 ID
        assertEquals(2, counts.countActiveShopOffers(OWNER));
        assertEquals(0, counts.countActiveShopOffers(STAFF));
    }

    @Test
    void cooperationsFollowTopicSettlement() {
        db.update("insert into cms_topic(id,is_settlement) values (10,0),(11,1),(12,null)");
        db.update("insert into coop_order(id,to_type,to_id,topic_id,status,del_flag) values"
                + " (1,'merchant',?,10,0,0),(2,'merchant',?,11,0,0),(3,'merchant',?,12,0,0),(4,'merchant',?,null,0,0),"
                + " (5,'merchant',?,999,0,0),(6,'merchant',?,10,1,0),(7,'merchant',?,10,0,2),(8,'club',?,10,0,0)",
                OWNER, OWNER, OWNER, OWNER, OWNER, OWNER, OWNER, OWNER);
        assertEquals(4, counts.countActiveShopCooperations(OWNER), "未结算 / 结算态未知 / 无主题 / 主题缺失都算在合作");
    }

    @Test
    void coopSettlementsAndDepositsBlockUntilConfirmedFinal() {
        db.update("insert into coop_settlement(id,topic_id,merchant_id,amount,status,del_flag) values"
                + " (1,10,?,12.00,0,0),(2,10,?,0,0,0),(3,10,?,12.00,1,0),(4,10,?,12.00,2,0),(5,10,?,12.00,0,2),(6,10,?,12.00,0,0)",
                OWNER, OWNER, OWNER, OWNER, OWNER, OTHER);
        assertEquals(1, counts.countUnpaidShopCoopSettlements(OWNER));

        for (int status = 0; status <= 5; status++) deposit(status + 1, "merchant", OWNER, status);
        deposit(7, "club", OWNER, 2);
        deposit(8, "merchant", OTHER, 2);
        assertEquals(4, counts.countPendingShopDeposits(OWNER), "支付中 / 冻结 / 应缴 / 已退但未确认");
        db.update("update coop_invite set deposit_refund_state='SUCCESS', deposit_refund_confirmed_at=now(),"
                + " deposit_refund_no=concat('R',deposit_out_trade_no) where id=5");
        assertEquals(3, counts.countPendingShopDeposits(OWNER), "退款已确认的不再拦");
    }

    @Test
    void sharesCountEachUnpaidRegistrationOnce() {
        db.update("insert into cms_topic(id,is_settlement) values (10,0),(11,1)");
        db.update("insert into cms_activity(id,member_id,status,is_settlement,del_flag) values"
                + " (20,?,1,0,0),(21,?,1,1,0),(22,?,1,0,0)", OWNER, OWNER, OTHER);
        registration(1, 2, 20, 2, 2, "68.00");  // 未结算活动 + 有分账行:只算一次
        registration(2, 2, 20, 2, 2, "68.00");  // 未结算活动,探索票没有分账行
        registration(3, 2, 20, 4, 3, "68.00");  // 部分退款,有留存
        registration(4, 2, 20, 4, 3, "68.00");  // 全额退款
        registration(5, 2, 20, 2, 2, "0.00");   // 免费
        registration(6, 2, 21, 2, 2, "68.00");  // 已结算
        registration(7, 2, 21, 2, 2, "68.00");  // 已结算但客诉暂扣
        registration(8, 1, 10, 2, 2, "68.00");  // 未结算主题
        registration(9, 1, 11, 2, 2, "68.00");  // 已结算主题:钱在 coop_settlement
        registration(10, 2, 22, 2, 2, "68.00"); // 别人的活动
        refund(3, "20.00");
        refund(4, "68.00");
        db.update("insert into cms_activity_settlement_hold(activity_id,registration_id,status,create_time)"
                + " values (21,7,0,now())");
        share(1, "registration", 1, "merchant", OWNER, 0, null);
        share(2, "registration", 6, "merchant", OWNER, 1, null);
        share(3, "registration", 8, "merchant", OWNER, 0, null);
        share(4, "registration", 9, "merchant", OWNER, 0, null);
        share(5, "coupon", 30, "merchant", OWNER, 0, null);
        share(6, "registration", 10, "merchant", OWNER, 0, 9L);      // 俱乐部的钱
        share(7, "registration", 10, "coop_merchant", OWNER, 0, null); // 合作核销费
        share(8, "registration", 10, "platform", 0L, 0, null);
        // 1、2、3、7、8 与 10(合作核销费)
        assertEquals(6, counts.countUnpaidShopShares(OWNER));
        db.update("update cms_activity set is_settlement=1");
        db.update("update cms_activity_settlement_hold set status=1");
        db.update("update settlement_detail set status=1 where source_type='registration' and source_id<>9");
        assertEquals(0, counts.countUnpaidShopShares(OWNER), "结算完成后券行与主题旧行不能让店主永远注销不了");
    }

    @Test
    void payableMonthsFollowBatchState() {
        payable(1, OWNER, "10.00", "ACCRUAL", "2026-07-05");   // 没有批次
        payable(2, OWNER, "10.00", "ACCRUAL", "2026-08-05");   // 批次已对账未打款
        payable(3, OWNER, "10.00", "ACCRUAL", "2026-09-05");   // 批次已打款
        payable(4, OWNER, "10.00", "ACCRUAL", "2026-10-05");   // 当月全冲正
        payable(5, OWNER, "10.00", "REVERSAL", "2026-10-06");
        payable(6, OTHER, "10.00", "ACCRUAL", "2026-07-05");
        db.update("insert into merchant_payable_batch(merchant_member_id,period_ym,amount_total,status) values"
                + " (?,'2026-08',10.00,'CONFIRMED'),(?,'2026-09',10.00,'PAID')", OWNER, OWNER);
        assertEquals(2, counts.countUnpaidShopPayableMonths(OWNER));
    }

    @Test
    void couponsOrdersAndReservations() {
        db.update("insert into sms_coupon(id,member_id,coupon_type) values (1,?,0),(2,?,0)", OWNER, OTHER);
        coupon(1, 1, 0, 0, "now() + interval 1 day");
        coupon(2, 1, 0, 0, "null");
        coupon(3, 1, 0, 0, "now() - interval 1 day");
        coupon(4, 1, 1, 0, "now() + interval 1 day");
        coupon(5, 1, 0, 2, "now() + interval 1 day");
        coupon(6, 2, 0, 0, "now() + interval 1 day");
        assertEquals(2, counts.countUsableShopCoupons(OWNER));

        for (int status = 0; status <= 6; status++) order(status, SHOP, status, 1, null);
        order(7, SHOP, 4, 2, null);
        order(8, SHOP, 5, 3, null);
        order(9, SHOP, 1, 1, "premium_template");
        order(10, OTHER_SHOP, 1, 1, null);
        order(11, OWNER, 1, 1, null); // mms_merchant_id 是店铺行 ID,不是会员 ID
        assertEquals(6, counts.countUnfinishedShopOrders(OWNER));

        reservation(1, OWNER, "BOOKED");
        reservation(2, OWNER, "CANCELLED");
        reservation(3, OTHER, "BOOKED");
        assertEquals(1, counts.countBookedShopReservations(OWNER));
    }

    @Test
    void dueDeregistrationClosesShopAndRemovesStaffAccess() {
        due();
        assertEquals(1, deregistration.executeDue(new Date()), () -> failure());

        assertEquals(1, db.queryForObject("select count(*) from mms_merchant where id=? and del_flag=2 and phone is null"
                + " and wechat is null and wechat_qrcode is null and business_license='license' and name='店'", Integer.class, SHOP));
        assertEquals(1, db.queryForObject("select count(*) from mms_merchant where id=? and del_flag=0"
                + " and phone='13800000000'", Integer.class, OTHER_SHOP), "别人的店不受影响");
        assertEquals(Map.of("del_flag", 2, "role", "player"),
                db.queryForMap("select del_flag, role from ums_member where id=?", OWNER));
        assertEquals(List.of("REVOKED"), db.queryForList("select status from merchant_operator", String.class));
        assertEquals(List.of("REVOKED"), db.queryForList("select status from merchant_operator_invite", String.class));
    }

    @Test
    void failureAfterShopDeletionRestoresShopStaffAndMember() {
        due();
        doThrow(new IllegalStateException("synthetic-failure")).when(community).deleteAccountMentions(anyLong());

        assertEquals(0, deregistration.executeDue(new Date()));

        assertEquals(1, db.queryForObject("select count(*) from mms_merchant where id=? and del_flag=0"
                + " and phone='13800000000' and wechat='shop-wx'", Integer.class, SHOP));
        assertEquals(Map.of("del_flag", 0, "role", "merchant"),
                db.queryForMap("select del_flag, role from ums_member where id=?", OWNER));
        assertEquals(List.of("ACTIVE"), db.queryForList("select status from merchant_operator", String.class));
        assertTrue(failure().contains("执行异常:IllegalStateException"), this::failure);
    }

    @Test
    void outstandingItemAtExecutionKeepsShopOpen() {
        due();
        offer(1, OWNER, 1, "null");
        assertEquals(0, deregistration.executeDue(new Date()));
        assertTrue(failure().contains("店铺还有 1 个路线承接没退出"), this::failure);
        assertEquals(0, db.queryForObject("select del_flag from mms_merchant where id=?", Integer.class, SHOP));
    }

    private void due() {
        db.update("insert into account_deregistration(id,member_id,status,apply_time,execute_after,create_time)"
                + " values (9,?,'PENDING',now()-interval 8 day,now()-interval 1 minute,now()-interval 8 day)", OWNER);
        db.update("insert into merchant_operator(merchant_id,operator_member_id,role_code,status,accepted_at,create_time)"
                + " values (?,?,'MERCHANT_MANAGER','ACTIVE',now(),now())", SHOP, STAFF);
        db.update("insert into merchant_operator_invite(merchant_id,role_code,token_hash,status,invited_by_member_id,"
                + "invited_at,expires_at,create_time) values (?,'MERCHANT_CHECKIN',?,'PENDING',?,now(),now(),now())",
                SHOP, "a".repeat(64), OWNER);
    }

    private String failure() {
        return db.queryForList("select status, failure_reason from account_deregistration").toString();
    }

    private void shop(long id, long owner) {
        db.update("insert into mms_merchant(id,member_id,name,phone,wechat,wechat_qrcode,business_license,status,"
                + "account_status,del_flag) values (?,?,'店','13800000000','shop-wx','qr','license',1,1,0)", id, owner);
    }

    private void offer(long id, long merchant, int status, String validEnd) {
        db.update("insert into merchant_chapter_offer(id,topic_id,chapter_id,merchant_id,status,terms_mode,valid_end)"
                + " values (?,10,?,?,?,'TRAFFIC'," + validEnd + ")", id, id, merchant, status);
    }

    private void deposit(long id, String toType, long to, int status) {
        db.update("insert into coop_invite(id,invite_type,from_type,from_id,to_type,to_id,deposit_status,deposit_out_trade_no)"
                + " values (?,1,'merchant',1,?,?,?,?)", id, toType, to, status, "DEP" + id);
    }

    private void registration(long id, int ownerType, long owner, int payment, int state, String payable) {
        db.update("insert into cms_registration(id,registration_no,owner_type,owner_id,ticket_id,ticket_price,member_id,"
                + "original_amount,total_amount,payable_amount,payment_status,registration_status,pay_expire_time)"
                + " values (?,?,?,?,1,68.00,900,68.00,68.00,?,?,?,now())", id, "N" + id, ownerType, owner,
                new java.math.BigDecimal(payable), payment, state);
    }

    private void refund(long registration, String amount) {
        db.update("insert into refund_application(source_type,source_id,member_id,refund_amount,status,del_flag)"
                + " values ('registration',?,900,?,1,0)", registration, new java.math.BigDecimal(amount));
    }

    private void share(long id, String source, long sourceId, String receiverType, long receiver, int status, Long club) {
        db.update("insert into settlement_detail(id,batch_id,merchant_id,source_type,source_id,receiver_type,receiver_id,"
                + "settlement_amount,status,idempotency_key,club_id) values (?,0,?,?,?,?,?,60.00,?,?,?)",
                id, receiver, source, sourceId, receiverType, receiver, status, "K" + id, club);
    }

    private void payable(long id, long merchant, String amount, String type, String day) {
        db.update("insert into merchant_payable(redemption_id,topic_id,chapter_id,merchant_member_id,"
                + "per_head_fee_snapshot,amount,entry_type,idempotency_key,create_time) values (?,1,1,?,10.00,?,?,?,?)",
                id, merchant, new java.math.BigDecimal(amount), type, "P" + id, day + " 12:00:00");
    }

    private void coupon(long id, long coupon, int used, int deleted, String end) {
        db.update("insert into sms_coupon_history(id,coupon_id,member_id,coupon_code,use_status,del_flag,end_time)"
                + " values (?,?,900,?,?,?," + end + ")", id, coupon, "C" + id, used, deleted);
    }

    private void order(long no, long shop, int status, int aftersale, String biz) {
        db.update("insert into oms_order(order_sn,member_id,mms_merchant_id,status,aftersale_status,biz_type)"
                + " values (?,900,?,?,?,?)", "S" + no, shop, status, aftersale, biz);
    }

    private void reservation(long unit, long merchant, String status) {
        db.update("insert into explore_bundle_reservation(unit_id,registration_id,holder_member_id,chapter_id,offer_id,"
                + "merchant_id,start_at,status,idempotency_key,request_fingerprint,create_time)"
                + " values (?,1,900,1,1,?,now(),?,?,?,now())", unit, merchant, status, "R" + unit, "f".repeat(64));
    }
}
