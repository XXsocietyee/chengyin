package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.MemberInterestProfileMapper;
import com.chengyinhub.business.mapper.RecommendationScoreDailyMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.util.Date;

/**
 * 会员「使用数据」开关。本人没选过时的缺省值按会话渠道取两个配置之一：
 * privacy.analytics.default-enabled-app（iPhone App，缺省 false：先征得同意）与
 * privacy.analytics.default-enabled-mini（小程序和没有渠道的旧会话，缺省 true）。见 docs/api/analytics-opt-out.md。
 */
@Service
public class AnalyticsPreferenceServiceImpl implements IAnalyticsPreferenceService {
    static final String SOURCE_DEFAULT = "DEFAULT";
    static final String SOURCE_MEMBER = "MEMBER";

    private final MemberAnalyticsPreferenceMapper mapper;
    private final boolean defaultEnabledApp;
    private final boolean defaultEnabledMini;

    /** 关掉时一并删除由使用数据算出的个人画像与推荐分（不删原始事件，见 docs/api/analytics-opt-out.md）。 */
    @Autowired
    private MemberInterestProfileMapper interestProfileMapper;
    @Autowired
    private RecommendationScoreDailyMapper recommendationScoreDailyMapper;

    public AnalyticsPreferenceServiceImpl(MemberAnalyticsPreferenceMapper mapper,
                                          @Value("${privacy.analytics.default-enabled-app:false}") boolean defaultEnabledApp,
                                          @Value("${privacy.analytics.default-enabled-mini:true}") boolean defaultEnabledMini) {
        this.mapper = mapper;
        this.defaultEnabledApp = defaultEnabledApp;
        this.defaultEnabledMini = defaultEnabledMini;
    }

    /** 本人没有选择过时的缺省值：只有小程序会话与没有渠道的旧会话用小程序的值，其余（App、读不到、不认识）用 App 的值。 */
    boolean defaultFor(String loginChannel) {
        if (loginChannel == null || LoginAppUser.CHANNEL_MINI_PROGRAM.equals(loginChannel)) return defaultEnabledMini;
        return defaultEnabledApp;
    }

    @Override
    public State state(Long memberId, String loginChannel) {
        requireMember(memberId);
        MemberAnalyticsPreference row;
        try {
            row = mapper.selectByMemberId(memberId);
        } catch (RuntimeException e) {
            throw new IllegalStateException("使用数据开关读取失败", e);
        }
        return toState(row, loginChannel);
    }

    /**
     * 关掉时在同一事务里删除本人的兴趣画像与推荐分；任何一步失败整次回滚，开关保持原样。
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public State set(Long memberId, boolean enabled) {
        requireMember(memberId);
        try {
            mapper.upsert(memberId, enabled, new Date());
            if (!enabled) {
                eraseDerivedData(memberId);
            }
            // 刚写过行，渠道不影响结果（本人的选择优先）。
            return toState(mapper.selectByMemberId(memberId), CHANNEL_UNREADABLE);
        } catch (RuntimeException e) {
            throw new IllegalStateException("使用数据开关保存失败", e);
        }
    }

    /** 由使用数据算出的个人画像与推荐分；关掉时（set 与账号合并）共用这一处。 */
    private void eraseDerivedData(Long memberId) {
        if (interestProfileMapper == null || recommendationScoreDailyMapper == null) {
            throw new IllegalStateException("画像清理未接线");
        }
        interestProfileMapper.eraseByMember(memberId);
        recommendationScoreDailyMapper.eraseByMember(memberId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void moveChoice(Long fromMemberId, Long toMemberId) {
        requireMember(fromMemberId);
        requireMember(toMemberId);
        MemberAnalyticsPreference retired = mapper.selectByMemberId(fromMemberId);
        if (retired == null) {
            return;
        }
        MemberAnalyticsPreference kept = mapper.selectByMemberId(toMemberId);
        Date now = new Date();
        boolean retiredOn = Boolean.TRUE.equals(retired.getEnabled());
        boolean keptOn = kept == null || Boolean.TRUE.equals(kept.getEnabled());
        if (retiredOn && keptOn) {
            // 「开」从合并这一刻算：任一账号此前排队的事件都不收。
            mapper.writeChoice(toMemberId, true, now);
        } else {
            // 任一方「关」就是「关」；时间取已关一方的选择时间。
            Date offAt = kept != null && !Boolean.TRUE.equals(kept.getEnabled()) ? kept.getChangedAt() : retired.getChangedAt();
            mapper.writeChoice(toMemberId, false, offAt == null ? now : offAt);
            eraseDerivedData(toMemberId);
        }
        mapper.deleteByMemberId(fromMemberId);
    }

    @Override
    public Gate gate(Long memberId, String loginChannel) {
        if (memberId == null || memberId <= 0) return Gate.DROP_ALL;
        MemberAnalyticsPreference row;
        try {
            row = mapper.selectByMemberId(memberId);
        } catch (RuntimeException unreadable) {
            // 读不到开关就不知道本人是否同意：宁可丢事件，也不落库。
            return Gate.DROP_ALL;
        }
        if (row == null) return defaultFor(loginChannel) ? Gate.KEEP_ALL : Gate.DROP_ALL;
        if (!Boolean.TRUE.equals(row.getEnabled())) return Gate.DROP_ALL;
        // 重新打开后，打开时刻之前发生的事件（含关闭期间攒在手机上的）一律不收。
        return row.getChangedAt() == null ? Gate.DROP_ALL : new Gate(false, row.getChangedAt());
    }

    private State toState(MemberAnalyticsPreference row, String loginChannel) {
        if (row == null) return new State(defaultFor(loginChannel), null, SOURCE_DEFAULT);
        return new State(Boolean.TRUE.equals(row.getEnabled()), row.getChangedAt(), SOURCE_MEMBER);
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new IllegalArgumentException("请先登录");
    }
}
