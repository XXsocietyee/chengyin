package com.chengyinhub.business.service;

import java.util.Date;

/**
 * 会员「使用数据」开关：读、写，以及行为事件写库前的放行判定。
 *
 * <p>本人没有选择过时，缺省值看<b>发起请求的会话</b>是从哪一端登录的（LoginAppUser.loginChannel，
 * 由服务端在登录时写入）：iPhone App 用 privacy.analytics.default-enabled-app（缺省 false，先征得同意），
 * 小程序与没有渠道的旧会话用 privacy.analytics.default-enabled-mini（缺省 true）。
 * 读不到会话渠道（{@link #CHANNEL_UNREADABLE}）或渠道值不认识，一律按 App 处理。本人的选择（表里有行）在所有端都优先。
 */
public interface IAnalyticsPreferenceService {

    /** 调用方读不到会话渠道时传这个值：按 App 的缺省值（不采集）处理。 */
    String CHANNEL_UNREADABLE = "UNREADABLE";

    /** 本人当前状态（以该会话的渠道定缺省值）；读失败抛 IllegalStateException。 */
    State state(Long memberId, String loginChannel);

    /**
     * 本人设置开关；返回设置后的状态。关掉时同一事务删除本人的 member_interest_profile 与 recommendation_score_daily 行。
     * 真的改了取值（含第一次选择）时同一事务在 consent_record 追加一条选择历史（doc_type usage_data，不写 IP）；
     * chengyin.analytics.erase-events-on-opt-out.enabled 打开且真的改成「关」时，再记下本人此刻之前的
     * biz_event_log / tms_browse_record 行待删，提交后分批删除。任何一步失败抛 IllegalStateException，开关保持原样。
     */
    State set(Long memberId, boolean enabled);

    /**
     * 账号合并（AccountLinkService.join）时把停用账号的选择带到保留账号，须在合并的同一事务里调用：
     * 停用账号没有行 → 什么都不做；只有停用账号有行 → 保留账号得到同一选择（「开」的时间记为合并时刻，此前排队的事件不收）；
     * 两边都有行 → 任一方是「关」就是「关」；结果是「关」时像 set(false) 一样删除保留账号的画像与推荐分；最后删除停用账号的行。
     * 保留账号的取值真的变了时追加一条选择历史。结果是「关」且清除开关打开时，两个账号合并时刻之前的已存记录都记为待删，
     * 停用账号的行这时保留为「关」（只为记下待删）。
     * 任何一步失败抛异常，由调用方整次回滚。
     */
    void moveChoice(Long fromMemberId, Long toMemberId);

    /**
     * 行为事件写库前的判定；读不到开关时返回「全部丢弃」，绝不因为读失败而落库。
     * 普通读、不加锁：多数会员表里没有行，对不存在的行加锁读会拿间隙锁，挡住别人关开关的插入。
     */
    Gate gate(Long memberId, String loginChannel);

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
