package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.IRefundService;
import com.chengyinhub.business.util.RefundPolicy;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * check-1104 j1 F7:取消前要看到这一单退多少。订单详情下发 cancelRefundAmount =
 * 微信实付 × 当前档位比例(向下取分),与自助取消实际退款同一公式(RefundPolicy.applyCashRatio,
 * TeamGroupServiceImpl.refundOne 走的就是它)。
 */
class RegistrationCancelRefundAmountTest {

    private static final Long REG = 8101L;
    private static final Long ACTIVITY = 901L;
    private static final Long MEMBER = 99L;
    private static final long HOUR = 3600_000L;

    private com.chengyinhub.business.service.IMmsMerchantService shops;
    private java.util.List<java.util.Map<String, Object>> parentCounts;
    private Long activityOwner;

    private CmsRegistration detail(long startsInMs, String wechatCash, String parentOrderNo) {
        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        ICmsActivityService activities = mock(ICmsActivityService.class);
        ApiRegistrationController controller = new ApiRegistrationController() {
            @Override public Long getAppUserId() { return MEMBER; }
        };
        CmsRegistration row = new CmsRegistration();
        row.setId(REG);
        row.setMemberId(MEMBER);
        row.setOwnerType(2L);
        row.setOwnerId(ACTIVITY);
        row.setRegistrationStatus(2);
        row.setPaymentStatus(2);
        row.setVerificationStatus(0);
        row.setPayableAmount(new BigDecimal(wechatCash));
        row.setWechatPaymentAmount(new BigDecimal(wechatCash));
        row.setParentOrderNo(parentOrderNo);
        CmsActivity activity = new CmsActivity();
        activity.setId(ACTIVITY);
        activity.setStartDate(new Date(System.currentTimeMillis() + startsInMs));
        activity.setMemberId(activityOwner);
        when(registrations.selectCmsRegistrationById(REG)).thenReturn(row);
        when(activities.selectCmsActivityById(ACTIVITY)).thenReturn(activity);
        if (parentCounts != null) {
            when(registrations.countByParentOrderNos(org.mockito.ArgumentMatchers.any())).thenReturn(parentCounts);
        }
        ReflectionTestUtils.setField(RegistrationQueryTestFixtures.application(controller), "registrationService", registrations);
        ReflectionTestUtils.setField(RegistrationQueryTestFixtures.application(controller), "activityService", activities);
        ReflectionTestUtils.setField(RegistrationQueryTestFixtures.application(controller), "refundService", mock(IRefundService.class));
        ReflectionTestUtils.setField(RegistrationQueryTestFixtures.application(controller), "cancellationReadService",
                mock(com.chengyinhub.business.service.support.RegistrationCancellationReadService.class));
        if (shops != null) {
            ReflectionTestUtils.setField(RegistrationQueryTestFixtures.application(controller), "mmsMerchantService", shops);
        }
        assertEquals(200, RegistrationQueryTestFixtures.wire(controller).getRegistrationDetail(String.valueOf(REG)).get("code"));
        return row;
    }

    @Test
    void moreThan24HoursBeforeStartShowsTheFullCash() {
        assertEquals(new BigDecimal("69.90"), detail(72 * HOUR, "69.90", null).getCancelRefundAmount());
    }

    @Test
    void within24HoursShowsHalfRoundedDownLikeTheRealRefund() {
        assertEquals(new BigDecimal("19.50"), detail(12 * HOUR, "39.00", null).getCancelRefundAmount());
        assertEquals(new BigDecimal("19.49"), detail(12 * HOUR, "38.99", null).getCancelRefundAmount(),
                "向下取分,与 TeamGroupServiceImpl 实退同一公式");
        assertEquals(RefundPolicy.applyCashRatio(new BigDecimal("38.99"), new BigDecimal("0.5")), new BigDecimal("19.49"));
    }

    @Test
    void afterStartOrMultiTicketChildShowsNoAmount() {
        assertNull(detail(-HOUR, "39.00", null).getCancelRefundAmount(), "开始后不可退,不出金额");
        assertNull(detail(72 * HOUR, "39.00", "P-1").getCancelRefundAmount(), "多票从单不代表整单现金,不推算");
    }

    /** check-1104 j1 F14:商家自己发的场次,订单「主办方」写店铺名,不写「城瘾用户」。 */
    @Test
    void merchantOwnActivityOrderNamesTheShop() {
        shops = mock(com.chengyinhub.business.service.IMmsMerchantService.class);
        com.chengyinhub.business.domain.MmsMerchant shop = new com.chengyinhub.business.domain.MmsMerchant();
        shop.setName("梧桐里书房");
        shop.setStatus(1L);
        shop.setAccountStatus(1L);
        shop.setDelFlag(0);
        when(shops.selectMmsMerchantByMemberId(990005L)).thenReturn(shop);
        activityOwner = 990005L;
        assertEquals("梧桐里书房", detail(72 * HOUR, "39.00", null).getOrganizerName());
    }

    /** rig 2026-11-04:新下单路径单票也带 parent_order_no。父单下只有这一张 = 单票单,照样给金额;多张不推算。 */
    @Test
    void singleTicketOrderWithParentOrderNoStillShowsAmount() {
        java.util.Map<String, Object> one = new java.util.HashMap<>();
        one.put("parentOrderNo", "P1");
        one.put("cnt", 1L);
        parentCounts = java.util.List.of(one);
        assertEquals(new BigDecimal("19.50"), detail(12 * HOUR, "39.00", "P1").getCancelRefundAmount());
        one.put("cnt", 2L);
        assertNull(detail(12 * HOUR, "39.00", "P1").getCancelRefundAmount(), "多票单整单退,不在读侧推算");
    }

    /** Apple 收款的自玩票:不再承诺「原路退回 ¥X」,改成去找 Apple 的那句话;安卓单与读不到标记时照旧。 */
    @Test
    void applePaidPassShowsWhereToAskInsteadOfPromisingMoney() {
        com.chengyinhub.business.platformpass.SelfPlayXpayService xpay =
                mock(com.chengyinhub.business.platformpass.SelfPlayXpayService.class);
        when(xpay.appleRefundText()).thenReturn("去找 Apple");
        when(xpay.isApplePaid(REG)).thenReturn(true);
        CmsRegistration apple = selfPlayDetail(xpay, true, false);
        assertEquals("去找 Apple", apple.getRefundInfo().reason);
        assertEquals(false, apple.getRefundInfo().refundable);
        assertEquals(true, apple.getAppleRefund());
        assertNull(apple.getCancelRefundAmount());

        CmsRegistration started = selfPlayDetail(xpay, true, true);
        assertEquals("已开始游玩，不可退款", started.getRefundInfo().reason, "本来就不可退的单不改说法");
        assertNull(started.getAppleRefund());

        when(xpay.isApplePaid(REG)).thenReturn(false);
        assertEquals(true, selfPlayDetail(xpay, true, false).getRefundInfo().refundable);
        when(xpay.isApplePaid(REG)).thenThrow(new IllegalStateException("column missing"));
        assertEquals(new BigDecimal("29.00"), selfPlayDetail(xpay, true, false).getCancelRefundAmount());
    }

    private CmsRegistration selfPlayDetail(com.chengyinhub.business.platformpass.SelfPlayXpayService xpay,
                                           boolean inWindow, boolean routeStarted) {
        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        com.chengyinhub.business.service.ICmsTopicService topics =
                mock(com.chengyinhub.business.service.ICmsTopicService.class);
        com.chengyinhub.business.service.ICmsRegistrationScanService scans =
                mock(com.chengyinhub.business.service.ICmsRegistrationScanService.class);
        com.chengyinhub.business.service.support.RegistrationCancellationReadService facts =
                mock(com.chengyinhub.business.service.support.RegistrationCancellationReadService.class);
        ApiRegistrationController controller = new ApiRegistrationController() {
            @Override public Long getAppUserId() { return MEMBER; }
        };
        CmsRegistration row = new CmsRegistration();
        row.setId(REG);
        row.setMemberId(MEMBER);
        row.setOwnerType(1L);
        row.setOwnerId(500L);
        row.setPurchaseKind(com.chengyinhub.common.constant.PurchaseKind.SELF_PLAY_PASS);
        row.setRegistrationStatus(2);
        row.setPaymentStatus(2);
        row.setVerificationStatus(0);
        row.setPayableAmount(new BigDecimal("29.00"));
        row.setWechatPaymentAmount(new BigDecimal("29.00"));
        row.setRefundPolicyCode(com.chengyinhub.common.constant.RefundPolicyCode.PURCHASE_7D_UNSTARTED);
        row.setRefundDeadline(new Date(System.currentTimeMillis() + (inWindow ? HOUR : -HOUR)));
        com.chengyinhub.business.domain.CmsTopic topic = new com.chengyinhub.business.domain.CmsTopic();
        topic.setId(500L);
        when(registrations.selectCmsRegistrationById(REG)).thenReturn(row);
        when(topics.selectCmsTopicById(500L)).thenReturn(topic);
        when(facts.routeStarted(row)).thenReturn(routeStarted);
        Object application = RegistrationQueryTestFixtures.application(controller);
        ReflectionTestUtils.setField(application, "registrationService", registrations);
        ReflectionTestUtils.setField(application, "topicService", topics);
        ReflectionTestUtils.setField(application, "registrationScanService", scans);
        ReflectionTestUtils.setField(application, "refundService", mock(IRefundService.class));
        ReflectionTestUtils.setField(application, "cancellationReadService", facts);
        ReflectionTestUtils.setField(application, "selfPlayXpay", xpay);
        assertEquals(200, RegistrationQueryTestFixtures.wire(controller).getRegistrationDetail(String.valueOf(REG)).get("code"));
        return row;
    }

    /** 点退款:Apple 收款的单在进入取消事务之前就被拦下,报名资格不动。 */
    @Test
    void cancelRefundStopsBeforeTheCancellationTransactionForAppleOrders() {
        com.chengyinhub.business.platformpass.SelfPlayXpayService xpay =
                mock(com.chengyinhub.business.platformpass.SelfPlayXpayService.class);
        com.chengyinhub.business.service.ITeamGroupService teams =
                mock(com.chengyinhub.business.service.ITeamGroupService.class);
        ApiRegistrationController controller = new ApiRegistrationController() {
            @Override public Long getAppUserId() { return MEMBER; }
        };
        ReflectionTestUtils.setField(controller, "selfPlayXpay", xpay);
        ReflectionTestUtils.setField(controller, "teamGroupService", teams);
        ReflectionTestUtils.setField(controller, "cancellationReadService",
                mock(com.chengyinhub.business.service.support.RegistrationCancellationReadService.class));
        org.mockito.Mockito.doThrow(new com.chengyinhub.business.platformpass.SelfPlayXpayException(
                "APPLE_REFUND", "去找 Apple")).when(xpay).requirePlayerRefundAllowed(MEMBER, REG);
        assertEquals("去找 Apple", controller.cancelRefund(String.valueOf(REG)).get("msg"));
        org.mockito.Mockito.verifyNoInteractions(teams);
    }
}
