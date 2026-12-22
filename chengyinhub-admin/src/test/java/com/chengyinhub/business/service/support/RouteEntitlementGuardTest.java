package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.MarketingProduct;
import com.chengyinhub.business.domain.MarketingProductItem;
import com.chengyinhub.business.domain.MarketingProductOrder;
import com.chengyinhub.business.exception.MarketingProductException;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.IMarketingPassAccessService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** C2：已经能玩这条路线的人，不再卖给他同一条路线。 */
class RouteEntitlementGuardTest {
    private static final long MEMBER = 7L, TOPIC = 31L;
    private final Date now = new Date();
    private final IMarketingPassAccessService tickets = mock(IMarketingPassAccessService.class);
    private final PlatformPassService passes = mock(PlatformPassService.class);
    private final ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
    private final RouteEntitlementGuard guard = new RouteEntitlementGuard(tickets);

    RouteEntitlementGuardTest() {
        ReflectionTestUtils.setField(guard, "platformPass", passes);
        ReflectionTestUtils.setField(guard, "registrations", registrations);
    }

    @Test
    void reportsWhichExistingRightAlreadyLetsTheBuyerPlay() {
        assertNull(guard.heldBy(MEMBER, TOPIC, now));

        when(registrations.holdsSharedPlayRight(MEMBER, TOPIC)).thenReturn(true);
        assertEquals(RouteEntitlementGuard.BY_SHARED, guard.heldBy(MEMBER, TOPIC, now));

        when(passes.coverage(MEMBER, TOPIC, now)).thenReturn(new PlatformPassService.Coverage(3L, now));
        assertEquals(RouteEntitlementGuard.BY_PASS, guard.heldBy(MEMBER, TOPIC, now));

        when(tickets.hasActiveAccess(MEMBER, TOPIC)).thenReturn(true);
        assertEquals(RouteEntitlementGuard.BY_TICKET, guard.heldBy(MEMBER, TOPIC, now));
    }

    @Test
    void groupTicketForOneRouteIsRefusedWithAStableReasonWhenTheBuyerHoldsAPassOrTicket() {
        when(passes.coverage(MEMBER, TOPIC, now)).thenReturn(new PlatformPassService.Coverage(3L, now));

        MarketingProductException refused = assertThrows(MarketingProductException.class,
                () -> guard.requireNotAlreadyEntitled(MEMBER, seatTicket(), List.of(item(TOPIC)),
                        MarketingProductOrder.FULFILLMENT_SELF, now));

        assertEquals("ALREADY_ENTITLED", refused.getReasonCode());
        assertEquals("你已经可以玩这条路线，不用再买", refused.getMessage());
        assertEquals("PASS", refused.getData().get("entitledBy"));
        assertEquals(TOPIC, refused.getData().get("topicId"));
    }

    @Test
    void giftsExtraSeatsPassesBundlesAndUnentitledBuyersAreNotBlocked() {
        when(tickets.hasActiveAccess(MEMBER, TOPIC)).thenReturn(true);
        List<MarketingProductItem> one = List.of(item(TOPIC));

        assertDoesNotThrow(() -> guard.requireNotAlreadyEntitled(MEMBER, seatTicket(), one,
                MarketingProductOrder.FULFILLMENT_GIFT, now));
        assertDoesNotThrow(() -> guard.requireNotAlreadyEntitled(MEMBER, seatTicket(), one,
                MarketingProductOrder.FULFILLMENT_EXTRA_SEAT, now));
        MarketingProduct pass = seatTicket();
        pass.setProductKind(MarketingProduct.KIND_TIME_LIMITED_PASS);
        assertDoesNotThrow(() -> guard.requireNotAlreadyEntitled(MEMBER, pass, one,
                MarketingProductOrder.FULFILLMENT_SELF, now));
        // 多路线套票：买家只持有其中一条，不拦。
        assertDoesNotThrow(() -> guard.requireNotAlreadyEntitled(MEMBER, seatTicket(),
                List.of(item(TOPIC), item(TOPIC + 1)), MarketingProductOrder.FULFILLMENT_SELF, now));
        // 另一名没有任何权益的买家照常可买。
        assertDoesNotThrow(() -> guard.requireNotAlreadyEntitled(MEMBER + 1, seatTicket(), one,
                MarketingProductOrder.FULFILLMENT_SELF, now));
    }

    /** x1222-L2:名下只有一张送出去的票,开局会被拒 ⇒ 不算「已经可以玩」。 */
    @Test
    void ticketBoughtAsAGiftIsNotTheBuyersOwnAccess() {
        com.chengyinhub.business.mapper.CmsRegistrationMapper rows = mock(com.chengyinhub.business.mapper.CmsRegistrationMapper.class);
        com.chengyinhub.business.domain.CmsRegistration row = new com.chengyinhub.business.domain.CmsRegistration();
        row.setId(88L);
        row.setPaymentStatus(2);
        row.setRegistrationStatus(2);
        when(rows.selectCmsRegistrationList(org.mockito.ArgumentMatchers.any())).thenReturn(List.of(row));
        com.chengyinhub.business.domain.GiftPlayFact gift = new com.chengyinhub.business.domain.GiftPlayFact();
        gift.setRegistrationId(88L);
        gift.setStatus(com.chengyinhub.business.domain.GiftPlayFact.STATUS_PENDING);
        com.chengyinhub.business.service.IMarketingGiftPlayEligibility gifts =
                mock(com.chengyinhub.business.service.IMarketingGiftPlayEligibility.class);
        when(gifts.playFacts(MEMBER, 1L, TOPIC)).thenReturn(List.of(gift));
        com.chengyinhub.business.service.impl.MarketingPassAccessServiceImpl access =
                new com.chengyinhub.business.service.impl.MarketingPassAccessServiceImpl(rows);
        ReflectionTestUtils.setField(access, "giftPlayEligibility", gifts);

        org.junit.jupiter.api.Assertions.assertFalse(access.hasActiveAccess(MEMBER, TOPIC));
        when(gifts.playFacts(MEMBER, 1L, TOPIC)).thenReturn(List.of());
        org.junit.jupiter.api.Assertions.assertTrue(access.hasActiveAccess(MEMBER, TOPIC));
    }

    private static MarketingProduct seatTicket() {
        MarketingProduct product = new MarketingProduct();
        product.setId(9L);
        product.setProductKind(MarketingProduct.KIND_SINGLE_QUEST);
        product.setFulfillmentRoute(MarketingProduct.ROUTE_SELF_PLAY_GRANT);
        product.setSeatCount(2);
        return product;
    }

    private static MarketingProductItem item(long topicId) {
        MarketingProductItem item = new MarketingProductItem();
        item.setTopicId(topicId);
        return item;
    }
}
