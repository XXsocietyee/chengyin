package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import org.junit.jupiter.api.Test;

import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.platformpass.SelfPlayXpayService;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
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

    // ---------------------------------------------------------------- 自检(2026-12-22)

    private static SecondRouteOffer wired(String percent, SelfPlayXpayService xpay) {
        SecondRouteOffer offer = new SecondRouteOffer();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(SecondRouteOffer.CONFIG_PERCENT)).thenReturn(percent);
        PlayerBadgeMapper badges = mock(PlayerBadgeMapper.class);
        PlayerBadge recent = new PlayerBadge();
        recent.setBadgeCode("TOPIC_FINISH_100");
        recent.setObtainTime(new Date(System.currentTimeMillis() - 3 * HOUR));
        when(badges.selectListByMember(7L)).thenReturn(List.of(recent));
        CmsRegistrationMapper regs = mock(CmsRegistrationMapper.class);
        when(regs.countHeldSecondRouteOrders(eq(7L), any(), any())).thenReturn(0);
        ReflectionTestUtils.setField(offer, "configService", config);
        ReflectionTestUtils.setField(offer, "playerBadgeMapper", badges);
        ReflectionTestUtils.setField(offer, "registrationMapper", regs);
        ReflectionTestUtils.setField(offer, "selfPlayXpay", xpay);
        return offer;
    }

    @Test
    void offIsTheDefaultUntilTheOwnerRunsTheSql() {
        assertEquals(0, SecondRouteOffer.DEFAULT_PERCENT);
        assertEquals(0, new SecondRouteOffer().percent(), "没有配置读侧 = 关闭");
        assertNull(wired(null, null).resolve(7L, 200L, new Date()), "键缺失 = 关闭,不打折");
        assertNotNull(wired("20", null).resolve(7L, 200L, new Date()), "执行 SQL 种入 20 后才开");
    }

    @Test
    void iphoneTakesTheOfferOnlyWhenTheFullPricePathCanCarryTheDiscountedPrice() {
        BigDecimal full = new BigDecimal("29.00"), cut = new BigDecimal("23.20");
        // D9 默认:iOS 走普通微信支付,与原价 iPhone 单同一条路 ⇒ 折后价照样能付
        SelfPlayXpayService ordinary = mock(SelfPlayXpayService.class);
        when(ordinary.isIosJsapiAllowed()).thenReturn(true);
        assertNotNull(wired("20", ordinary).resolveFor(7L, 200L, new Date(), "ios", full));
        // 开了「iOS 只走虚拟支付」且折后价没有道具 ⇒ iOS 不给优惠(收原价,原价单的路能付);安卓照常
        SelfPlayXpayService virtualOnly = mock(SelfPlayXpayService.class);
        when(virtualOnly.isIosJsapiAllowed()).thenReturn(false);
        when(virtualOnly.eligibleForNewOrder(any(), eq(1L), eq(200L), eq(cut))).thenReturn(false);
        SecondRouteOffer offer = wired("20", virtualOnly);
        assertNull(offer.resolveFor(7L, 200L, new Date(), "ios", full), "iOS 付不了的折扣不进报价 / 订单");
        assertNull(offer.resolveFor(7L, 200L, new Date(), "iPhone", full));
        assertNotNull(offer.resolveFor(7L, 200L, new Date(), "android", full));
        assertNotNull(offer.resolveFor(7L, 200L, new Date(), null, full), "没报平台的旧客户端 / App 照常");
        assertFalse(offer.payableOnIos(200L, cut), "完成页 iosPayable=false");
        // 折后价也有道具 ⇒ iOS 能付
        when(virtualOnly.eligibleForNewOrder(any(), eq(1L), eq(200L), eq(cut))).thenReturn(true);
        assertNotNull(offer.resolveFor(7L, 200L, new Date(), "ios", full));
        // 路由读失败 ⇒ iOS 保守不给优惠
        SelfPlayXpayService broken = mock(SelfPlayXpayService.class);
        when(broken.isIosJsapiAllowed()).thenThrow(new IllegalStateException("x"));
        assertFalse(wired("20", broken).payableOnIos(200L, cut));
    }
}
