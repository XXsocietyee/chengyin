package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Date;
import java.util.List;

/**
 * r17 L12(roadmap #16):走完一条路线后 48 小时内买第二条,自玩票 8 折。
 *
 * <p><b>唯一取价点</b>:自玩报价({@code quoteSelfPlayPass})与下单({@code createSelfPlayPassInternal})
 * 都只调本类({@link #resolveFor} / {@link #resolveForOrder})+ {@link Offer#apply};完成页「下一条路线」只读本类给出的折后价,
 * 小程序与 App 不自己算折扣。与 #459 的票价(selfPlayPrice、俱乐部权益、通行证覆盖)同一条取价链,
 * 本类只在它之后乘一次折扣,优惠码仍按原规则「更低才用」。
 *
 * <p>资格只认服务端事实,不认客户端信号,也<b>与分享无关</b>(分享从不发奖励):
 * <ol>
 *   <li>本人有一条 {@code TOPIC_FINISH_<topicId>} 通关徽章,取得时间在窗口内(默认 48 小时);</li>
 *   <li>要买的这条本人没有通关过(不是重玩),也不是圣诞颂歌这类档期活动;</li>
 *   <li>那次通关之后本人还没付过任何一张自玩票,也没有还能付款的折扣待付单(一次通关最多占一张,不叠加、不累计);
 *       取消、过期、退款后释放。</li>
 * </ol>
 * 不建表:占用数由 {@code cms_registration} 推出;建单先锁会员行再数({@link #resolveForOrder}),并发下也只有一张。
 * 报价读失败按无优惠;建单读失败就让建单失败,不改价成交。
 *
 * <p><b>iPhone(业主 D9:普通微信支付,不做虚拟支付)</b>:小程序 iOS 端的自玩票与原价单走同一条路。
 * 若服务端开着「iOS 只走虚拟支付」(ios-jsapi-allowed=false),折后价没有对应道具就付不了 ——
 * 这时 iOS 不给优惠(按原价单的路收原价),完成页也不对 iOS 展示优惠({@link #payableOn})。
 *
 * <p>sys_config:{@value #CONFIG_PERCENT}(键缺失 = 0 = 关闭,业主执行 SQL 草稿种入 20 才开;夹在 [0, 50])、
 * {@value #CONFIG_WINDOW_HOURS}(默认 48,夹在 [1, 168])。
 */
@Component
public class SecondRouteOffer {

    public static final String CONFIG_PERCENT = "play.finish.second_route.percent_off";
    public static final String CONFIG_WINDOW_HOURS = "play.finish.second_route.window_hours";
    /** 自检 2:键缺失 = 关闭。SQL 草稿种入的建议值是 {@link #RECOMMENDED_PERCENT}。 */
    public static final int DEFAULT_PERCENT = 0;
    public static final int RECOMMENDED_PERCENT = 20;
    public static final int DEFAULT_WINDOW_HOURS = 48;
    static final String COMPLETION_BADGE_PREFIX = "TOPIC_FINISH_";
    /** 与 XmasCardClaimApplication / 小程序 xmas-gate.js 同一段 id:圣诞颂歌是档期活动,不参加。 */
    static final long CAROL_MIN = 9920001L, CAROL_MAX = 9923100L;

    private static final Logger log = LoggerFactory.getLogger(SecondRouteOffer.class);

    @Autowired(required = false)
    private ISysConfigService configService;
    @Autowired(required = false)
    private PlayerBadgeMapper playerBadgeMapper;
    @Autowired(required = false)
    private CmsRegistrationMapper registrationMapper;
    @Autowired(required = false)
    @org.springframework.context.annotation.Lazy
    private com.chengyinhub.business.platformpass.SelfPlayXpayService selfPlayXpay;

    /** 一次可用的第二条优惠。 */
    public record Offer(int percentOff, Date expiresAt, Long fromTopicId) {
        /** 折后价(分以下四舍五入);0 元或负数不打折。 */
        public BigDecimal apply(BigDecimal price) {
            if (price == null || price.signum() <= 0 || percentOff <= 0) return price;
            return price.multiply(BigDecimal.valueOf(100L - percentOff))
                    .divide(BigDecimal.valueOf(100L), 2, RoundingMode.HALF_UP);
        }
    }

    public static boolean isCarol(Long topicId) {
        return topicId != null && topicId >= CAROL_MIN && topicId <= CAROL_MAX && (topicId - CAROL_MIN) % 100 == 0;
    }

    static int clamp(String raw, int def, int min, int max) {
        if (raw == null || raw.trim().isEmpty()) return def;
        try {
            return Math.max(min, Math.min(max, Integer.parseInt(raw.trim())));
        } catch (NumberFormatException e) {
            return def;
        }
    }

    int percent() {
        return clamp(config(CONFIG_PERCENT), DEFAULT_PERCENT, 0, 50);
    }

    int windowHours() {
        return clamp(config(CONFIG_WINDOW_HOURS), DEFAULT_WINDOW_HOURS, 1, 168);
    }

    private String config(String key) {
        try {
            return configService == null ? null : configService.selectConfigByKey(key);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /**
     * 纯判定(单测友好):badges = 本人全部徽章,heldSince = 锚点通关之后占着优惠的单数(已付 + 折扣待付)。
     */
    static Offer decide(List<PlayerBadge> badges, Long targetTopicId, Date now, int percent, int windowHours,
                        java.util.function.ToIntFunction<Date> heldSince) {
        if (percent <= 0 || targetTopicId == null || now == null || isCarol(targetTopicId) || badges == null) return null;
        PlayerBadge anchor = null;
        long windowMillis = windowHours * 3_600_000L;
        for (PlayerBadge badge : badges) {
            if (badge == null || badge.getBadgeCode() == null || !badge.getBadgeCode().startsWith(COMPLETION_BADGE_PREFIX)) continue;
            Long topicId = topicOf(badge);
            if (targetTopicId.equals(topicId)) return null; // 走过的路线再买 = 重玩,不算第二条
            Date at = badge.getObtainTime();
            if (at == null || at.after(now) || now.getTime() - at.getTime() >= windowMillis) continue;
            if (anchor == null || at.after(anchor.getObtainTime())) anchor = badge;
        }
        if (anchor == null) return null;
        if (heldSince.applyAsInt(anchor.getObtainTime()) > 0) return null;
        return new Offer(percent, new Date(anchor.getObtainTime().getTime() + windowMillis), topicOf(anchor));
    }

    private static Long topicOf(PlayerBadge badge) {
        try {
            return Long.valueOf(badge.getBadgeCode().substring(COMPLETION_BADGE_PREFIX.length()));
        } catch (RuntimeException e) {
            return badge.getSourceId();
        }
    }

    /** 优惠开着才需要建单锁与复核;关着(默认)时下单链路与原来完全一致。 */
    public boolean enabled() {
        return percent() > 0;
    }

    /** 报价 / 完成页:本人此刻买 targetTopicId 能不能用第二条优惠;不能 = null。 */
    public Offer resolve(Long memberId, Long targetTopicId, Date now) {
        if (memberId == null || memberId <= 0 || playerBadgeMapper == null || registrationMapper == null) return null;
        try {
            return decide(playerBadgeMapper.selectListByMember(memberId), targetTopicId, now, percent(), windowHours(),
                    since -> registrationMapper.countHeldSecondRouteOrders(memberId, since, targetTopicId));
        } catch (RuntimeException e) {
            log.warn("第二条优惠读取失败,按原价 memberId={} topicId={}", memberId, targetTopicId, e);
            return null;
        }
    }

    /**
     * 折后价在该端能不能按原价单同一条路付掉。非 iOS / 没上报平台 ⇒ 能(同 PaymentPlatformGuard 对旧客户端的口径)。
     * iOS:放行普通微信支付(D9,默认)⇒ 能;否则只有折后价也有虚拟支付道具时才能。
     */
    public boolean payableOn(String clientPlatform, Long topicId, BigDecimal discounted) {
        if (!PaymentPlatformGuard.isIos(clientPlatform)) return true;
        return payableOnIos(topicId, discounted);
    }

    /** 完成页用:iOS 小程序能不能买到这个折后价(App 走 APP 普通支付,不受此限)。 */
    public boolean payableOnIos(Long topicId, BigDecimal discounted) {
        if (selfPlayXpay == null) return true;
        try {
            if (selfPlayXpay.isIosJsapiAllowed()) return true;
            return selfPlayXpay.eligibleForNewOrder(com.chengyinhub.common.constant.PurchaseKind.SELF_PLAY_PASS,
                    1L, topicId, discounted);
        } catch (RuntimeException e) {
            log.warn("第二条优惠 iOS 支付路由读取失败,iOS 不给优惠 topicId={}", topicId, e);
            return false;
        }
    }

    /** 报价入口:{@link #resolve} 之后再看该端付不付得了折后价;付不了 = 不给优惠(收原价)。 */
    public Offer resolveFor(Long memberId, Long targetTopicId, Date now, String clientPlatform, BigDecimal price) {
        Offer offer = resolve(memberId, targetTopicId, now);
        if (offer == null) return null;
        return payableOn(clientPlatform, targetTopicId, offer.apply(price)) ? offer : null;
    }

    /**
     * 建单入口:调用方必须已在本事务里锁住会员行。所有还占着优惠的单都算(含同一条路线上过期但可能到账的旧单);
     * 读失败直接抛出,整笔建单回滚。
     */
    public Offer resolveForOrder(Long memberId, Long targetTopicId, Date now, String clientPlatform, BigDecimal price) {
        if (!enabled() || memberId == null || memberId <= 0 || playerBadgeMapper == null || registrationMapper == null) return null;
        Offer offer = decide(playerBadgeMapper.selectListByMember(memberId), targetTopicId, now, percent(), windowHours(),
                since -> registrationMapper.countHeldSecondRouteOrders(memberId, since, null));
        return offer != null && payableOn(clientPlatform, targetTopicId, offer.apply(price)) ? offer : null;
    }
}
