package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.MarketingProduct;
import com.chengyinhub.business.domain.MarketingProductItem;
import com.chengyinhub.business.domain.MarketingProductOrder;
import com.chengyinhub.business.domain.dto.MarketingProductQuoteRequest;
import com.chengyinhub.business.domain.dto.MarketingProductQuoteResult;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.MarketingProductMapper;
import com.chengyinhub.business.mapper.MarketingProductOrderMapper;
import com.chengyinhub.business.platformpass.SelfPlayXpayProperties;
import com.chengyinhub.business.service.impl.MarketingProductCatalogServiceImpl;
import com.chengyinhub.business.service.support.MarketingCashChannel;
import com.chengyinhub.business.service.support.MarketingProductRules;
import com.chengyinhub.business.service.support.MarketingQuoteSigner;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** r17-L05 ②:iPhone 上付不了现金的票(通票 / 双人票 / 礼品),报价阶段就标出来,不等建单后报错。 */
class MarketingProductQuoteIosBlockedTest {

    private static final long MEMBER = 7L;
    private static final long PRODUCT = 10L;

    private MarketingProductMapper products;
    private MarketingProductCatalogServiceImpl service;
    private SelfPlayXpayProperties xpay;

    @BeforeEach
    void setUp() {
        products = mock(MarketingProductMapper.class);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        MarketingProductRules rules = new MarketingProductRules(products, mock(MarketingProductOrderMapper.class),
                topics, mock(IOmsTicketService.class));
        service = new MarketingProductCatalogServiceImpl(products, rules,
                new MarketingQuoteSigner("unit-test-product-secret"), new MarketingCashChannel(true));
        xpay = new SelfPlayXpayProperties();
        service.setSelfPlayXpay(xpay);
        when(products.selectById(PRODUCT)).thenReturn(product());
        MarketingProductItem item = new MarketingProductItem();
        item.setProductId(PRODUCT);
        item.setTopicId(100L);
        item.setTopicTitle("作品100");
        item.setContentRevision(5L);
        when(products.selectItems(PRODUCT)).thenReturn(Collections.singletonList(item));
        CmsTopic topic = new CmsTopic();
        topic.setId(100L);
        topic.setSelfPlayPrice(new BigDecimal("19.99"));
        when(topics.selectCmsTopicById(100L)).thenReturn(topic);
    }

    @Test
    void iosWithJsapiClosedDropsCashAndSaysWhyBeforeOrdering() {
        MarketingProductQuoteResult quote = service.quote(MEMBER, request("ios"));
        assertTrue(quote.getIosBlocked());
        assertFalse(quote.getAvailablePayModes().contains(MarketingProductOrder.PAY_MODE_CASH));
        assertTrue(quote.getAvailablePayModes().contains(MarketingProductOrder.PAY_MODE_POINTS), "积分仍可用");
        assertEquals(MarketingProductCatalogServiceImpl.IOS_CASH_UNAVAILABLE, quote.getCashUnavailableReason());
    }

    @Test
    void iosWithOrdinaryWechatPayAllowedKeepsCash() {
        xpay.setIosJsapiAllowed(true); // 业主 D9:iPhone 走普通微信支付
        MarketingProductQuoteResult quote = service.quote(MEMBER, request("ios"));
        assertFalse(quote.getIosBlocked());
        assertTrue(quote.getAvailablePayModes().contains(MarketingProductOrder.PAY_MODE_CASH));
        assertNull(quote.getCashUnavailableReason());
    }

    @Test
    void androidAndOldClientsWithoutPlatformAreUnchanged() {
        for (String platform : new String[] {"android", null}) {
            MarketingProductQuoteResult quote = service.quote(MEMBER, request(platform));
            assertFalse(quote.getIosBlocked());
            assertTrue(quote.getAvailablePayModes().contains(MarketingProductOrder.PAY_MODE_CASH));
        }
    }

    private MarketingProduct product() {
        MarketingProduct product = new MarketingProduct();
        product.setId(PRODUCT);
        product.setProductCode("PASS-CITY-7D");
        product.setProductName("城市 7 日通行证");
        product.setProductKind(MarketingProduct.KIND_TIME_LIMITED_PASS);
        product.setPurchaseKind(2);
        product.setExploreCapacity(0);
        product.setFulfillmentRoute(MarketingProduct.ROUTE_SELF_PLAY_GRANT);
        product.setRevision(3L);
        product.setCashPrice(new BigDecimal("39.99"));
        product.setPointsPrice(120);
        product.setValidityKind(MarketingProduct.VALIDITY_ACTIVATE_ON_FIRST_USE);
        product.setValidDays(7);
        product.setSeatCount(1);
        product.setGiftAllowed(0);
        product.setStatus(MarketingProduct.STATUS_ON_SALE);
        product.setTermsVersion("v1");
        return product;
    }

    private MarketingProductQuoteRequest request(String platform) {
        MarketingProductQuoteRequest request = new MarketingProductQuoteRequest();
        request.setProductId(PRODUCT);
        request.setQuantity(1);
        request.setFulfillmentKind(MarketingProductOrder.FULFILLMENT_SELF);
        request.setClientPlatform(platform);
        return request;
    }
}
