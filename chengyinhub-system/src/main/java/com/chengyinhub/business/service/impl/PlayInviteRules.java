package com.chengyinhub.business.service.impl;

import java.time.LocalDate;
import com.chengyinhub.business.domain.PlayInvite;
import com.chengyinhub.business.domain.PlayPresenceCandidate;

/**
 * 邀请的纯规则(不碰库),单测可逐条拿掉验证。账号、拉黑与年龄判据直接用 {@link PlayPresenceRules} 的同一方法,
 * 不另写一套。
 */
public final class PlayInviteRules
{
    public static final long LIFETIME_MS = 10 * 60_000L;
    public static final long RATE_WINDOW_MS = 10 * 60_000L;
    public static final int RATE_MAX = 10;
    public static final long DECLINE_COOLDOWN_MS = 24 * 3_600_000L;
    public static final long RETENTION_MS = 48 * 3_600_000L;

    public static final String CAN_INVITE = "CAN_INVITE";
    public static final String SENT = "SENT";
    public static final String IN_YOUR_TEAM = "IN_YOUR_TEAM";
    public static final String UNAVAILABLE = "UNAVAILABLE";

    private PlayInviteRules()
    {
    }

    /**
     * 两人此刻还能不能凑到一起(接受时重查;发送时由在场名单的同一套规则把关)。
     *
     * @param senderRow   发起人那一行(selectCandidates 以发起人为观看者查出)
     * @param receiverRow 被邀请人那一行;blocked / friend / eventOk 都是相对发起人
     * @param teammates   两人现在是同一支进行中队伍的队友
     */
    public static boolean pairAllowed(PlayPresenceCandidate senderRow, PlayPresenceCandidate receiverRow,
            boolean teammates, boolean event, LocalDate today, boolean teenAccessEnabled)
    {
        if (senderRow == null || receiverRow == null)
        {
            return false;
        }
        if (!PlayPresenceRules.isActiveAccount(senderRow) || !PlayPresenceRules.isActiveAccount(receiverRow))
        {
            return false;
        }
        if (receiverRow.flag(receiverRow.getBlocked()))
        {
            return false;
        }
        if (event && (!senderRow.flag(senderRow.getEventOk()) || !receiverRow.flag(receiverRow.getEventOk())))
        {
            return false;
        }
        // 陌生人之间:两边都必须是确认成年;好友(互关)或现在的队友不受限。读不出年龄 = 不是成年。
        boolean friend = receiverRow.flag(receiverRow.getFriend());
        if (!friend && !teammates)
        {
            return PlayPresenceRules.isAdult(senderRow, today, teenAccessEnabled)
                    && PlayPresenceRules.isAdult(receiverRow, today, teenAccessEnabled);
        }
        return true;
    }

    /** 还开着:SENT,或(只对发起人)被拒但还没到点。 */
    public static boolean openFor(PlayInvite invite, boolean sender, long nowMs)
    {
        if (invite == null || invite.getExpiresMs() == null || invite.getExpiresMs() <= nowMs)
        {
            return false;
        }
        return PlayInvite.SENT.equals(invite.getState()) || (sender && PlayInvite.DECLINED.equals(invite.getState()));
    }

    /**
     * 对外状态。发起人看不到「被拒」:到点前是 SENT,到点后是 EXPIRED,与没人理的邀请一模一样。
     * 被邀请人自己拒的,他那边看到 DECLINED。
     */
    public static String visibleState(PlayInvite invite, boolean sender, long nowMs)
    {
        String state = invite.getState();
        if (PlayInvite.ACCEPTED.equals(state) || PlayInvite.CANCELLED.equals(state))
        {
            return state;
        }
        boolean expired = invite.getExpiresMs() == null || invite.getExpiresMs() <= nowMs;
        if (PlayInvite.DECLINED.equals(state))
        {
            if (!sender)
            {
                return PlayInvite.DECLINED;
            }
            return expired ? PlayInvite.EXPIRED : PlayInvite.SENT;
        }
        return expired ? PlayInvite.EXPIRED : PlayInvite.SENT;
    }

    /**
     * 名单里一个人的邀请按钮。
     *
     * @param teammate    在场名单给的关系是 TEAM
     * @param sentOpen    我发给他的邀请还开着(被拒了也算,直到到点)
     * @param eventNoSeat EVENT 且我没有有空位的活动队
     */
    public static String personState(boolean teammate, boolean sentOpen, boolean eventNoSeat)
    {
        if (teammate)
        {
            return IN_YOUR_TEAM;
        }
        if (sentOpen)
        {
            return SENT;
        }
        return eventNoSeat ? UNAVAILABLE : CAN_INVITE;
    }
}
