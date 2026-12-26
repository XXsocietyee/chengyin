package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.MemberCapability;
import com.chengyinhub.business.domain.dto.RegistrationQuoteResult;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.SelfPlayXpayProperties;
import com.chengyinhub.business.platformpass.SelfPlayXpayService;
import com.chengyinhub.business.platformpass.XpayGateway;
import com.chengyinhub.business.platformpass.mapper.SelfPlayXpayMapper;
import com.chengyinhub.business.service.IProductRoleService;
import com.chengyinhub.business.service.IWeChatMiniSessionService;
import com.chengyinhub.common.constant.PurchaseKind;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IWechatPayService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 新建报名实时门禁的直接红绿覆盖。
 *
 * 门禁的生产 seam:①主题自玩单按实时 selfPlayPrice + 支付可用性判是否放行;②普通单必须带报价签名、
 * 且服务端重算报价的签名要与客户端一致(失败读回 = 挡住已过期的价格);③需付款的单才校验支付可用性,
 * 零元单即使支付不可用也放行。全部走 Mockito 打桩三个协作者,不碰数据库,可本机稳定重放。
 */
class RegistrationOrderCreateGateImplTest {

    private final ICmsRegistrationService registrationService = mock(ICmsRegistrationService.class);
    private final ICmsTopicService topicService = mock(ICmsTopicService.class);
    private final IWechatPayService wechatPayService = mock(IWechatPayService.class);
    private final IMerchantBusinessStatusService merchantBusinessStatusService =
            mock(IMerchantBusinessStatusService.class);
    private final ICmsActivityService activityService = mock(ICmsActivityService.class);
    private final ICapabilityService capabilityService = mock(ICapabilityService.class);

    private RegistrationOrderCreateGateImpl gate() {
        RegistrationOrderCreateGateImpl gate = new RegistrationOrderCreateGateImpl();
        ReflectionTestUtils.setField(gate, "registrationService", registrationService);
        ReflectionTestUtils.setField(gate, "topicService", topicService);
        ReflectionTestUtils.setField(gate, "wechatPayService", wechatPayService);
        ReflectionTestUtils.setField(gate, "merchantBusinessStatusService", merchantBusinessStatusService);
        ReflectionTestUtils.setField(gate, "activityService", activityService);
        ReflectionTestUtils.setField(gate, "capabilityService", capabilityService);
        com.chengyinhub.business.mapper.UmsMemberMapper members = mock(com.chengyinhub.business.mapper.UmsMemberMapper.class);
        com.chengyinhub.business.mapper.UmsMemberAddressMapper participants = mock(com.chengyinhub.business.mapper.UmsMemberAddressMapper.class);
        com.chengyinhub.business.domain.UmsMember member = new com.chengyinhub.business.domain.UmsMember();
        member.setPhone("13800000000");
        when(members.selectUmsMemberById(any())).thenReturn(member);
        when(participants.selectOwnedAddressList(any())).thenAnswer(call -> {
            com.chengyinhub.business.domain.UmsMemberAddress participant = new com.chengyinhub.business.domain.UmsMemberAddress();
            participant.setMemberId(call.getArgument(0)); participant.setFullName("报名人"); participant.setDelFlag(0);
            return java.util.List.of(participant);
        });
        ReflectionTestUtils.setField(gate, "umsMemberMapper", members);
        ReflectionTestUtils.setField(gate, "umsMemberAddressMapper", participants);
        return gate;
    }

    /** 真实的 SelfPlayXpayService:门禁与路由必须走同一个判定,所以这里不打桩判定本身。 */
    private SelfPlayXpayService xpayService(String goods, boolean credentials, boolean platformOwned) {
        SelfPlayXpayProperties props = new SelfPlayXpayProperties();
        props.setEnabled(true);
        props.setGoods(goods);
        PlatformPassProperties pass = new PlatformPassProperties();
        if (credentials) {
            pass.getXpay().setEnabled(true);
            pass.getXpay().setOfferId("offer-1");
            pass.getXpay().setAppKey("app-key");
            pass.getXpay().setEnv(1);
        }
        SelfPlayXpayService service = new SelfPlayXpayService(mock(SelfPlayXpayMapper.class), props, pass);
        IProductRoleService roles = mock(IProductRoleService.class);
        when(roles.isPlatformOwned(100L)).thenReturn(platformOwned);
        ReflectionTestUtils.setField(service, "roles", roles);
        ReflectionTestUtils.setField(service, "xpay", mock(XpayGateway.class));
        ReflectionTestUtils.setField(service, "miniSessions", mock(IWeChatMiniSessionService.class));
        return service;
    }

    private RegistrationOrderCreateGateImpl gateWith(SelfPlayXpayService xpay) {
        RegistrationOrderCreateGateImpl gate = gate();
        ReflectionTestUtils.setField(gate, "selfPlayXpay", xpay);
        return gate;
    }

    private RegistrationRequest topicRequest(long topicId) {
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(1);
        request.setRealName("报名人");
        request.setOwnerId(topicId);
        return request;
    }

    private RegistrationRequest activityRequest(String quoteSign) {
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(2);
        request.setRealName("报名人");
        request.setOwnerId(500L);
        request.setTicketId(9L);
        request.setIsUsePoint(0);
        request.setQuoteSign(quoteSign);
        return request;
    }

    private CmsTopic topicWithPrice(BigDecimal price) {
        CmsTopic topic = new CmsTopic();
        topic.setSelfPlayPrice(price);
        return topic;
    }

    private RegistrationQuoteResult quote(String sign, BigDecimal payAmount) {
        RegistrationQuoteResult result = new RegistrationQuoteResult();
        result.setQuoteSign(sign);
        result.setPayAmount(payAmount);
        return result;
    }

    private void stubQuote(RegistrationQuoteResult result) {
        // 门禁现在必须用完整请求重算(才能读到 offerCode 等促销意图),6 参版本不再被调用。
        when(registrationService.quoteRegistration(eq(7L), any(RegistrationRequest.class)))
                .thenReturn(result);
    }

    // ===== 主题自玩单(ownerType=1) =====

    @Test
    void paidTopicBlockedWhenPaymentUnavailable() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(false);

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, topicRequest(100L)));
        assertEquals(503, ex.getCode());
    }

    @Test
    void paidTopicRejectsExplicitIosWhileXpayOff() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("ios");

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, request));
        assertEquals(403, ex.getCode());
        assertEquals("iOS 暂不支持购买该票种", ex.getMessage());

        // 带报价签名且虚拟支付未映射该价位时同样拒绝
        stubQuote(quote("MATCH", new BigDecimal("19.90")));
        request.setQuoteSign("MATCH");
        RegistrationOrderCreateGateImpl gateWithUnmappedXpay = gateWith(xpayService("2990=goods_2990", true, true));
        RegistrationCheckoutException unmappedEx = assertThrows(RegistrationCheckoutException.class,
                () -> gateWithUnmappedXpay.validate(7L, request));
        assertEquals(403, unmappedEx.getCode());
    }

    @Test
    void paidTopicAllowsIosWhenSelfPlayXpayReadyWithAndWithoutQuoteSign() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        stubQuote(quote("MATCH", new BigDecimal("19.90")));

        RegistrationOrderCreateGateImpl gate = gateWith(xpayService("1990=goods_1990", true, true));

        RegistrationRequest withoutSign = topicRequest(100L);
        withoutSign.setClientPlatform("ios");
        assertDoesNotThrow(() -> gate.validate(7L, withoutSign));

        RegistrationRequest withSign = topicRequest(100L);
        withSign.setClientPlatform("iPhone");
        withSign.setQuoteSign("MATCH");
        assertDoesNotThrow(() -> gate.validate(7L, withSign));
    }

    @Test
    void iosCreatorOwnedTopicRejectedEvenWhenPriceMapped() {
        // F1 P0 / F3-1:开关开、价位有道具,但主题不是平台自有 ⇒ 路由会落 JSAPI,门禁必须拒绝
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("ios");

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gateWith(xpayService("1990=goods_1990", true, false)).validate(7L, request));
        assertEquals(403, ex.getCode());
    }

    @Test
    void iosRejectedWhenXpaySigningCredentialsMissing() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("iPhone");

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gateWith(xpayService("1990=goods_1990", false, true)).validate(7L, request));
        assertEquals(403, ex.getCode());
    }

    @Test
    void iosPlatformTopicWithGoodsMappingPassesAndRoutesToXpay() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        SelfPlayXpayService xpay = xpayService("1990=goods_1990", true, true);
        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("ios");

        assertDoesNotThrow(() -> gateWith(xpay).validate(7L, request));

        // 门禁放行的同一张单,路由必须是 XPAY(不会落回 JSAPI)
        CmsRegistration created = new CmsRegistration();
        created.setId(1L);
        created.setOwnerType(1L);
        created.setTopicId(100L);
        created.setPurchaseKind(PurchaseKind.SELF_PLAY_PASS);
        created.setRegistrationStatus(1);
        created.setPaymentStatus(0);
        created.setWechatPaymentAmount(new BigDecimal("19.90"));
        when(xpayMapperOf(xpay).selectByRegistrationId(1L)).thenReturn(null);
        assertEquals(SelfPlayXpayService.Route.XPAY, xpay.routeFor(created));
    }

    @Test
    void androidUnaffectedByXpayEligibility() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("android");

        assertDoesNotThrow(() -> gateWith(xpayService("1990=goods_1990", true, false)).validate(7L, request));
        assertDoesNotThrow(() -> gateWith(xpayService("1990=goods_1990", false, true)).validate(7L, request));
    }

    private static SelfPlayXpayMapper xpayMapperOf(SelfPlayXpayService service) {
        return (SelfPlayXpayMapper) ReflectionTestUtils.getField(service, "mapper");
    }

    @Test
    void paidTopicAllowsAndroidWhileXpayOff() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);
        stubQuote(quote("MATCH", new BigDecimal("19.90")));

        RegistrationRequest request = topicRequest(100L);
        request.setClientPlatform("android");
        request.setQuoteSign("MATCH");

        assertDoesNotThrow(() -> gate().validate(7L, request));
    }

    @Test
    void paidOfflineActivityAllowsExplicitIosJsapiWhileXpayOff() {
        stubQuote(quote("MATCH", new BigDecimal("30.00")));
        when(wechatPayService.isReady()).thenReturn(true);

        RegistrationRequest iosReq = activityRequest("MATCH");
        iosReq.setClientPlatform("iPhone");
        assertDoesNotThrow(() -> gate().validate(7L, iosReq));

        RegistrationRequest lowerIosReq = activityRequest("MATCH");
        lowerIosReq.setClientPlatform("ios");
        assertDoesNotThrow(() -> gate().validate(7L, lowerIosReq));
    }

    @Test
    void paidTopicPassesWhenPaymentReady() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);

        assertDoesNotThrow(() -> gate().validate(7L, topicRequest(100L)));
    }

    @Test
    void freeTopicPassesEvenWhenPaymentUnavailable() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(BigDecimal.ZERO));
        when(wechatPayService.isReady()).thenReturn(false);

        assertDoesNotThrow(() -> gate().validate(7L, topicRequest(100L)));
        // 零元单根本不该去问支付可用性。
        verify(wechatPayService, never()).isReady();
    }

    @Test
    void missingTopicPassesWithoutTouchingPayment() {
        when(topicService.selectCmsTopicById(100L)).thenReturn(null);

        assertDoesNotThrow(() -> gate().validate(7L, topicRequest(100L)));
        verify(wechatPayService, never()).isReady();
    }

    // ===== 营业状态门禁(拍板 2026-09-16 #10) =====

    @Test
    void closedMerchantBlocksTopicOrderWithExplicitMessage() {
        when(merchantBusinessStatusService.isTargetMerchantClosed(1, 100L)).thenReturn(true);

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, topicRequest(100L)));
        assertEquals(423, ex.getCode());
        assertEquals("商家暂停营业，暂不可报名", ex.getMessage());
        assertEquals("MERCHANT_PAUSED", ex.getErrorCode(), "refusal codes 1226 PR 1(3.12):只加机器码");
        // 闭店拒单发生在任何报价/支付判断之前 —— 不得到下游再做无谓查询。
        verify(topicService, never()).selectCmsTopicById(any());
        verify(wechatPayService, never()).isReady();
    }

    @Test
    void closedMerchantBlocksActivityOrderBeforeQuote() {
        when(merchantBusinessStatusService.isTargetMerchantClosed(2, 500L)).thenReturn(true);

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, activityRequest("MATCH")));
        assertEquals(423, ex.getCode());
        verify(registrationService, never()).quoteRegistration(any(), any(), any(), any(), any(), any());
    }

    @Test
    void openMerchantOrderStillFollowsPriceAndPaymentGates() {
        when(merchantBusinessStatusService.isTargetMerchantClosed(1, 100L)).thenReturn(false);
        when(topicService.selectCmsTopicById(100L)).thenReturn(topicWithPrice(new BigDecimal("19.90")));
        when(wechatPayService.isReady()).thenReturn(true);

        assertDoesNotThrow(() -> gate().validate(7L, topicRequest(100L)));
        verify(merchantBusinessStatusService).isTargetMerchantClosed(1, 100L);
    }

    // ===== 普通报名单(ownerType≠1) =====

    @Test
    void activityRejectedWhenQuoteSignMissing() {
        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, activityRequest("   ")));
        assertEquals(400, ex.getCode());
        // 缺签名时不应先去重算报价。
        verify(registrationService, never()).quoteRegistration(any(), any(), any(), any(), any(), any());
    }

    @Test
    void activityRejectedWhenServerRequoteSignDiffers() {
        // 失败读回:客户端签名与服务端重算签名不一致 = 价格已过期,必须挡 409。
        stubQuote(quote("SERVER-FRESH", new BigDecimal("30.00")));
        // 显式打开下游支付可用性闸:mock 默认 isReady()=false,签名闸若被改坏,
        // 请求会先被下游 503 接住,失败信号无法指认是 409 签名闸出了问题。
        // 置为 true 后,负控 mutation 才会精确表现为「预期的 409 未抛出」。
        when(wechatPayService.isReady()).thenReturn(true);

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, activityRequest("CLIENT-STALE")));
        assertEquals(409, ex.getCode());
        assertEquals("价格已更新，请重新确认", ex.getMessage());
        assertEquals(RegistrationOrderCreateGateImpl.PRICE_CHANGED, ex.getErrorCode(), "refusal codes 1226 PR 1(3.3)");
        verify(wechatPayService, never()).isReady();
    }

    @Test
    void activityBlockedWhenPaymentUnavailableForPayableQuote() {
        stubQuote(quote("MATCH", new BigDecimal("30.00")));
        when(wechatPayService.isReady()).thenReturn(false);

        RegistrationCheckoutException ex = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, activityRequest("MATCH")));
        assertEquals(503, ex.getCode());
    }

    @Test
    void activityPassesWhenSignMatchesAndPaymentReady() {
        stubQuote(quote("MATCH", new BigDecimal("30.00")));
        when(wechatPayService.isReady()).thenReturn(true);

        assertDoesNotThrow(() -> gate().validate(7L, activityRequest("MATCH")));
    }

    @Test
    void activityZeroAmountPassesEvenWhenPaymentUnavailable() {
        stubQuote(quote("MATCH", BigDecimal.ZERO));

        assertDoesNotThrow(() -> gate().validate(7L, activityRequest("MATCH")));
        verify(wechatPayService, never()).isReady();
    }

    /** 拍板 2026-10-22:商家可以入团,但不能报名俱乐部活动(主题/活动归属俱乐部即拦)。 */
    @Test
    void merchantCannotSignUpForClubActivityOrClubTopic() {
        when(capabilityService.hasCapability(7L, MemberCapability.CAP_MERCHANT)).thenReturn(true);
        CmsActivity clubActivity = new CmsActivity();
        clubActivity.setClubId(21L);
        when(activityService.selectCmsActivityById(500L)).thenReturn(clubActivity);
        RegistrationCheckoutException refused = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(7L, activityRequest("sig")));
        assertEquals(403, refused.getCode());
        assertEquals("商家不能报名俱乐部活动", refused.getMessage());
        verify(registrationService, never()).quoteRegistration(any(), any(), any(), any(), any(), any());

        CmsTopic clubTopic = topicWithPrice(BigDecimal.ZERO);
        clubTopic.setClubId(21L);
        when(topicService.selectCmsTopicById(300L)).thenReturn(clubTopic);
        assertThrows(RegistrationCheckoutException.class, () -> gate().validate(7L, topicRequest(300L)));
    }

    @Test
    void merchantMaySignUpOutsideClubsAndPlayersMaySignUpForClubActivities() {
        when(capabilityService.hasCapability(7L, MemberCapability.CAP_MERCHANT)).thenReturn(true);
        when(topicService.selectCmsTopicById(301L)).thenReturn(topicWithPrice(BigDecimal.ZERO));
        assertDoesNotThrow(() -> gate().validate(7L, topicRequest(301L)));

        CmsTopic clubTopic = topicWithPrice(BigDecimal.ZERO);
        clubTopic.setClubId(21L);
        when(topicService.selectCmsTopicById(302L)).thenReturn(clubTopic);
        when(capabilityService.hasCapability(8L, MemberCapability.CAP_MERCHANT)).thenReturn(false);
        assertDoesNotThrow(() -> gate().validate(8L, topicRequest(302L)));
    }

    /** 第十轮 f1 item 8(r1 F3):报价与建单同一道买家门禁 —— 商家报俱乐部活动,报价就拒,不先报出一个下单必拒的价格。 */
    @Test
    void quoteRefusesMerchantOnClubActivityWithTheSameMessageAsCreate() {
        CmsActivity clubActivity = new CmsActivity();
        clubActivity.setClubId(7001L);
        when(activityService.selectCmsActivityById(500L)).thenReturn(clubActivity);
        when(capabilityService.hasCapability(9006L, MemberCapability.CAP_MERCHANT)).thenReturn(true);
        RegistrationCheckoutServiceImpl checkout = new RegistrationCheckoutServiceImpl();
        ReflectionTestUtils.setField(checkout, "registrationService", registrationService);
        ReflectionTestUtils.setField(checkout, "registrationOrderCreateGate", gate());

        RegistrationCheckoutException quoteRefusal = assertThrows(RegistrationCheckoutException.class,
                () -> checkout.quote(9006L, activityRequest(null)));
        RegistrationCheckoutException createRefusal = assertThrows(RegistrationCheckoutException.class,
                () -> gate().validate(9006L, activityRequest("sig")));

        assertEquals(403, quoteRefusal.getCode());
        assertEquals(RegistrationOrderCreateGateImpl.MERCHANT_CLUB_SIGNUP_MESSAGE, quoteRefusal.getMessage());
        assertEquals(createRefusal.getCode(), quoteRefusal.getCode());
        assertEquals(createRefusal.getMessage(), quoteRefusal.getMessage());
        verify(registrationService, never()).quoteRegistration(any(), any(), any(), any(), any(), any());

        // 玩家照常拿到报价
        when(capabilityService.hasCapability(9004L, MemberCapability.CAP_MERCHANT)).thenReturn(false);
        when(registrationService.quoteRegistration(eq(9004L), any(), any(), any(), any(), any()))
                .thenReturn(new RegistrationQuoteResult());
        assertDoesNotThrow(() -> checkout.quote(9004L, activityRequest(null)));
    }
}
