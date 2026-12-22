package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** r17 L12:完成一条路线后 48 小时内第二条 8 折 —— 只认服务端通关事实,只折一次,不碰重玩与档期活动。 */
class R17L12SecondRouteOfferTest {
    private static final long NOW = 1_800_000_000_000L, HOUR = 3_600_000L;

    private static PlayerBadge finish(long topicId, long hoursAgo) {
        PlayerBadge b = new PlayerBadge();
        b.setBadgeCode("TOPIC_FINISH_" + topicId);
        b.setObtainTime(new Date(NOW - hoursAgo * HOUR));
        return b;
    }

    @Test
    void offerWithinWindowForANewRoute() {
        SecondRouteOffer.Offer offer = SecondRouteOffer.decide(List.of(finish(100, 3)), 200L, new Date(NOW), 20, 48, since -> 0);
        assertNotNull(offer);
        assertEquals(20, offer.percentOff());
        assertEquals(NOW + 45 * HOUR, offer.expiresAt().getTime());
        assertEquals(new BigDecimal("23.20"), offer.apply(new BigDecimal("29")));
        assertEquals(BigDecimal.ZERO, offer.apply(BigDecimal.ZERO));
    }

    @Test
    void noOfferAfterWindowForReplayOrCarolOrWhenAlreadyUsed() {
        assertNull(SecondRouteOffer.decide(List.of(finish(100, 48)), 200L, new Date(NOW), 20, 48, s -> 0), "窗口外");
        assertNull(SecondRouteOffer.decide(List.of(finish(100, 3), finish(200, 400)), 200L, new Date(NOW), 20, 48, s -> 0), "走过的 = 重玩");
        assertNull(SecondRouteOffer.decide(List.of(finish(100, 3)), 9920101L, new Date(NOW), 20, 48, s -> 0), "圣诞颂歌不参加");
        assertNull(SecondRouteOffer.decide(List.of(finish(100, 3)), 200L, new Date(NOW), 20, 48, s -> 1), "通关后已付过一张 = 已用");
        assertNull(SecondRouteOffer.decide(List.of(finish(100, 3)), 200L, new Date(NOW), 0, 48, s -> 0), "0% = 关闭");
        assertNull(SecondRouteOffer.decide(List.of(), 200L, new Date(NOW), 20, 48, s -> 0));
    }

    @Test
    void anchorIsTheLatestCompletion() {
        SecondRouteOffer.Offer offer = SecondRouteOffer.decide(List.of(finish(100, 40), finish(101, 2)), 200L, new Date(NOW), 20, 48, s -> 0);
        assertEquals(101L, offer.fromTopicId());
    }

    @Test
    void configClamp() {
        assertEquals(20, SecondRouteOffer.clamp(null, 20, 0, 50));
        assertEquals(50, SecondRouteOffer.clamp("90", 20, 0, 50));
        assertEquals(20, SecondRouteOffer.clamp("x", 20, 0, 50));
    }

    // ---- r17 L12 复核(lead):缺配置关闭;iPhone 走原价单同一条付款路径,装不下折后价就不给 ----

    @Test
    void missingConfigMeansOff() {
        assertEquals(0, SecondRouteOffer.DEFAULT_PERCENT);
        assertEquals(0, new SecondRouteOffer().percent(), "没执行草稿 SQL(无 sys_config)= 不打折");
    }

    @SuppressWarnings("unchecked")
    private static SecondRouteOffer withXpay(com.chengyinhub.business.platformpass.SelfPlayXpayService xpay) {
        SecondRouteOffer offer = spy(new SecondRouteOffer());
        org.springframework.beans.factory.ObjectProvider<com.chengyinhub.business.platformpass.SelfPlayXpayService> provider =
                mock(org.springframework.beans.factory.ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(xpay);
        org.springframework.test.util.ReflectionTestUtils.setField(offer, "selfPlayXpayProvider", provider);
        doReturn(new SecondRouteOffer.Offer(20, new Date(NOW + HOUR), 100L)).when(offer).resolve(any(), any(), any());
        return offer;
    }

    @Test
    void iphoneGetsTheOfferOnlyWhenItsPayPathCarriesTheDiscountedPrice() {
        com.chengyinhub.business.platformpass.SelfPlayXpayService xpay = mock(com.chengyinhub.business.platformpass.SelfPlayXpayService.class);
        SecondRouteOffer offer = withXpay(xpay);
        BigDecimal price = new BigDecimal("29");
        // 安卓 / 未报平台:照常
        assertNotNull(offer.resolveFor(7L, 200L, new Date(NOW), "android", price));
        assertNotNull(offer.resolveFor(7L, 200L, new Date(NOW), null, price));
        // iPhone:虚拟支付没有 23.20 这一档 → 不给(照原价走原路径)
        when(xpay.isIosJsapiAllowed()).thenReturn(false);
        when(xpay.eligibleForNewOrder(any(), eq(1L), eq(200L), eq(new BigDecimal("23.20")))).thenReturn(false);
        assertNull(offer.resolveFor(7L, 200L, new Date(NOW), "ios", price));
        // 有这一档 → 给
        when(xpay.eligibleForNewOrder(any(), eq(1L), eq(200L), eq(new BigDecimal("23.20")))).thenReturn(true);
        assertNotNull(offer.resolveFor(7L, 200L, new Date(NOW), "iOS", price));
        // iOS 普通支付已放行 → 给
        when(xpay.eligibleForNewOrder(any(), any(), any(), any())).thenReturn(false);
        when(xpay.isIosJsapiAllowed()).thenReturn(true);
        assertNotNull(offer.resolveFor(7L, 200L, new Date(NOW), "ios", price));
        // 没有 iPhone 付款服务 → 不给
        assertNull(withXpay(null).resolveFor(7L, 200L, new Date(NOW), "ios", price));
    }
}
