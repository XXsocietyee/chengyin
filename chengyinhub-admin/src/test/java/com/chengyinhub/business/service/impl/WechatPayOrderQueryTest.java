package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.WechatOrderNotExistException;
import com.chengyinhub.common.config.WxPayConfig;
import com.wechat.pay.java.core.exception.ServiceException;
import com.wechat.pay.java.core.http.HttpMethod;
import com.wechat.pay.java.core.http.HttpRequest;
import com.wechat.pay.java.service.payments.jsapi.JsapiService;
import com.wechat.pay.java.service.payments.model.Transaction;
import com.wechat.pay.java.service.payments.model.TransactionAmount;
import org.junit.jupiter.api.Test;
import com.chengyinhub.business.service.impl.WechatVerifiedFactTestSupport;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 裁决2:只有微信明确返回 ORDER_NOT_EXIST 才映射成「微信侧无单」,其它查单失败仍是普通异常(对账不动)。 */
class WechatPayOrderQueryTest {

    @Test
    void paidQueryReturnsCompleteOriginalChannelFacts() {
        var facts = serviceReturning(original()).queryOrderStatus("T1");
        assertEquals("wx-origin", facts.get("appid"));
        assertEquals("merchant", facts.get("mchid"));
        assertEquals("APP", facts.get("trade_type"));
        assertEquals("TX1", facts.get("transaction_id"));
        assertEquals("100", facts.get("total"));
        assertEquals("CNY", facts.get("currency"));
    }

    @Test
    void directConfirmationsCannotConsumeWrongOrIncompleteOriginalFacts() {
        java.util.List<java.util.function.Consumer<Transaction>> invalid = java.util.List.of(
                t -> t.setOutTradeNo("OTHER"), t -> t.setMchid("OTHER"), t -> t.setAppid(null),
                t -> t.setAmount(null), t -> t.getAmount().setCurrency("USD"),
                t -> t.getAmount().setTotal(null), t -> t.getAmount().setTotal(0),
                t -> t.setTradeState(null), t -> t.setTransactionId(null), t -> t.setTradeType(null));
        for (var change : invalid) {
            Transaction t = original();
            change.accept(t);
            RuntimeException failure = assertThrows(RuntimeException.class,
                    () -> serviceReturning(t).queryOrderStatus("T1"));
            assertFalse(failure instanceof WechatOrderNotExistException);
        }
    }

    @Test
    void unpaidQueryPreservesKnownStateWhenOptionalTransactionFieldsAreAbsent() {
        Transaction t = original();
        t.setTradeState(Transaction.TradeStateEnum.NOTPAY);
        t.setTradeType(null);
        t.setTransactionId(null);
        t.setSuccessTime("2026-10-24T00:00:00Z");
        var facts = serviceReturning(t).queryOrderStatus("T1");
        assertEquals("NOTPAY", facts.get("trade_state"));
        assertNull(facts.get("transaction_id"));
        assertNull(facts.get("trade_type"));
    }

    /**
     * B8(生产单 150):微信对 NOTPAY / CLOSED 查单的 amount 只回 total 与 payer_currency、不回 currency。
     * 以前被当成「事实缺失」,用户取消回「支付结果确认中」,过期对账也永远不关。
     */
    @Test
    void unpaidOrClosedQueryWithoutCurrencyIsStillAKnownState() {
        for (Transaction.TradeStateEnum state : new Transaction.TradeStateEnum[]{
                Transaction.TradeStateEnum.NOTPAY, Transaction.TradeStateEnum.USERPAYING,
                Transaction.TradeStateEnum.PAYERROR}) {
            Transaction t = original();
            t.setTradeState(state);
            t.setTradeType(null);
            t.setTransactionId(null);
            t.getAmount().setCurrency(null);
            t.getAmount().setPayerCurrency("CNY");
            var facts = serviceReturning(t).queryOrderStatus("T1");
            assertEquals(state.name(), facts.get("trade_state"));
            assertEquals("T1", facts.get("out_trade_no"));
            assertEquals("100", facts.get("total"));
        }
        Transaction usd = original();
        usd.setTradeState(Transaction.TradeStateEnum.NOTPAY);
        usd.setTradeType(null);
        usd.setTransactionId(null);
        usd.getAmount().setCurrency("USD");
        assertThrows(RuntimeException.class, () -> serviceReturning(usd).queryOrderStatus("T1"), "给了币种就必须是 CNY");
        Transaction paidNoCurrency = original();
        paidNoCurrency.getAmount().setCurrency(null);
        assertThrows(RuntimeException.class, () -> serviceReturning(paidNoCurrency).queryOrderStatus("T1"),
                "已付单仍必须明确 CNY");
    }

    /** 事实被拒时日志要说得出微信回的状态与缺的是哪一项(生产单 150 排查了两天才定位),且不带 openid 与金额数值。 */
    @Test
    void rejectedOrderFactsAreDescribedByStateAndMissingPartWithoutPayerOrAmounts() {
        Transaction unpaid = original();
        unpaid.setTradeState(Transaction.TradeStateEnum.NOTPAY);
        unpaid.getAmount().setCurrency(null);
        unpaid.getAmount().setPayerCurrency("CNY");
        com.wechat.pay.java.service.payments.model.TransactionPayer payer =
                new com.wechat.pay.java.service.payments.model.TransactionPayer();
        payer.setOpenid("payer-openid-must-not-appear");
        unpaid.setPayer(payer);

        String summary = WechatPaymentSdkGateway.describeRejectedOrderFacts(unpaid, "T1", "merchant");

        assertEquals("tradeState=NOTPAY outTradeNoMatches=true mchidMatches=true appidPresent=true "
                + "amountPresent=true totalPositive=true currency=null payerCurrency=CNY", summary);
        assertFalse(summary.contains("payer-openid-must-not-appear"));
        assertFalse(summary.contains("100"), "不带金额数值");

        Transaction bare = new Transaction();
        bare.setOutTradeNo("OTHER");
        assertEquals("tradeState=null outTradeNoMatches=false mchidMatches=false appidPresent=false "
                + "amountPresent=false totalPositive=false currency=null payerCurrency=null",
                WechatPaymentSdkGateway.describeRejectedOrderFacts(bare, "T1", "merchant"));
        assertEquals("response=null", WechatPaymentSdkGateway.describeRejectedOrderFacts(null, "T1", "merchant"));
    }

    @Test
    void orderNotExistIsMappedToDedicatedException() {
        WechatPayServiceImpl service = serviceFailingWith(404,
                "{\"code\":\"ORDER_NOT_EXIST\",\"message\":\"订单不存在\"}");
        assertThrows(WechatOrderNotExistException.class, () -> service.queryOrderStatus("T1"));
        verifyOriginalQueryWasCalled(service);
    }

    @Test
    void otherServiceErrorsStayGenericQueryFailures() {
        for (String[] failure : new String[][]{{"500", "SYSTEM_ERROR"}, {"500", "ORDER_NOT_EXIST"},
                {"429", "ORDER_NOT_EXIST"}}) {
            WechatPayServiceImpl service = serviceFailingWith(Integer.parseInt(failure[0]),
                    "{\"code\":\"" + failure[1] + "\",\"message\":\"query unavailable\"}");
            RuntimeException error = assertThrows(RuntimeException.class, () -> service.queryOrderStatus("T1"));
            assertFalse(error instanceof WechatOrderNotExistException);
            verifyOriginalQueryWasCalled(service);
        }
    }

    private WechatPayServiceImpl serviceFailingWith(int status, String body) {
        WechatPayServiceImpl service = WechatVerifiedFactTestSupport.gateway();
        WechatPaymentIntentTestSupport.install(service, java.util.Map.of());
        WxPayConfig config = mock(WxPayConfig.class);
        when(config.getMerchantId()).thenReturn("merchant");
        WechatVerifiedFactTestSupport.setField(service, "wxPayConfig", config);
        JsapiService jsapi = mock(JsapiService.class);
        HttpRequest request = new HttpRequest.Builder().httpMethod(HttpMethod.GET)
                .url("https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/T1").build();
        when(jsapi.queryOrderByOutTradeNo(any())).thenThrow(new ServiceException(request, status, body));
        WechatVerifiedFactTestSupport.setField(service, "jsapiService", jsapi);
        return service;
    }

    private void verifyOriginalQueryWasCalled(WechatPayServiceImpl service) {
        JsapiService sdk = (JsapiService) WechatVerifiedFactTestSupport.getField(service, "jsapiService");
        org.mockito.Mockito.verify(sdk).queryOrderByOutTradeNo(org.mockito.ArgumentMatchers.argThat(
                request -> "merchant".equals(request.getMchid()) && "T1".equals(request.getOutTradeNo())));
    }

    private Transaction original() {
        Transaction t = new Transaction();
        t.setOutTradeNo("T1");
        t.setMchid("merchant");
        t.setAppid("wx-origin");
        t.setTransactionId("TX1");
        t.setSuccessTime("2026-10-24T00:00:00Z");
        t.setTradeState(Transaction.TradeStateEnum.SUCCESS);
        t.setTradeType(Transaction.TradeTypeEnum.APP);
        TransactionAmount amount = new TransactionAmount();
        amount.setTotal(100);
        amount.setCurrency("CNY");
        t.setAmount(amount);
        return t;
    }

    private WechatPayServiceImpl serviceReturning(Transaction t) {
        WechatPayServiceImpl service = WechatVerifiedFactTestSupport.gateway();
        WechatPaymentIntentTestSupport.install(service, java.util.Map.of());
        WxPayConfig config = mock(WxPayConfig.class);
        when(config.getMerchantId()).thenReturn("merchant");
        WechatVerifiedFactTestSupport.setField(service, "wxPayConfig", config);
        JsapiService sdk = mock(JsapiService.class);
        when(sdk.queryOrderByOutTradeNo(any())).thenReturn(t);
        WechatVerifiedFactTestSupport.setField(service, "jsapiService", sdk);
        return service;
    }
}
