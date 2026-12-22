package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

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
}
