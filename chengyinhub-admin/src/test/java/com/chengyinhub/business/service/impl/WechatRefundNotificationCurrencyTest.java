package com.chengyinhub.business.service.impl;

import com.wechat.pay.java.service.refund.model.Amount;
import com.wechat.pay.java.service.refund.model.RefundNotification;
import com.wechat.pay.java.service.refund.model.Status;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 微信退款结果通知的 amount 不带 currency:缺它不能判不一致,币种由查单事实核对。 */
class WechatRefundNotificationCurrencyTest {

    private final WechatPaymentSdkGateway gateway = new WechatPaymentSdkGateway();

    @Test
    void officialNoticeWithoutCurrencyIsAccepted() {
        assertTrue(gateway.matchesRefundNotification(notice(null), queried("CNY")));
        assertTrue(gateway.matchesRefundNotification(notice("CNY"), queried("CNY")));
    }

    @Test
    void foreignOrUnverifiedCurrencyIsStillRejected() {
        assertFalse(gateway.matchesRefundNotification(notice("USD"), queried("CNY")));
        assertFalse(gateway.matchesRefundNotification(notice(null), queried(null)));
        assertFalse(gateway.matchesRefundNotification(notice(null), queried("USD")));
    }

    private static RefundNotification notice(String currency) {
        Amount amount = new Amount();
        amount.setTotal(990L);
        amount.setRefund(990L);
        amount.setCurrency(currency);
        RefundNotification notice = new RefundNotification();
        notice.setOutRefundNo("R1");
        notice.setOutTradeNo("T1");
        notice.setRefundId("wx-r");
        notice.setTransactionId("wx-t");
        notice.setRefundStatus(Status.SUCCESS);
        notice.setSuccessTime("2026-12-20T10:00:00+08:00");
        notice.setAmount(amount);
        return notice;
    }

    private static Map<String, String> queried(String currency) {
        Map<String, String> facts = new HashMap<>();
        facts.put("outRefundNo", "R1");
        facts.put("wxOutTradeNo", "T1");
        facts.put("refundId", "wx-r");
        facts.put("transactionId", "wx-t");
        facts.put("status", "SUCCESS");
        facts.put("currency", currency);
        facts.put("total", "990");
        facts.put("refund", "990");
        facts.put("successTime", "2026-12-20T10:00:00+08:00");
        facts.put("verified_fact_id", "1");
        facts.put("verified_fact_hash", "h");
        return facts;
    }
}
