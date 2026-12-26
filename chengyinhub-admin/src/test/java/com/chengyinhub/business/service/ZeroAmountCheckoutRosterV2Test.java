package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.dto.RegistrationOrderResult;
import com.chengyinhub.business.domain.dto.RegistrationRequest;
import com.chengyinhub.business.service.impl.RegistrationCheckoutServiceImpl;
import com.chengyinhub.business.service.impl.RegistrationOrderServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * CL-16(Java 侧):免费(0 元)报名在下单编排里必须走 completeZeroAmountPayment,把
 * payment_status 落成 2 —— 主理人名册 selectPaidRoster 只收 payment_status=2 且
 * registration_status=2 的行,不走这一步玩家看得到订单、名册上却没有人。
 */
class ZeroAmountCheckoutRosterV2Test {

    private static final Long MEMBER = 9901L;

    private ICmsRegistrationService registrationService;
    private IRegistrationOrderService orderService;
    private IWechatPayService wechatPayService;
    private RegistrationCheckoutServiceImpl checkout;

    @BeforeEach
    void setUp() {
        registrationService = mock(ICmsRegistrationService.class);
        orderService = mock(IRegistrationOrderService.class);
        wechatPayService = mock(IWechatPayService.class);
        checkout = new RegistrationCheckoutServiceImpl();
        ReflectionTestUtils.setField(checkout, "registrationService", registrationService);
        ReflectionTestUtils.setField(checkout, "registrationOrderService", orderService);
        ReflectionTestUtils.setField(checkout, "wechatPayService", wechatPayService);
        ReflectionTestUtils.setField(checkout, "registrationOrderCreateGate", mock(IRegistrationOrderCreateGate.class));
    }

    private RegistrationRequest givenOrder(BigDecimal payable, Integer paymentStatus) {
        CmsRegistration r = new CmsRegistration();
        r.setId(77L);
        r.setRegistrationNo("REG-FREE-77");
        r.setOwnerType(2L);
        r.setPayableAmount(payable);
        r.setPaymentStatus(paymentStatus);
        RegistrationRequest request = new RegistrationRequest();
        when(orderService.createOrReplay(MEMBER, request))
                .thenReturn(new RegistrationOrderResult(Collections.singletonList(r), false));
        return request;
    }

    @Test
    void freeOrderIsCompletedAsPaidSoItReachesTheRoster() {
        RegistrationRequest request = givenOrder(BigDecimal.ZERO, 1);
        when(registrationService.completeZeroAmountPayment("REG-FREE-77")).thenReturn("SUCCESS");

        RegistrationCheckoutResult result = checkout.createOrReplay(MEMBER, request);

        assertEquals("报名创建成功", result.getMessage());
        verify(registrationService).completeZeroAmountPayment("REG-FREE-77");
        verify(wechatPayService, never()).createOrder(any());
        verify(registrationService, never()).beginPaymentAttempt(anyLong(), anyLong());
    }

    /** 零元确认失败不能对玩家报成功(否则玩家侧显示报名成功、名册上没有人)。 */
    @Test
    void zeroAmountConfirmationFailureIsNotReportedAsSuccess() {
        RegistrationRequest request = givenOrder(BigDecimal.ZERO, 1);
        when(registrationService.completeZeroAmountPayment("REG-FREE-77")).thenReturn("FAIL");

        RegistrationCheckoutException failure =
                assertThrows(RegistrationCheckoutException.class, () -> checkout.createOrReplay(MEMBER, request));
        // QA-533:code/msg 与类型照旧,另挂上已落库的单号,控制器据此告诉客户端单已在。
        assertEquals(500, failure.getCode());
        assertEquals("零元报名支付状态确认失败", failure.getMessage());
        assertNull(failure.getErrorCode());
        assertEquals(77L, RegistrationSavedBeforeFailure.registrationIdOf(failure));
    }

    /** QA-533:零元确认抛出未预期异常时,原异常原样冒出,也带上已落库单号。 */
    @Test
    void zeroAmountConfirmationRuntimeFailureCarriesSavedRegistration() {
        RegistrationRequest request = givenOrder(BigDecimal.ZERO, 1);
        IllegalStateException broken = new IllegalStateException("支付报名在状态迁移后不存在");
        when(registrationService.completeZeroAmountPayment("REG-FREE-77")).thenThrow(broken);

        IllegalStateException thrown =
                assertThrows(IllegalStateException.class, () -> checkout.createOrReplay(MEMBER, request));

        assertSame(broken, thrown);
        assertEquals(77L, RegistrationSavedBeforeFailure.registrationIdOf(thrown));
    }

    /** QA-533:付费单落库后支付服务未就绪,503 照旧,不发起支付尝试,带上已落库单号。 */
    @Test
    void paymentNotReadyAfterSaveCarriesSavedRegistration() {
        RegistrationRequest request = givenOrder(new BigDecimal("19.90"), 0);
        when(wechatPayService.isReady()).thenReturn(false);

        RegistrationCheckoutException failure =
                assertThrows(RegistrationCheckoutException.class, () -> checkout.createOrReplay(MEMBER, request));

        assertEquals(503, failure.getCode());
        assertEquals("支付服务暂不可用，请稍后再试", failure.getMessage());
        assertEquals(77L, RegistrationSavedBeforeFailure.registrationIdOf(failure));
        verify(registrationService, never()).beginPaymentAttempt(anyLong(), anyLong());
    }

    /** QA-533:落库前的拒绝(幂等键冲突)不带单号,答复与今天相同。 */
    @Test
    void refusalBeforeSaveCarriesNoSavedRegistration() {
        RegistrationRequest request = new RegistrationRequest();
        when(orderService.createOrReplay(MEMBER, request))
                .thenThrow(new RegistrationRequestConflictException("该幂等键已用于不同的报名内容，请重新提交"));

        RegistrationCheckoutException failure =
                assertThrows(RegistrationCheckoutException.class, () -> checkout.createOrReplay(MEMBER, request));

        assertEquals(409, failure.getCode());
        assertNull(failure.getRegistrationId());
        assertNull(RegistrationSavedBeforeFailure.registrationIdOf(failure));
        verify(registrationService, never()).completeZeroAmountPayment(anyString());
    }

    /**
     * QA-533:同一 requestId 再发一次,走真实的建单/重放服务:第二次命中已落库的那张单,
     * 补完零元确认后成功;建单事务(含占名额)只跑过一次,不会多一张单、多占一个名额。
     */
    @Test
    void sameRequestIdFinishesSavedFreeOrderWithoutSecondOrderOrPlace() {
        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        IRegistrationCreationTransaction creation = mock(IRegistrationCreationTransaction.class);
        RegistrationOrderServiceImpl orders = new RegistrationOrderServiceImpl();
        ReflectionTestUtils.setField(orders, "registrationService", registrations);
        ReflectionTestUtils.setField(orders, "registrationCreationTransaction", creation);
        ReflectionTestUtils.setField(orders, "registrationOrderCreateGate", mock(IRegistrationOrderCreateGate.class));
        ReflectionTestUtils.setField(checkout, "registrationOrderService", orders);
        ReflectionTestUtils.setField(checkout, "registrationService", registrations);

        List<CmsRegistration> stored = new ArrayList<>();
        when(registrations.selectCmsRegistrationList(any(CmsRegistration.class)))
                .thenAnswer(call -> new ArrayList<>(stored));
        when(creation.create(any(), any(), any(), any())).thenAnswer(call -> {
            CmsRegistration row = new CmsRegistration();
            row.setId(77L);
            row.setMemberId(MEMBER);
            row.setRegistrationNo("REG-FREE-77");
            row.setOwnerType(2L);
            row.setPayableAmount(BigDecimal.ZERO);
            row.setPaymentStatus(0);
            row.setRegistrationStatus(1);
            row.setRequestId(call.getArgument(2));
            row.setRequestFingerprint(call.getArgument(3));
            stored.add(row);
            return Collections.singletonList(row);
        });
        when(registrations.completeZeroAmountPayment("REG-FREE-77")).thenReturn("FAIL", "SUCCESS");
        RegistrationRequest request = new RegistrationRequest();
        request.setOwnerType(2);
        request.setOwnerId(55L);
        request.setTicketId(9L);
        request.setRequestId("free-replay-533");

        RegistrationCheckoutException first =
                assertThrows(RegistrationCheckoutException.class, () -> checkout.createOrReplay(MEMBER, request));
        assertEquals(77L, RegistrationSavedBeforeFailure.registrationIdOf(first));

        RegistrationCheckoutResult second = checkout.createOrReplay(MEMBER, request);

        assertEquals("报名创建成功", second.getMessage());
        assertEquals(77L, second.getData().get("registrationId"));
        assertEquals(Collections.singletonList(77L), second.getData().get("registrationIds"));
        verify(creation, times(1)).create(any(), any(), any(), any());
        verify(registrations, times(2)).completeZeroAmountPayment("REG-FREE-77");
        assertEquals(1, stored.size());
    }

    /** 负控:付费单不走零元确认。 */
    @Test
    void paidOrderDoesNotUseZeroAmountCompletion() {
        RegistrationRequest request = givenOrder(new BigDecimal("19.90"), 1);
        when(wechatPayService.isReady()).thenReturn(true);
        when(registrationService.beginPaymentAttempt(77L, MEMBER)).thenReturn(new CmsRegistration());

        checkout.createOrReplay(MEMBER, request);

        verify(registrationService, never()).completeZeroAmountPayment(anyString());
    }

    @Test
    void bothRetryChannelsUseOnlyActorBoundOriginalZeroOrderCompletion() {
        CmsRegistration original = new CmsRegistration();
        original.setId(77L); original.setRegistrationNo("REG-FREE-77");
        original.setMemberId(MEMBER); original.setPayableAmount(BigDecimal.ZERO);
        original.setWechatPaymentAmount(BigDecimal.ZERO); original.setPaymentStatus(2);
        original.setRegistrationStatus(2);
        when(registrationService.completeZeroAmountPaymentForRetry(77L, MEMBER))
                .thenReturn(Collections.singletonList(original));
        when(registrationService.selectCmsRegistrationById(77L)).thenReturn(original);
        for (boolean app : new boolean[]{false, true}) {
            RegistrationCheckoutResult result = checkout.retryPayment(MEMBER, 77L, app);
            assertEquals(77L, result.getData().get("registrationId"));
            assertEquals(Collections.singletonList(77L), result.getData().get("registrationIds"));
            assertEquals(2, result.getData().get("paymentStatus"));
            assertEquals(2, result.getData().get("registrationStatus"));
            assertEquals(false, result.getData().containsKey("payParams"));
        }
        org.mockito.Mockito.verifyNoInteractions(wechatPayService, orderService);
        verify(registrationService, never()).beginPaymentAttempt(anyLong(), anyLong());
        verify(registrationService, never()).completeZeroAmountPayment(anyString());
    }
}
