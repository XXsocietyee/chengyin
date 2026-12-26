package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.service.IRegistrationCheckoutService;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.service.ITeamGroupService;
import com.chengyinhub.business.service.RegistrationCheckoutException;
import com.chengyinhub.business.service.RegistrationSavedBeforeFailure;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.business.service.RegistrationOrderExpiredException;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.business.service.impl.ConsentRecordServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 2026-09-17 拍板 #21:待支付单过期被 /pay 拒时,必须给前端一个机器可识别的业务码(410)。
 *
 * <p>旧行为:RegistrationOrderExpiredException 落进兜底 catch,变成 code=500 + 文案,
 * 前端只能靠匹配「订单已过期」四个字,无法可靠区分「过期(可自动换键重建)」与其它失败。
 * 本测试钉住 410 与原文案两端对齐(前端 checkout-workflow.isOrderExpiredFailure 按此判)。
 */
class ApiRegistrationPayExpiredCodeTest {

    private static final String DOC = "activity_host_data_sharing";
    private static final String SCENE = "activity_signup";
    private static final String VERSION = "v2.1";
    private static final String EXPIRED_MESSAGE = "订单已过期,请重新报名";

    private ApiRegistrationController controller;
    private IRegistrationCheckoutService checkoutService;
    private ConsentRecordMapper consentMapper;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiRegistrationController());
        doReturn(7L).when(controller).getAppUserId();
        checkoutService = mock(IRegistrationCheckoutService.class);
        consentMapper = mock(ConsentRecordMapper.class);
        ConsentRecordServiceImpl consentService = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(consentService, "consentRecordMapper", consentMapper);
        ComplianceProperties properties = new ComplianceProperties();
        Map<String, String> versions = new HashMap<>();
        versions.put(DOC, VERSION);
        properties.setDocVersions(versions);
        ReflectionTestUtils.setField(controller, "registrationCheckoutService", checkoutService);
        ReflectionTestUtils.setField(controller, "consentRecordService", consentService);
        ReflectionTestUtils.setField(controller, "complianceProperties", properties);
        when(consentMapper.selectLatest(7L, DOC, SCENE)).thenReturn(agreedConsent());
    }

    @Test
    void expiredOrderOnJsapiPayIsMappedToMachineReadable410() {
        when(checkoutService.retryPayment(7L, 99L))
                .thenThrow(new RegistrationOrderExpiredException(EXPIRED_MESSAGE));

        AjaxResult result = controller.pay("99");

        assertEquals(410, result.get("code"),
                "过期单必须给 410,前端才能自动换幂等键重建而不是只弹文案");
        assertEquals(EXPIRED_MESSAGE, result.get("msg"),
                "文案与 CmsRegistrationServiceImpl 的拒绝原文两端对齐");
        verify(checkoutService).retryPayment(7L, 99L);
    }

    @Test
    void expiredOrderOnAppPayKeepsTheSameContract() {
        when(checkoutService.retryPayment(7L, 99L, true))
                .thenThrow(new RegistrationOrderExpiredException(EXPIRED_MESSAGE));

        AjaxResult result = controller.payApp("99");

        assertEquals(410, result.get("code"), "App 支付通道与小程序同一口径");
        assertEquals(EXPIRED_MESSAGE, result.get("msg"));
        verify(checkoutService).retryPayment(7L, 99L, true);
    }

    @Test
    void malformedIdIsRejectedWithoutLeakingNumberFormatText() {
        for (String bad : new String[] {"abc", "0", "-3", null}) {
            AjaxResult pay = controller.pay(bad);
            assertEquals(500, pay.get("code"));
            assertEquals("参数错误", pay.get("msg"));
            assertEquals("参数错误", controller.payApp(bad).get("msg"));
            assertEquals("参数错误", controller.cancelRegistration(bad).get("msg"));
        }
        org.mockito.Mockito.verifyNoInteractions(checkoutService);
    }

    @Test
    void technicalExceptionTextIsMaskedButBusinessTextKept() {
        when(checkoutService.retryPayment(7L, 99L))
                .thenThrow(new IllegalStateException("java.lang.NullPointerException at com.chengyinhub.X"));
        assertEquals(com.chengyinhub.common.utils.UserSafeMessage.GENERIC, controller.pay("99").get("msg"));
        when(checkoutService.retryPayment(7L, 98L)).thenThrow(new RuntimeException("该订单已支付"));
        assertEquals("该订单已支付", controller.pay("98").get("msg"));
    }

    /** refusal codes 1226 PR 1(3.4):三条支付路由的过期单都带 ORDER_EXPIRED,410 与文案不变。 */
    @Test
    void expiredOrderCarriesOrderExpiredOnEveryPayRoute() {
        when(checkoutService.retryPayment(7L, 99L)).thenThrow(new RegistrationOrderExpiredException(EXPIRED_MESSAGE));
        when(checkoutService.retryPayment(7L, 99L, true)).thenThrow(new RegistrationOrderExpiredException(EXPIRED_MESSAGE));
        when(checkoutService.retryNativePayment(7L, 99L)).thenThrow(new RegistrationOrderExpiredException(EXPIRED_MESSAGE));
        for (AjaxResult result : new AjaxResult[]{controller.pay("99"), controller.payApp("99"), controller.payWeb("99")}) {
            assertEquals(410, result.get("code"));
            assertEquals(EXPIRED_MESSAGE, result.get("msg"));
            assertEquals("ORDER_EXPIRED", result.get("errorCode"));
        }
    }

    /** refusal codes 1226 PR 1(3.7 3.8 3.12 3.13):报价拒绝补机器码,code 与 msg 与今天逐字相同。 */
    @Test
    void quoteRefusalsCarryTheirMachineCodeWithUnchangedCodeAndMessage() {
        RegistrationRequest request = new RegistrationRequest();
        Object[][] cases = {
                {new RegistrationCheckoutException(423, "商家暂停营业，暂不可报名", "MERCHANT_PAUSED"),
                        423, "商家暂停营业，暂不可报名", "MERCHANT_PAUSED"},
                {new ServiceException("请先加入俱乐部再报名", 403).setDetailMessage("CLUB_MEMBERSHIP_REQUIRED"),
                        500, "请先加入俱乐部再报名", "CLUB_MEMBERSHIP_REQUIRED"},
                {new RuntimeException("剩余名额已为俱乐部会员保留"),
                        500, "剩余名额已为俱乐部会员保留", "SPOTS_RESERVED_FOR_MEMBERS"},
                {new ServiceException("候补名额无效、已过期或不属于当前报名", 403).setDetailMessage("WAITLIST_OFFER_EXPIRED"),
                        500, "候补名额无效、已过期或不属于当前报名", "WAITLIST_OFFER_EXPIRED"},
                {new ServiceException("该场次已开始，不能再报名").setDetailMessage("SIGNUP_CLOSED"),
                        500, "该场次已开始，不能再报名", "SIGNUP_CLOSED"},
                // 认不出的拒绝与今天相同:不带 errorCode,由信封按 code 推断。
                {new ServiceException("别的拒绝", 409).setDetailMessage("CANCELLATION_PROVIDER_CLOSE_UNKNOWN"),
                        500, "别的拒绝", null},
                {new RegistrationCheckoutException(403, "商家不能报名俱乐部活动"), 403, "商家不能报名俱乐部活动", null},
        };
        for (Object[] c : cases) {
            org.mockito.Mockito.reset(checkoutService);
            when(checkoutService.quote(7L, request)).thenThrow((RuntimeException) c[0]);
            AjaxResult result = controller.quote(request);
            assertEquals(c[1], result.get("code"), String.valueOf(c[2]));
            assertEquals(c[2], result.get("msg"));
            assertEquals(c[3], result.get("errorCode"), String.valueOf(c[2]));
        }
    }

    /** refusal codes 1226 PR 1(3.3 3.6):建单拒绝补机器码,code 与 msg 不变。 */
    @Test
    void createRefusalsCarryTheirMachineCodeWithUnchangedCodeAndMessage() {
        RegistrationRequest request = new RegistrationRequest();
        when(checkoutService.createOrReplay(7L, request)).thenThrow(new RuntimeException("票种报名已截止"));
        AjaxResult closed = controller.createRegistration(request);
        assertEquals(500, closed.get("code"));
        assertEquals("票种报名已截止", closed.get("msg"));
        assertEquals("SIGNUP_CLOSED", closed.get("errorCode"));

        org.mockito.Mockito.reset(checkoutService);
        when(checkoutService.createOrReplay(7L, request)).thenThrow(new RegistrationCheckoutException(
                409, "价格已更新，请重新确认", "PRICE_CHANGED"));
        AjaxResult repriced = controller.createRegistration(request);
        assertEquals(409, repriced.get("code"));
        assertEquals("价格已更新，请重新确认", repriced.get("msg"));
        assertEquals("PRICE_CHANGED", repriced.get("errorCode"));
        assertEquals(false, repriced.containsKey("retryable"));
    }

    /** 单已落库后的拒绝:新码不改变 retryable 与 REGISTRATION_SAVED_UNCONFIRMED 的判定。 */
    @Test
    void savedOrderAnswerIsUnchangedByTheNewCodes() {
        RegistrationRequest request = new RegistrationRequest();
        when(checkoutService.createOrReplay(7L, request)).thenThrow(RegistrationSavedBeforeFailure.attach(
                new RegistrationCheckoutException(400, "请先绑定手机号，再购买", "PHONE_REQUIRED"), 533L));
        AjaxResult finalRefusal = controller.createRegistration(request);
        assertEquals(400, finalRefusal.get("code"));
        assertEquals("请先绑定手机号，再购买", finalRefusal.get("msg"));
        assertEquals(533L, ((Map<?, ?>) finalRefusal.get("data")).get("registrationId"));
        assertEquals(Boolean.FALSE, finalRefusal.get("retryable"));
        assertEquals("PHONE_REQUIRED", finalRefusal.get("errorCode"));

        org.mockito.Mockito.reset(checkoutService);
        when(checkoutService.createOrReplay(7L, request)).thenThrow(RegistrationSavedBeforeFailure.attach(
                new RuntimeException("票种报名已截止"), 533L));
        AjaxResult pending = controller.createRegistration(request);
        assertEquals(500, pending.get("code"));
        assertEquals("票种报名已截止", pending.get("msg"));
        assertEquals(Boolean.TRUE, pending.get("retryable"));
        assertEquals("REGISTRATION_SAVED_UNCONFIRMED", pending.get("errorCode"));
    }

    /** refusal codes 1226 PR 1(3.19):/cancel 不再丢掉结算异常的机器码;code 仍是今天的 500,msg 不变。 */
    @Test
    void cancelKeepsCheckoutMachineCodeWithTodaysCodeAndMessage() {
        doReturn("u").when(controller).getAppUserName();
        Object[][] cases = {
                {"订单已支付，如需取消请在订单详情申请", "ORDER_ALREADY_PAID"},
                {"订单正在支付或已支付，如需取消请在订单详情申请", "XPAY_PAYMENT_IN_PROGRESS"},
                {"该报名状态已变化,无法取消", null},
        };
        for (Object[] c : cases) {
            org.mockito.Mockito.reset(checkoutService);
            when(checkoutService.cancelUnpaid(7L, 99L, "u"))
                    .thenThrow(new RegistrationCheckoutException(409, (String) c[0], (String) c[1]));
            AjaxResult result = controller.cancelRegistration("99");
            assertEquals(500, result.get("code"));
            assertEquals(c[0], result.get("msg"));
            assertEquals(c[1], result.get("errorCode"));
        }
    }

    /** refusal codes 1226 PR 1(3.20):不可退的规则原因带 REFUND_WINDOW_CLOSED;code 500 与 msg 不变，转人工的句子不带。 */
    @Test
    void cancelRefundRuleRefusalCarriesRefundWindowClosed() {
        ITeamGroupService teams = mock(ITeamGroupService.class);
        ReflectionTestUtils.setField(controller, "teamGroupService", teams);
        ReflectionTestUtils.setField(controller, "cancellationReadService",
                mock(com.chengyinhub.business.service.support.RegistrationCancellationReadService.class));
        when(teams.cancelPaidRegistration(99L, 7L)).thenThrow(new RuntimeException("场次已开始，不可退款"));
        AjaxResult refused = controller.cancelRefund("99");
        assertEquals(500, refused.get("code"));
        assertEquals("场次已开始，不可退款", refused.get("msg"));
        assertEquals("REFUND_WINDOW_CLOSED", refused.get("errorCode"));

        org.mockito.Mockito.reset(teams);
        when(teams.cancelPaidRegistration(99L, 7L)).thenThrow(new RuntimeException("已核销订单需人工核实，请联系客服"));
        AjaxResult manual = controller.cancelRefund("99");
        assertEquals(500, manual.get("code"));
        assertEquals("已核销订单需人工核实，请联系客服", manual.get("msg"));
        assertEquals(false, manual.containsKey("errorCode"));
    }

    private ConsentRecord agreedConsent() {
        ConsentRecord record = new ConsentRecord();
        record.setMemberId(7L);
        record.setDocType(DOC);
        record.setScene(SCENE);
        record.setDocVersion(VERSION);
        record.setEventType("AGREE");
        return record;
    }
}
