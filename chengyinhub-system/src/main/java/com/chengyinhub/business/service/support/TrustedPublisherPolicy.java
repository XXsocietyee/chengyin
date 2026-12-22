package com.chengyinhub.business.service.support;

/**
 * 可信发布者自动通过的条件判定(纯函数,不读库)。全部条件成立才放行;任何一条不成立 = 原有人工审核。
 *
 * <p>事实由 {@code TrustedPublisherServiceImpl} 从库里装配,判定只看事实,便于逐条单测。
 */
public final class TrustedPublisherPolicy {

    /** 不能自动通过的原因;{@code null} 表示全部条件成立。 */
    public enum Denial {
        FEATURE_OFF,
        ACTOR_NOT_LISTED,
        ACTOR_NOT_OWNER,
        NOT_ORIENTEERING,
        NO_PAID_SELF_PLAY,
        MERCHANT_INVOLVED,
        CLUB_INVOLVED,
        COOPERATION_INVOLVED,
        RECRUITING,
        PAID_EVENT_TICKETS,
        CONTENT_SAFETY_HOLD,
        OPEN_REPORT,
        TEXT_FLAGGED_FOR_CHECK
    }

    /** 判定所需的全部客观事实。 */
    public static final class Facts {
        public boolean featureEnabled;
        public boolean actorListed;
        public boolean actorIsOwner;
        public boolean orienteering;
        public boolean paidSelfPlay;
        /** 进商家池 / 有商家供给位。 */
        public boolean merchantInvolved;
        /** 挂了不归发布者本人的俱乐部 / 开放俱乐部承接 / 有俱乐部承接申请(发布者本人名下的俱乐部不算他方)。 */
        public boolean clubInvolved;
        /** 有合作邀约或生效合作单。 */
        public boolean cooperationInvolved;
        /** 有招募截止或开放招募的章节。 */
        public boolean recruiting;
        /** 主题票(场次票,卖给他人参加的活动票)有收费的。 */
        public boolean paidEventTickets;
        public boolean contentSafetyHold;
        public boolean openReport;
        /** 文本被标记待人工复核(review_flag=1 或有未结的抽检/复核单)。 */
        public boolean textFlagged;
    }

    private TrustedPublisherPolicy() {
    }

    public static Denial check(Facts f) {
        if (f == null || !f.featureEnabled) return Denial.FEATURE_OFF;
        if (!f.actorListed) return Denial.ACTOR_NOT_LISTED;
        if (!f.actorIsOwner) return Denial.ACTOR_NOT_OWNER;
        if (!f.orienteering) return Denial.NOT_ORIENTEERING;
        if (!f.paidSelfPlay) return Denial.NO_PAID_SELF_PLAY;
        if (f.merchantInvolved) return Denial.MERCHANT_INVOLVED;
        if (f.clubInvolved) return Denial.CLUB_INVOLVED;
        if (f.cooperationInvolved) return Denial.COOPERATION_INVOLVED;
        if (f.recruiting) return Denial.RECRUITING;
        if (f.paidEventTickets) return Denial.PAID_EVENT_TICKETS;
        if (f.contentSafetyHold) return Denial.CONTENT_SAFETY_HOLD;
        if (f.openReport) return Denial.OPEN_REPORT;
        if (f.textFlagged) return Denial.TEXT_FLAGGED_FOR_CHECK;
        return null;
    }
}
