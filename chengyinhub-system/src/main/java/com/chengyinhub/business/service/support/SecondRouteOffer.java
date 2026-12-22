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
 * 都只调本类的 {@link #resolve} + {@link Offer#apply};完成页「下一条路线」只读本类给出的折后价,
 * 小程序与 App 不自己算折扣。与 #459 的票价(selfPlayPrice、俱乐部权益、通行证覆盖)同一条取价链,
 * 本类只在它之后乘一次折扣,优惠码仍按原规则「更低才用」。
 *
 * <p>资格只认服务端事实,不认客户端信号,也<b>与分享无关</b>(分享从不发奖励):
 * <ol>
 *   <li>本人有一条 {@code TOPIC_FINISH_<topicId>} 通关徽章,取得时间在窗口内(默认 48 小时);</li>
 *   <li>要买的这条本人没有通关过(不是重玩),也不是圣诞颂歌这类档期活动;</li>
 *   <li>那次通关之后本人还没付过任何一张自玩票(「第二条」只折一次,不叠加、不累计)。</li>
 * </ol>
 * 不建表:次数由 {@code cms_registration} 的已付自玩票推出。读失败一律按无优惠(照原价收,不多收也不少收)。
 *
 * <p>sys_config:{@value #CONFIG_PERCENT}(缺省 0 = 关闭,草稿 SQL 写 20;夹在 [0, 50])、
 * {@value #CONFIG_WINDOW_HOURS}(默认 48,夹在 [1, 168])。
 */
@Component
public class SecondRouteOffer {

    public static final String CONFIG_PERCENT = "play.finish.second_route.percent_off";
    public static final String CONFIG_WINDOW_HOURS = "play.finish.second_route.window_hours";
    /** r17 L12 复核(lead):缺配置 = 关闭;sys_config 草稿执行后才开(原默认 20 会在只发 jar 时直接降价)。 */
    public static final int DEFAULT_PERCENT = 0;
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
    /** iPhone 付款路径(与原价单同一条):虚拟支付只认后台配好的价格档。用时再取:SelfPlayXpayService → 报名服务 → 本类,直接注入会成环。 */
    @Autowired(required = false)
    private org.springframework.beans.factory.ObjectProvider<com.chengyinhub.business.platformpass.SelfPlayXpayService> selfPlayXpayProvider;

    /**
     * r17 L12 复核(lead,D9):iPhone 走与原价 iPhone 单同一条付款路径;那条路径装不下折后价
     * (iOS 普通支付未放行、虚拟支付也没有这一档商品)时,iPhone 上不给这项优惠 —— 照原价走原路径能付,
     * 而不是给出折后价、建单时再被 iOS 闸拒掉。
     */
    public boolean iosPayable(Long topicId, BigDecimal discounted) {
        com.chengyinhub.business.platformpass.SelfPlayXpayService selfPlayXpay = selfPlayXpayProvider == null ? null : selfPlayXpayProvider.getIfAvailable();
        if (selfPlayXpay == null) return false;
        if (selfPlayXpay.isIosJsapiAllowed()) return true;
        return selfPlayXpay.eligibleForNewOrder(com.chengyinhub.common.constant.PurchaseKind.SELF_PLAY_PASS, 1L, topicId, discounted);
    }

    /** 带平台的取价点:非 iPhone 同 {@link #resolve};iPhone 上付不了折后价时返回 null(= 原价)。 */
    public Offer resolveFor(Long memberId, Long topicId, Date now, String clientPlatform, BigDecimal price) {
        Offer offer = resolve(memberId, topicId, now);
        if (offer == null || !PaymentPlatformGuard.isIos(clientPlatform)) return offer;
        return iosPayable(topicId, offer.apply(price)) ? offer : null;
    }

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
     * 纯判定(单测友好):badges = 本人全部徽章,paidSince = 锚点通关之后本人已付的自玩票张数。
     */
    static Offer decide(List<PlayerBadge> badges, Long targetTopicId, Date now, int percent, int windowHours,
                        java.util.function.ToIntFunction<Date> paidSince) {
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
        if (paidSince.applyAsInt(anchor.getObtainTime()) > 0) return null;
        return new Offer(percent, new Date(anchor.getObtainTime().getTime() + windowMillis), topicOf(anchor));
    }

    private static Long topicOf(PlayerBadge badge) {
        try {
            return Long.valueOf(badge.getBadgeCode().substring(COMPLETION_BADGE_PREFIX.length()));
        } catch (RuntimeException e) {
            return badge.getSourceId();
        }
    }

    /** 本人此刻买 targetTopicId 能不能用第二条优惠;不能 = null。 */
    public Offer resolve(Long memberId, Long targetTopicId, Date now) {
        if (memberId == null || memberId <= 0 || playerBadgeMapper == null || registrationMapper == null) return null;
        try {
            return decide(playerBadgeMapper.selectListByMember(memberId), targetTopicId, now, percent(), windowHours(),
                    since -> registrationMapper.countPaidSelfPlayPassesSince(memberId, since));
        } catch (RuntimeException e) {
            log.warn("第二条优惠读取失败,按原价 memberId={} topicId={}", memberId, targetTopicId, e);
            return null;
        }
    }
}
