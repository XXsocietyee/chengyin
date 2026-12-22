package com.chengyinhub.business.service.impl;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import com.chengyinhub.business.domain.PlayPresenceCandidate;
import com.chengyinhub.common.core.age.AgeGatePolicy;
import com.chengyinhub.common.enums.AgeBand;

/**
 * 「这位观看者能看到谁」的纯规则(不碰库、不碰 Redis),单测可逐条拿掉验证。
 *
 * <ol>
 *   <li>账号停用、已删、注销中 / 已注销:永不出现(规则 5)</li>
 *   <li>任一方向拉黑:永不出现(规则 5)</li>
 *   <li>EVENT:没有当天有效报名的人永不出现(规则 6)</li>
 *   <li>本人没对这个游戏说「让看」:不出现;例外是同一支进行中队伍的队友(规则 1、2)</li>
 *   <li>陌生人(同俱乐部 / 其他):观看者或对方任一方不是确认成年 → 不出现;队友、互关好友不受影响(规则 7)</li>
 * </ol>
 * 排序:队友 → 好友 → 同俱乐部 → 其他;组内按观看者专属的稳定键(规则 4)。
 */
public final class PlayPresenceRules
{
    public static final String TEAM = "TEAM";
    public static final String FRIEND = "FRIEND";
    public static final String CLUB = "CLUB";
    public static final String NONE = "NONE";

    private PlayPresenceRules()
    {
    }

    /** 一个通过了全部规则的人。 */
    public static final class Allowed
    {
        public final PlayPresenceCandidate row;
        public final String relation;
        final int rank;
        final String order;

        Allowed(PlayPresenceCandidate row, String relation, int rank, String order)
        {
            this.row = row;
            this.relation = relation;
            this.rank = rank;
            this.order = order;
        }
    }

    public interface OrderKey
    {
        String of(long personId);
    }

    /**
     * @param viewerId          观看者
     * @param viewerRow         观看者本人那一行(读年龄);null = 读不到 → 按未成年处理
     * @param rows              候选人(可含观看者本人,会被跳过)
     * @param presentTeammates  在场的队友
     * @param event             是否 EVENT
     * @return 全部允许看到的人,已排序(调用方截前 20)
     */
    public static List<Allowed> allowed(long viewerId, PlayPresenceCandidate viewerRow,
            Collection<PlayPresenceCandidate> rows, Set<Long> presentTeammates, boolean event,
            LocalDate today, boolean teenAccessEnabled, OrderKey orderKey)
    {
        boolean viewerAdult = viewerRow != null && isAdult(viewerRow, today, teenAccessEnabled);
        List<Allowed> out = new ArrayList<>();
        for (PlayPresenceCandidate row : rows)
        {
            if (row == null || row.getMemberId() == null || row.getMemberId() == viewerId)
            {
                continue;
            }
            if (!isActiveAccount(row))
            {
                continue;
            }
            if (row.flag(row.getBlocked()))
            {
                continue;
            }
            if (event && !row.flag(row.getEventOk()))
            {
                continue;
            }
            boolean teammate = presentTeammates.contains(row.getMemberId());
            if (!teammate && !row.flag(row.getVisible()))
            {
                continue;
            }
            String relation = teammate ? TEAM : row.flag(row.getFriend()) ? FRIEND : row.flag(row.getClub()) ? CLUB : NONE;
            boolean stranger = CLUB.equals(relation) || NONE.equals(relation);
            if (stranger && (!viewerAdult || !isAdult(row, today, teenAccessEnabled)))
            {
                continue;
            }
            out.add(new Allowed(row, relation, rank(relation), orderKey.of(row.getMemberId())));
        }
        out.sort(Comparator.comparingInt((Allowed a) -> a.rank).thenComparing(a -> a.order));
        return out;
    }

    static int rank(String relation)
    {
        switch (relation)
        {
            case TEAM: return 0;
            case FRIEND: return 1;
            case CLUB: return 2;
            default: return 3;
        }
    }

    /** 启用、未删、未在注销流程里。 */
    public static boolean isActiveAccount(PlayPresenceCandidate row)
    {
        return Integer.valueOf(1).equals(row.getStatus())
                && Integer.valueOf(0).equals(row.getDelFlag())
                && (row.getDeregisterStatus() == null || "NORMAL".equals(row.getDeregisterStatus()));
    }

    /** 用 #453 的 AgeGatePolicy 判定;任何读不出来的情况一律按「不是成年」。 */
    public static boolean isAdult(PlayPresenceCandidate row, LocalDate today, boolean teenAccessEnabled)
    {
        try
        {
            LocalDate adultFrom = row.getAdultFrom() == null ? null : LocalDate.parse(row.getAdultFrom());
            return AgeGatePolicy.effectiveBand(row.getAgeBand(), adultFrom, today, teenAccessEnabled) == AgeBand.ADULT;
        }
        catch (RuntimeException unreadable)
        {
            return false;
        }
    }
}
