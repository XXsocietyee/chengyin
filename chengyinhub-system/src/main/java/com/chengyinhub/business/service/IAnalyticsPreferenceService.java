package com.chengyinhub.business.service;

import java.util.Date;

/** 会员「使用数据」开关：读、写，以及行为事件写库前的放行判定。 */
public interface IAnalyticsPreferenceService {

    /** 本人当前状态；没有记录时按配置缺省值。读失败抛 IllegalStateException。 */
    State state(Long memberId);

    /** 本人设置开关；返回设置后的状态。写失败抛 IllegalStateException。 */
    State set(Long memberId, boolean enabled);

    /**
     * 行为事件写库前的判定；读不到开关时返回「全部丢弃」，绝不因为读失败而落库。
     *
     * @param lockForWrite true = 在当前事务里加行锁读取（事件写入路径用）
     */
    Gate gate(Long memberId, boolean lockForWrite);

    /** @param source DEFAULT = 本人从未设置，沿用配置；MEMBER = 本人设置过 */
    record State(boolean enabled, Date changedAt, String source) {}

    /**
     * @param dropAll  true = 本批全部丢弃
     * @param notBefore 非空时，发生时间早于它的事件丢弃（重新打开之前、关闭期间攒下的旧事件）
     */
    record Gate(boolean dropAll, Date notBefore) {
        public static final Gate DROP_ALL = new Gate(true, null);
        public static final Gate KEEP_ALL = new Gate(false, null);

        public boolean drops(Date occurredAt) {
            if (dropAll) return true;
            return notBefore != null && (occurredAt == null || occurredAt.before(notBefore));
        }
    }
}
