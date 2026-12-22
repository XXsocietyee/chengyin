package com.chengyinhub.business.it;

import com.chengyinhub.business.appleauth.AppleDeregistrationProofService;
import com.chengyinhub.business.appleauth.AppleLoginNonceService;
import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.domain.vo.DeregistrationStatusVO;
import com.chengyinhub.business.mapper.AccountDeregistrationMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.mapper.OmsOrderMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.business.service.ICashWithdrawService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IPerkLedgerService;
import com.chengyinhub.business.service.IRoamHangoutService;
import com.chengyinhub.business.service.IUmsMemberWithdrawalService;
import com.chengyinhub.business.service.impl.AccountDeregistrationServiceImpl;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.UmsMemberServiceImpl;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.apple.FakeAppleIdentity;
import com.chengyinhub.framework.web.service.SmsVerificationService;
import com.chengyinhub.framework.web.service.WechatReconfirmationService;
import com.chengyinhub.system.service.ISysConfigService;
import com.chengyinhub.web.controller.api.ApiAccountDeregistrationController;
import jakarta.servlet.http.HttpServletRequest;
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

import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 只用 Apple 登录的账号在 App 内注销:真 MySQL(base schema + 原迁移 + 生产 mapper XML)、真注销服务、真会员服务、
 * 真 Apple 证明服务(假 Apple JWKS,内存 nonce)。验证 precheck 回报、拒绝时库里零变化、通过后 7 天冷静期、丢包重放。
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class DeregistrationAppleProofMySqlIT {
    private static final String SUITE = "deregister_apple_proof";
    private static final long APPLE_ONLY = 4401L;
    private static final long APP_WECHAT = 4402L;
    private static final long PHONE = 4403L;
    private static final long APPLE_TWO = 4404L;
    private static final String CLIENT_ID = "com.example.app";
    private static final String SUB = "fixture-sub-4401";
    private static final String SUB_TWO = "fixture-sub-4404";

    private DriverManagerDataSource dataSource;
    private JdbcTemplate db;
    private AccountDeregistrationServiceImpl deregistration;
    private ApiAccountDeregistrationController controller;
    private AppleLoginNonceService nonces;
    private FakeAppleIdentity apple;
    private final long[] current = new long[1];

    @BeforeAll
    void setUp() throws Exception {
        dataSource = P0AcceptanceSchema.dataSource(SUITE);
        db = new JdbcTemplate(dataSource);
        P0AcceptanceSchema.baseTables(db, "account_deregistration", "ums_member", "cms_registration", "oms_order",
                "refund_application", "ums_member_withdrawal", "member_cash_withdraw", "merchant_lead",
                "ums_member_address", "ums_member_points_detail", "sys_config", "club", "sys_job");
        P0AcceptanceSchema.migrations(dataSource, "migration_app_open_id.sql",
                "migration_20261110_platform_pass.sql", "migration_20261113_platform_pass_hardening.sql",
                "migration_wechat_identity_unique_20261013.sql", "migration_ums_member_identity_20260919.sql",
                "migration_20260930_registration_first_successful_scan.sql",
                "migration_20260821_commerce_order_idempotency.sql",
                "migration_business_audit_event_20260823.sql",
                "migration_club_role_membership_20260823.sql",
                "migration_wx_payment_callback_inbox_outbox_20260725.sql",
                "migration_20261024_wx_verified_payment_fact.sql",
                "migration_20261024_clm_commerce_payment_proof.sql",
                "migration_20261219_apple_token.sql");

        SqlSessionTemplate sql = P0AcceptanceSchema.sql(dataSource, "AccountDeregistrationMapper", "UmsMemberMapper",
                "CmsRegistrationMapper", "OmsOrderMapper");
        DataSourceTransactionManager tx = new DataSourceTransactionManager(dataSource);
        IAppSessionRegistryService sessions = mock(IAppSessionRegistryService.class);
        when(sessions.beginMemberMutation(anyLong())).thenReturn("apple-proof-mutation");
        deregistration = new AccountDeregistrationServiceImpl();
        ReflectionTestUtils.setField(deregistration, "deregistrationMapper", sql.getMapper(AccountDeregistrationMapper.class));
        ReflectionTestUtils.setField(deregistration, "joinedAccounts",
                new com.chengyinhub.business.service.impl.JoinedAccounts(sql.getMapper(AccountDeregistrationMapper.class)));
        ReflectionTestUtils.setField(deregistration, "memberMapper", sql.getMapper(UmsMemberMapper.class));
        ReflectionTestUtils.setField(deregistration, "orderMapper", sql.getMapper(OmsOrderMapper.class));
        ReflectionTestUtils.setField(deregistration, "registrationMapper", sql.getMapper(CmsRegistrationMapper.class));
        ReflectionTestUtils.setField(deregistration, "transactionManager", tx);
        ClubMapper clubs = mock(ClubMapper.class);
        when(clubs.selectClubsByMemberId(anyLong())).thenReturn(Collections.emptyList());
        MmsMerchantMapper merchants = mock(MmsMerchantMapper.class);
        when(merchants.selectMmsMerchantList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(deregistration, "clubMapper", clubs);
        ReflectionTestUtils.setField(deregistration, "merchantMapper", merchants);
        ReflectionTestUtils.setField(deregistration, "perkLedgerService", mock(IPerkLedgerService.class));
        ReflectionTestUtils.setField(deregistration, "cashWithdrawService", mock(ICashWithdrawService.class));
        ReflectionTestUtils.setField(deregistration, "memberWithdrawalService", mock(IUmsMemberWithdrawalService.class));
        ReflectionTestUtils.setField(deregistration, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(deregistration, "appSessionRegistryService", sessions);
        ReflectionTestUtils.setField(deregistration, "communityPostMapper", mock(CommunityPostMapper.class));
        ReflectionTestUtils.setField(deregistration, "roamHangoutService", mock(IRoamHangoutService.class));
        ReflectionTestUtils.setField(deregistration, "imService", mock(IImService.class));

        UmsMemberServiceImpl members = new UmsMemberServiceImpl();
        ReflectionTestUtils.setField(members, "umsMemberMapper", sql.getMapper(UmsMemberMapper.class));

        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("apple.clientId")).thenReturn(CLIENT_ID);
        when(config.selectConfigByKey(AppleLoginNonceService.CONFIG_KEY)).thenReturn("off");
        RedisCache redis = mock(RedisCache.class);
        Set<String> keys = new HashSet<>();
        when(redis.incrementWithinWindow(anyString(), anyInt(), eq(TimeUnit.SECONDS))).thenReturn(1L);
        doAnswer(inv -> keys.add(inv.getArgument(0))).when(redis).setCacheObject(anyString(), any(), anyInt(), eq(TimeUnit.SECONDS));
        when(redis.deleteObject(anyString())).thenAnswer(inv -> keys.remove((String) inv.getArgument(0)));
        nonces = new AppleLoginNonceService();
        ReflectionTestUtils.setField(nonces, "redisCache", redis);
        ReflectionTestUtils.setField(nonces, "configService", config);

        IConsentRecordService consents = mock(IConsentRecordService.class);
        ConsentRecord agreed = new ConsentRecord();
        agreed.setEventType("AGREE");
        agreed.setDocVersion("v2.0");
        when(consents.latest(anyLong(), eq("account_cancellation_notice"), eq("account_cancel"))).thenReturn(agreed);
        ComplianceProperties compliance = new ComplianceProperties();
        compliance.setDocVersions(Collections.singletonMap("account_cancellation_notice", "v2.0"));

        controller = new ApiAccountDeregistrationController() {
            @Override
            public Long getAppUserId() {
                return current[0];
            }
        };
        ReflectionTestUtils.setField(controller, "deregistrationService", deregistration);
        ReflectionTestUtils.setField(controller, "umsMemberService", members);
        ReflectionTestUtils.setField(controller, "smsVerificationService", mock(SmsVerificationService.class));
        ReflectionTestUtils.setField(controller, "wechatReconfirmationService", mock(WechatReconfirmationService.class));
        ReflectionTestUtils.setField(controller, "consentRecordService", consents);
        ReflectionTestUtils.setField(controller, "complianceProperties", compliance);
        ReflectionTestUtils.setField(controller, "appleTokenService", mock(AppleTokenService.class));
        ReflectionTestUtils.setField(controller, "appleProofService", new AppleDeregistrationProofService(config, nonces));
        apple = new FakeAppleIdentity();
    }

    @AfterAll
    void dropSchema() {
        if (apple != null) {
            apple.close();
        }
        if (db != null) {
            P0AcceptanceSchema.drop(db, SUITE);
        }
    }

    @BeforeEach
    void fixtures() {
        db.update("delete from account_deregistration");
        db.update("delete from ums_member");
        // 与 /login/apple、/login/wechat/app 新建会员一致:phone 为空串,没有 wx_open_id。
        member(APPLE_ONLY, "", null, null, SUB);
        member(APP_WECHAT, "", null, "fixture-app-openid", null);
        member(PHONE, "13800000000", null, null, "fixture-sub-4403");
        member(APPLE_TWO, "", null, null, SUB_TWO);
    }

    @Test
    void precheckAnswersAppleAndWechatAppFromTheRealRow() {
        assertEquals("APPLE", deregistration.precheck(APPLE_ONLY).getVerificationMethod());
        assertEquals("WECHAT_APP", deregistration.precheck(APP_WECHAT).getVerificationMethod());
        assertEquals("SMS", deregistration.precheck(PHONE).getVerificationMethod());
        db.update("update ums_member set wx_open_id = 'fixture-mini-openid' where id = ?", APPLE_ONLY);
        assertEquals("WECHAT", deregistration.precheck(APPLE_ONLY).getVerificationMethod());
        assertEquals(java.util.Arrays.asList("WECHAT", "APPLE"), deregistration.precheck(APPLE_ONLY).getAvailableMethods());
        assertEquals(java.util.Collections.singletonList("SMS"), deregistration.precheck(PHONE).getAvailableMethods());
    }

    @Test
    void refusedAppleProofsLeaveTheDatabaseUntouched() {
        current[0] = APPLE_ONLY;
        Map<String, Object> before = memberRow(APPLE_ONLY);
        String other = nonces.issue("ip");
        assertCode("DEREGISTER_APPLE_WRONG_ACCOUNT", apply(token(SUB_TWO, other, 0), other));
        String old = nonces.issue("ip");
        assertCode("DEREGISTER_APPLE_PROOF_EXPIRED", apply(token(SUB, old, 6 * 60_000), old));
        String raw = nonces.issue("ip");
        assertCode("DEREGISTER_APPLE_NONCE_MISSING", apply(token(SUB, raw, 0), null));
        assertCode("DEREGISTER_APPLE_NONCE_MISSING", apply(apple.token(CLIENT_ID, SUB, System.currentTimeMillis(), null), raw));

        assertEquals(0, count(APPLE_ONLY));
        assertEquals(before, memberRow(APPLE_ONLY));
    }

    @Test
    void freshAppleProofStartsTheSevenDayCoolingOffAndALostAnswerIsReplayed() {
        current[0] = APPLE_ONLY;
        String raw = nonces.issue("ip");
        String token = token(SUB, raw, 0);
        AjaxResult result = apply(token, raw);
        assertEquals(200, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
        assertEquals("PENDING", ((DeregistrationStatusVO) result.get(AjaxResult.DATA_TAG)).getStatus());
        assertEquals(1, count(APPLE_ONLY));
        Map<String, Object> row = db.queryForMap("select status, timestampdiff(second, apply_time, execute_after) as cooling,"
                + " apply_time >= now() - interval 1 minute as fresh from account_deregistration where member_id = ?", APPLE_ONLY);
        assertEquals("PENDING", row.get("status"));
        assertEquals(7L * 86_400L, ((Number) row.get("cooling")).longValue());
        assertEquals(1L, ((Number) row.get("fresh")).longValue());
        assertEquals("PENDING", db.queryForObject("select deregister_status from ums_member where id = ?", String.class, APPLE_ONLY));

        // 回包丢失后重试:不再要求新证明(同一 token/nonce 已用过也照样拿回 PENDING),不产生第二条申请。
        AjaxResult replay = apply(token, raw);
        assertEquals(200, replay.get(AjaxResult.CODE_TAG));
        assertEquals(1, count(APPLE_ONLY));

        // 同一 nonce 拿去给另一个 Apple 账号:一次性,拒绝且不写库。
        current[0] = APPLE_TWO;
        assertCode("DEREGISTER_APPLE_NONCE_USED", apply(token(SUB_TWO, raw, 0), raw));
        assertEquals(0, count(APPLE_TWO));
    }

    private AjaxResult apply(String identityToken, String rawNonce) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("198.51.100.20");
        return controller.apply(null, null, "apple-proof-request-" + current[0], null, identityToken, rawNonce, request);
    }

    private String token(String sub, String raw, long ageMillis) {
        return apple.token(CLIENT_ID, sub, System.currentTimeMillis() - ageMillis - 1_000, AppleLoginNonceService.sha256Hex(raw));
    }

    private void assertCode(String expected, AjaxResult result) {
        assertEquals(500, result.get(AjaxResult.CODE_TAG), String.valueOf(result));
        assertEquals(expected, result.get("errorCode"));
    }

    private int count(long memberId) {
        return db.queryForObject("select count(*) from account_deregistration where member_id = ?", Integer.class, memberId);
    }

    private Map<String, Object> memberRow(long memberId) {
        return db.queryForMap("select phone, apple_id, app_open_id, del_flag, deregister_status, deregister_apply_time,"
                + " deregister_execute_after, update_time from ums_member where id = ?", memberId);
    }

    private void member(long id, String phone, String wxOpenId, String appOpenId, String appleId) {
        db.update("insert into ums_member(id, user_type, role, phone, nickname, status, del_flag, wx_open_id, app_open_id,"
                + " apple_id, balance, point, create_time) values (?, 1, 'player', ?, 'fixture', 1, 0, ?, ?, ?, 0, 0, now())",
                id, phone, wxOpenId, appOpenId, appleId);
    }
}
