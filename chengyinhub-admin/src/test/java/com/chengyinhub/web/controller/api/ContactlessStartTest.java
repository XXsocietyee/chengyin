package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.domain.vo.TopicInfoVO;
import com.chengyinhub.business.mapper.UmsMemberAddressMapper;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.platformpass.PlatformPassProperties;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IRegistrationCreationTransaction;
import com.chengyinhub.business.service.IWechatPayService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.service.impl.RegistrationCheckoutServiceImpl;
import com.chengyinhub.business.service.impl.RegistrationOrderCreateGateImpl;
import com.chengyinhub.business.service.impl.RegistrationOrderServiceImpl;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 不留姓名和电话的自玩开局(docs/api/contactless-start.md):真 DTO 校验、控制器、门禁、下单与结算编排;持久层为 mock。 */
class ContactlessStartTest {
    private static final long MEMBER = 7L, TOPIC = 99L;
    private static final String DOC = "activity_host_data_sharing";
    private static final Date OPEN = new Date(1_600_000_000_000L), FAR = new Date(4_102_444_800_000L);

    private final ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
    private final IRegistrationCreationTransaction creation = mock(IRegistrationCreationTransaction.class);
    private final IWechatPayService payment = mock(IWechatPayService.class);
    private final IConsentRecordService consent = mock(IConsentRecordService.class);
    private final UmsMemberMapper members = mock(UmsMemberMapper.class);
    private RegistrationOrderCreateGateImpl gate;
    private ApiRegistrationController controller;
    private CmsRegistration order;

    @BeforeEach
    void wire() {
        gate = new RegistrationOrderCreateGateImpl();
        set(gate, "contactlessEnabled", true);
        set(gate, "registrationService", registrations);
        set(gate, "topicService", mock(ICmsTopicService.class));
        set(gate, "wechatPayService", payment);
        set(gate, "merchantBusinessStatusService", mock(IMerchantBusinessStatusService.class));
        set(gate, "activityService", mock(ICmsActivityService.class));
        set(gate, "capabilityService", mock(ICapabilityService.class));
        set(gate, "umsMemberMapper", members);
        set(gate, "umsMemberAddressMapper", mock(UmsMemberAddressMapper.class));
        RegistrationOrderServiceImpl orders = new RegistrationOrderServiceImpl();
        set(orders, "registrationService", registrations);
        set(orders, "registrationCreationTransaction", creation);
        set(orders, "registrationOrderCreateGate", gate);
        RegistrationCheckoutServiceImpl checkout = new RegistrationCheckoutServiceImpl();
        set(checkout, "registrationService", registrations);
        set(checkout, "registrationOrderService", orders);
        set(checkout, "registrationOrderCreateGate", gate);
        set(checkout, "wechatPayService", payment);
        controller = spy(new ApiRegistrationController());
        doReturn(MEMBER).when(controller).getAppUserId();
        ComplianceProperties compliance = new ComplianceProperties();
        Map<String, String> versions = new HashMap<>();
        versions.put(DOC, "v2.1");
        compliance.setDocVersions(versions);
        set(controller, "registrationCheckoutService", checkout);
        set(controller, "consentRecordService", consent);
        // 第三方主办的路线(isPlatformOwned = false):报名信息单独同意照旧要求
        set(controller, "productRoleService", mock(com.chengyinhub.business.service.IProductRoleService.class));
        set(controller, "complianceProperties", compliance);
        order = new CmsRegistration();
        order.setId(77L); order.setMemberId(MEMBER); order.setOwnerType(1L); order.setRegistrationNo("T77");
        order.setPaymentStatus(0); order.setRegistrationStatus(1); order.setPayableAmount(BigDecimal.ZERO);
        when(creation.create(eq(MEMBER), any(), anyString(), anyString())).thenAnswer(call -> {
            order.setRequestId(call.getArgument(2)); order.setRequestFingerprint(call.getArgument(3));
            return List.of(order);
        });
        when(registrations.completeZeroAmountPayment("T77")).thenReturn("SUCCESS");
    }

    private static void set(Object target, String field, Object value) { ReflectionTestUtils.setField(target, field, value); }

    private static RegistrationRequest contactless() {
        RegistrationRequest r = new RegistrationRequest();
        r.setOwnerType(1); r.setOwnerId(TOPIC); r.setPayChannel("APP"); r.setContactless(true); r.setRequestId("contactless-1");
        return r;
    }

    // ------------------------------------------------------------------ 必填项

    private static Set<String> messages(RegistrationRequest request) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();
            return validator.validate(request).stream().map(ConstraintViolation::getMessage).collect(Collectors.toSet());
        }
    }

    @Test
    void nameAndPhoneAreOptionalOnlyForAContactlessSelfPlayStartInTheApp() {
        assertEquals(Set.of(), messages(contactless()));
        Set<String> both = Set.of("姓名不能为空", "手机号不能为空");
        RegistrationRequest r = contactless(); r.setContactless(null);
        assertEquals(both, messages(r));
        r = contactless(); r.setContactless(false);
        assertEquals(both, messages(r));
        r = contactless(); r.setOwnerType(2);
        assertEquals(both, messages(r), "活动报名不受影响");
        r = contactless(); r.setPayChannel(null);
        assertEquals(both, messages(r), "小程序不受影响");
        r = contactless(); r.setContactless(null); r.setRealName("张三"); r.setPhone("  ");
        assertEquals(Set.of("手机号不能为空"), messages(r));
        r = contactless(); r.setRequestId(null);
        assertEquals(Set.of("报名幂等键不能为空"), messages(r));
    }

    @Test
    void theJsonContractReadsTheFlagAndAddsNoHelperFields() throws Exception {
        ObjectMapper json = new ObjectMapper();
        RegistrationRequest r = json.readValue("{\"ownerType\":1,\"ownerId\":99,\"payChannel\":\"APP\",\"contactless\":true,"
                + "\"requestId\":\"x\"}", RegistrationRequest.class);
        assertTrue(r.startsWithoutContact());
        JsonNode out = json.valueToTree(r);
        assertFalse(out.has("realNamePresentOrNotNeeded"));
        assertFalse(out.has("phonePresentOrNotNeeded"));
    }

    // ------------------------------------------------------------------ 下单

    @Test
    void startsWithoutConsentBoundPhoneSavedNameOrWechatPayAndDropsWhatWasSent() {
        RegistrationRequest r = contactless();
        r.setRealName("张三"); r.setPhone("13800000000"); r.setEmail("a@example.com"); r.setAddress("somewhere"); r.setAddressId(5L);

        AjaxResult result = controller.createRegistration(r);

        assertEquals(200, result.get("code"), result.toString());
        assertEquals(77L, ((Map<?, ?>) result.get("data")).get("registrationId"));
        org.mockito.ArgumentCaptor<RegistrationRequest> sent = org.mockito.ArgumentCaptor.forClass(RegistrationRequest.class);
        verify(creation).create(eq(MEMBER), sent.capture(), anyString(), anyString());
        assertNull(sent.getValue().getRealName()); assertNull(sent.getValue().getPhone());
        assertNull(sent.getValue().getEmail()); assertNull(sent.getValue().getAddress()); assertNull(sent.getValue().getAddressId());
        verify(registrations).completeZeroAmountPayment("T77");
        verifyNoInteractions(consent, members, payment);
    }

    @Test
    void switchOffIsRefusedBeforeAnyOrder() {
        set(gate, "contactlessEnabled", false);
        AjaxResult result = controller.createRegistration(contactless());
        assertEquals(403, result.get("code"));
        assertEquals("SELF_PLAY_CONTACTLESS_DISABLED", result.get("errorCode"));
        verify(creation, never()).create(anyLong(), any(), any(), any());
    }

    @Test
    void notFreeKeepsItsCodesThroughTheAnswer() {
        when(creation.create(eq(MEMBER), any(), anyString(), anyString()))
                .thenThrow(new RegistrationCheckoutException(409, "x", "SELF_PLAY_NOT_FREE"));
        AjaxResult result = controller.createRegistration(contactless());
        assertEquals(409, result.get("code"));
        assertEquals("SELF_PLAY_NOT_FREE", result.get("errorCode"));
    }

    @Test
    void guestIsAskedToSignIn() {
        doReturn(0L).when(controller).getAppUserId();
        assertEquals("请先登录", controller.createRegistration(contactless()).get("msg"));
        verifyNoInteractions(creation, registrations);
    }

    /** 首次建单后还没确认就断线:同一请求再来,补完并返回同一张;之后关开关也照样返回。多传的姓名不算「内容已变」。 */
    @Test
    void theSameRequestAgainFinishesAndReturnsTheSameOrder() {
        when(registrations.completeZeroAmountPayment("T77")).thenReturn("FAIL").thenReturn("SUCCESS");
        assertEquals(500, controller.createRegistration(contactless()).get("code"));
        when(registrations.selectCmsRegistrationList(any())).thenReturn(List.of(order));
        set(gate, "contactlessEnabled", false);
        RegistrationRequest again = contactless();
        again.setRealName("张三");
        AjaxResult result = controller.createRegistration(again);
        assertEquals(200, result.get("code"), result.toString());
        assertEquals(77L, ((Map<?, ?>) result.get("data")).get("registrationId"));
        verify(creation, times(1)).create(anyLong(), any(), any(), any());
        verifyNoInteractions(members);
    }

    @Test
    void withoutTheFlagConsentAndBoundPhoneAreStillRequired() {
        RegistrationRequest r = contactless();
        r.setContactless(null); r.setRealName("张三"); r.setPhone("13800000000");
        assertEquals("请先完成报名信息提供的单独同意", controller.createRegistration(r).get("msg"));
        when(consent.hasCurrentAgreement(MEMBER, DOC, "activity_signup", "v2.1")).thenReturn(true);
        assertEquals("请先绑定手机号，再购买", controller.createRegistration(r).get("msg"));
        RegistrationRequest activity = contactless();
        activity.setOwnerType(2); activity.setRealName("张三"); activity.setPhone("13800000000");
        assertEquals("请先绑定手机号，再购买", controller.createRegistration(activity).get("msg"), "活动报名带了标记也走原规则");
        verifyNoInteractions(creation);
    }

    // ------------------------------------------------------------------ 主题详情三个字段

    private final PlatformPassMapper passMapper = mock(PlatformPassMapper.class);
    private final PlatformPassProperties passProps = new PlatformPassProperties();

    private static CmsTopic topic(String price, int lifecycle) {
        CmsTopic t = new CmsTopic();
        t.setId(TOPIC); t.setStatus(1); t.setUserStatus(1); t.setDelFlag(0); t.setProductType(1); t.setSelfPlay(1);
        t.setSelfPlayPrice(new BigDecimal(price)); t.setLifecycle(lifecycle); t.setSellingStartedAt(OPEN); t.setSaleEndAt(FAR);
        return t;
    }

    private TopicInfoVO detail(CmsTopic topic, long member, boolean on, List<OmsTicket> tickets, List<CmsTopicChapter> chapters) {
        ApiTopicController topics = new ApiTopicController();
        set(topics, "platformPassService", new PlatformPassService(passMapper, passProps, mock(PlatformTransactionManager.class)));
        set(topics, "contactlessStartEnabled", on);
        TopicInfoVO out = new TopicInfoVO();
        ReflectionTestUtils.invokeMethod(topics, "applySelfPlayStart", out, topic, member, tickets, chapters);
        return out;
    }

    private static void flags(TopicInfoVO vo, boolean included, boolean covered, boolean start) {
        assertEquals(List.of(included, covered, start),
                List.of(vo.getPlatformPassIncluded(), vo.getPlatformPassCovered(), vo.getContactlessStart()));
    }

    private void passRow(CmsTopic t, String channel) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", TOPIC); row.put("self_play", 1); row.put("self_play_price", t.getSelfPlayPrice());
        row.put("lifecycle", t.getLifecycle()); row.put("selling_started_at", OPEN); row.put("sale_end_at", FAR);
        if (channel != null) { row.put("membership_id", 5L); row.put("channel", channel); }
        when(passMapper.selectRouteAccess(any(), eq(TOPIC), any(Date.class))).thenReturn(row);
    }

    @Test
    void passFieldsFollowTheMembersPassWithOneQueryAndNoneWithoutAPassChannel() {
        CmsTopic paid = topic("100", 3);
        flags(detail(paid, MEMBER, true, null, null), false, false, false);
        verifyNoInteractions(passMapper);

        passProps.setEnabled(true);
        passRow(paid, null);
        flags(detail(paid, MEMBER, true, null, null), true, false, false);
        flags(detail(paid, 0L, true, null, null), true, false, false);
        verify(passMapper).selectRouteAccess(eq(null), eq(TOPIC), any(Date.class));
        passRow(paid, "XPAY");
        flags(detail(paid, MEMBER, true, null, null), true, true, true);
        flags(detail(paid, MEMBER, false, null, null), true, true, false);

        // 小程序总开关关闭:只认从 Apple 买的段
        passProps.setEnabled(false);
        passProps.getApple().setBundleId("com.example.pass"); passProps.getApple().setAppAppleId(1L);
        passProps.getApple().setRootCertificatePaths(List.of("/unused/root.cer"));
        flags(detail(paid, MEMBER, true, null, null), true, false, false);
        passRow(paid, "APPLE");
        flags(detail(paid, MEMBER, true, null, null), true, true, true);
        verify(passMapper, times(6)).selectRouteAccess(any(), eq(TOPIC), any(Date.class));

        passProps.setCoverageTopicIds(Set.of(1L));
        flags(detail(paid, MEMBER, true, null, null), false, false, false);
        verify(passMapper, times(6)).selectRouteAccess(any(), eq(TOPIC), any(Date.class));
        verify(passMapper, never()).selectActiveMembership(anyLong(), any());
    }

    @Test
    void aFreeRouteCanStartForMembersOnlyWhileItIsReallyOpenAndFree() {
        flags(detail(topic("0", 0), MEMBER, true, null, null), false, false, true);
        flags(detail(topic("0", 3), MEMBER, true, null, null), false, false, true);
        flags(detail(topic("0", 0), 0L, true, null, null), false, false, false);
        flags(detail(topic("0", 0), MEMBER, false, null, null), false, false, false);
        flags(detail(topic("0", 6), MEMBER, true, null, null), false, false, false);
        CmsTopic ended = topic("0", 0); ended.setSaleEndAt(OPEN);
        flags(detail(ended, MEMBER, true, null, null), false, false, false);
        CmsTopic hidden = topic("0", 0); hidden.setUserStatus(0);
        flags(detail(hidden, MEMBER, true, null, null), false, false, false);
        OmsTicket sold = new OmsTicket(); sold.setPrice(BigDecimal.TEN); sold.setDelFlag(0);
        flags(detail(topic("0", 0), MEMBER, true, List.of(sold), null), false, false, false);
        CmsTopicChapter recruiting = new CmsTopicChapter(); recruiting.setRecruitEnabled(1);
        flags(detail(topic("0", 0), MEMBER, true, null, List.of(recruiting)), false, false, false);
    }

    @Test
    void aFailingPassLookupDoesNotBreakTheDetailPage() {
        passProps.setEnabled(true);
        when(passMapper.selectRouteAccess(any(), anyLong(), any())).thenThrow(new IllegalStateException("db"));
        flags(detail(topic("100", 3), MEMBER, true, null, null), false, false, false);
    }
}
