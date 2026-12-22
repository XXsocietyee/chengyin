package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.RefundApplication;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.RefundApplicationMapper;
import com.chengyinhub.business.service.INotifyService;
import com.chengyinhub.business.service.push.PushOutboxService;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 退款到账终态 → 发件箱:写对键与文案;发件箱坏了,退款照样完成、原通知照发。 */
class RefundPushOutboxTest
{
    private static final String RECEIPT = "/profile/upload/2026/07/25/refund-receipt.png";

    RefundApplicationMapper refunds;
    INotifyService notify;
    AppPushOutboxMapper outbox;
    RefundServiceImpl svc;

    @BeforeEach
    void setUp()
    {
        refunds = mock(RefundApplicationMapper.class);
        notify = mock(INotifyService.class);
        svc = new RefundServiceImpl();
        var originalOwner = mock(com.chengyinhub.business.service.ICoopSettlementClaimService.class);
        ReflectionTestUtils.setField(svc, "coopSettlementClaimService", originalOwner);
        ReflectionTestUtils.setField(svc, "refundApplicationMapper", refunds);
        CmsRegistration registration = new CmsRegistration();
        registration.setId(88L); registration.setOwnerType(1L); registration.setOwnerId(7L);
        registration.setMemberId(9L); registration.setTransactionId("TX88");
        registration.setPaymentStatus(4); registration.setRegistrationStatus(3);
        registration.setRegistrationNo("REG88");
        registration.setWechatPaymentAmount(new BigDecimal("30.00"));
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        when(registrations.selectCmsRegistrationById(88L)).thenReturn(registration);
        when(registrations.selectCmsRegistrationByIdForUpdate(88L)).thenReturn(registration);
        var topics = mock(com.chengyinhub.business.mapper.CmsTopicMapper.class);
        var topic = new com.chengyinhub.business.domain.CmsTopic(); topic.setId(7L); topic.setMemberId(3L);
        when(topics.selectCmsTopicByIdForUpdate(7L)).thenReturn(topic);
        ReflectionTestUtils.setField(svc, "cmsTopicMapper", topics);
        var facts = com.chengyinhub.business.service.ARefundFactFixture.memoryFacts();
        ReflectionTestUtils.setField(svc, "verifiedPaymentFacts", facts);
        ReflectionTestUtils.setField(svc, "cmsRegistrationMapper", registrations);
        ReflectionTestUtils.setField(svc, "notifyService", notify);
        ReflectionTestUtils.setField(svc, "alarmService", mock(AlarmService.class));
        ReflectionTestUtils.setField(svc, "wxPaymentCallbackInboxService",
                com.chengyinhub.business.service.PaymentCallbackInboxStubs.passThrough(null, facts));

        outbox = mock(AppPushOutboxMapper.class);
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(PushOutboxService.FLAG_KEY)).thenReturn("true");
        PushOutboxService push = new PushOutboxService();
        ReflectionTestUtils.setField(push, "mapper", outbox);
        ReflectionTestUtils.setField(push, "tokenMapper", mock(AppDevicePushTokenMapper.class));
        ReflectionTestUtils.setField(push, "configService", config);
        ReflectionTestUtils.setField(svc, "pushOutbox", push);

        RefundApplication r = new RefundApplication();
        r.setId(7L);
        r.setRefundNo("RF88"); r.setSourceType("registration"); r.setSourceId(88L); r.setStatus(1);
        r.setRefundAmount(new BigDecimal("12.50")); r.setPayoutStatus(3);
        r.setPayoutMethod("offline_transfer"); r.setPayoutReceiptUrl(RECEIPT); r.setPayoutHandledAt(new java.util.Date());
        r.setMemberId(9L);
        r.setPayoutHandlerId(100L);
        when(refunds.selectRegistrationHistoryForUpdate(88L)).thenReturn(java.util.List.of(r));
        when(refunds.selectRefundApplicationById(7L)).thenReturn(r);
        when(refunds.markPayoutVerified(eq(7L), eq(200L), any())).thenReturn(1);
    }

    @Test
    void verifiedRefundQueuesOnePushWithTheRefundKey()
    {
        assertEquals(1, svc.verifyManualPayout(7L, 200L));
        ArgumentCaptor<AppPushOutbox> row = ArgumentCaptor.forClass(AppPushOutbox.class);
        verify(outbox).insertIgnore(row.capture(), eq(PushOutboxService.ORDER_TTL_SECONDS));
        assertEquals("refund:7", row.getValue().getEventKey());
        assertEquals(9L, row.getValue().getMemberId());
        assertEquals("退款 ¥12.50 已退回，到账时间以支付渠道通知为准。", row.getValue().getBody());
    }

    @Test
    void brokenOutboxNeverBreaksTheRefund()
    {
        when(outbox.insertIgnore(any(), anyLong())).thenThrow(new org.springframework.jdbc.BadSqlGrammarException(
                "insert", "insert ignore into app_push_outbox", new java.sql.SQLSyntaxErrorException("no table")));
        assertEquals(1, assertDoesNotThrow(() -> svc.verifyManualPayout(7L, 200L)));
        verify(refunds).markPayoutVerified(eq(7L), eq(200L), any());
        verify(notify).notifyRefund(eq(9L), any(), eq("12.50"), eq("REG88"));
    }
}
