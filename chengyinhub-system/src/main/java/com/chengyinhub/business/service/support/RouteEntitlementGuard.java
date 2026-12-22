package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.MarketingProduct;
import com.chengyinhub.business.domain.MarketingProductItem;
import com.chengyinhub.business.domain.MarketingProductOrder;
import com.chengyinhub.business.exception.MarketingProductException;
import com.chengyinhub.business.platformpass.PlatformPassService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.IMarketingPassAccessService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;

import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 「这名会员现在已经能玩这条路线」的只读判定，用来在建单前拦下重复购买（审查 C2，owner 2026-12-21）。
 *
 * <p>不是第二个可玩真源：只读三处既有事实——本人名下已付且未过期的主题报名行（单人票、多人票买家行、
 * 通行证 ¥0 领取行）、有效的平台通行证覆盖、别人给的席位 / 礼品 / 兑换码（与单人票建单同一判定）。任何一处读取失败都向上抛，
 * 不把「查不到」当成「没有」放行收款。</p>
 */
@Component
public class RouteEntitlementGuard {

    public static final String REASON_CODE = "ALREADY_ENTITLED";
    public static final String MESSAGE = "你已经可以玩这条路线，不用再买";

    public static final String BY_TICKET = "TICKET";
    public static final String BY_PASS = "PASS";
    public static final String BY_SHARED = "SHARED";

    private final IMarketingPassAccessService ticketAccess;
    @Autowired(required = false) @Lazy private PlatformPassService platformPass;
    @Autowired(required = false) @Lazy private ICmsRegistrationService registrations;

    public RouteEntitlementGuard(IMarketingPassAccessService ticketAccess) {
        this.ticketAccess = ticketAccess;
    }

    /** @return {@link #BY_TICKET} / {@link #BY_PASS} / {@link #BY_SHARED}；尚不能玩时返回 null。 */
    public String heldBy(long memberId, long topicId, Date now) {
        if (memberId <= 0 || topicId <= 0) return null;
        if (ticketAccess.hasActiveAccess(memberId, topicId)) return BY_TICKET;
        if (platformPass != null && platformPass.coverage(memberId, topicId, now) != null) return BY_PASS;
        return registrations != null && registrations.holdsSharedPlayRight(memberId, topicId) ? BY_SHARED : null;
    }

    /**
     * 买给自己的单路线商品（单人/双人/四人票）：买家已能玩这条路线就拒。
     * 送礼、加座、通行证类与多路线套票不在此列——它们卖的不是「买家本人玩这一条」。
     */
    public void requireNotAlreadyEntitled(long memberId, MarketingProduct product,
                                          List<MarketingProductItem> items, int fulfillmentKind, Date now) {
        if (fulfillmentKind != MarketingProductOrder.FULFILLMENT_SELF || product == null || items == null) return;
        Integer kind = product.getProductKind();
        if (product.usesTicketRegistration() || product.isExtraSeatRoute() || kind == null
                || kind == MarketingProduct.KIND_TIME_LIMITED_PASS || kind == MarketingProduct.KIND_FIXED_TERM_PASS
                || kind == MarketingProduct.KIND_GIFT_PASS || kind == MarketingProduct.KIND_EXTRA_SEAT
                || kind == MarketingProduct.KIND_CITY_BUNDLE) {
            return;
        }
        Set<Long> topics = new LinkedHashSet<>();
        for (MarketingProductItem item : items) {
            if (item != null && item.getTopicId() != null) topics.add(item.getTopicId());
        }
        if (topics.size() != 1) return;
        String held = heldBy(memberId, topics.iterator().next(), now);
        if (held == null) return;
        java.util.Map<String, Object> data = new java.util.LinkedHashMap<>();
        data.put("entitledBy", held);
        data.put("topicId", topics.iterator().next());
        throw MarketingProductException.conflict(REASON_CODE, MESSAGE).withData(data);
    }
}
