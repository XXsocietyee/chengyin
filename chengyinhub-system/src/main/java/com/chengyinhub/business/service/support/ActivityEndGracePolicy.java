package com.chengyinhub.business.service.support;

import java.util.Date;

/**
 * r17 D8(业主 2026-12-21 选 B):活动 {@code end_date} 宽限期的纯判定(无 IO)。
 *
 * <p>规则:活动结束前<b>已开局</b>的本局,结束后还能继续打到 {@code end_date + 宽限};
 * 结束后才开局的一律按原规则「活动已结束」。宽限上限由 sys_config 配置,业主上限 2 小时,
 * 这里再夹一次,配错(负数、超过 120 分钟)也不会越过业主定的上限。
 *
 * <p>自玩已有「开了就能走完」(通行证中途到期不打断),本规则是活动场次的同一口径,但多一个硬上限。
 */
public final class ActivityEndGracePolicy {

    /** 业主定的上限:2 小时(SQL 草稿种入的建议值也是 120)。 */
    public static final int MAX_MINUTES = 120;
    /** 自检 2:配置缺失 / 读不出 = 0 = 关闭宽限;业主执行 SQL 草稿种入该键后才生效。 */
    public static final int DEFAULT_MINUTES = 0;

    private ActivityEndGracePolicy() { }

    /** 把配置值夹到 [0, 120] 分钟;缺失或读不出 = 0(关闭)。 */
    public static int clampMinutes(String raw) {
        if (raw == null || raw.trim().isEmpty()) return DEFAULT_MINUTES;
        try {
            int value = Integer.parseInt(raw.trim());
            return Math.max(0, Math.min(MAX_MINUTES, value));
        } catch (NumberFormatException e) {
            return DEFAULT_MINUTES;
        }
    }

    /**
     * 本局可以玩到什么时候。活动没有结束时间 ⇒ null(不限);结束前开局 ⇒ end + 宽限;否则 ⇒ end。
     *
     * @param runStartedAt 本局开局时间;null = 还没开局
     */
    public static Date playUntil(Date endDate, Date runStartedAt, int graceMinutes) {
        if (endDate == null) return null;
        if (runStartedAt == null || !runStartedAt.before(endDate) || graceMinutes <= 0) return endDate;
        return new Date(endDate.getTime() + graceMinutes * 60_000L);
    }

    /** 活动已过 end_date,但本局在结束前开局且仍在宽限内 ⇒ true(放行继续)。 */
    public static boolean inGrace(Date endDate, Date runStartedAt, Date now, int graceMinutes) {
        if (endDate == null || now == null || now.before(endDate)) return false;
        Date until = playUntil(endDate, runStartedAt, graceMinutes);
        return until != null && now.before(until);
    }
}
