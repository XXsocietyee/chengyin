package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Date;

/**
 * 会员「使用数据」开关。缺省值只有一个来源：配置 privacy.analytics.default-enabled（缺省 true = 今天的行为）。
 * 法务确认中国大陆 / 加州能否缺省为开之前不得改这个缺省值的语义，见 docs/api/analytics-opt-out.md。
 */
@Service
public class AnalyticsPreferenceServiceImpl implements IAnalyticsPreferenceService {
    static final String SOURCE_DEFAULT = "DEFAULT";
    static final String SOURCE_MEMBER = "MEMBER";

    private final MemberAnalyticsPreferenceMapper mapper;
    private final boolean defaultEnabled;

    public AnalyticsPreferenceServiceImpl(MemberAnalyticsPreferenceMapper mapper,
                                          @Value("${privacy.analytics.default-enabled:true}") boolean defaultEnabled) {
        this.mapper = mapper;
        this.defaultEnabled = defaultEnabled;
    }

    @Override
    public State state(Long memberId) {
        requireMember(memberId);
        MemberAnalyticsPreference row;
        try {
            row = mapper.selectByMemberId(memberId);
        } catch (RuntimeException e) {
            throw new IllegalStateException("使用数据开关读取失败", e);
        }
        return toState(row);
    }

    @Override
    public State set(Long memberId, boolean enabled) {
        requireMember(memberId);
        try {
            mapper.upsert(memberId, enabled, new Date());
            return toState(mapper.selectByMemberId(memberId));
        } catch (RuntimeException e) {
            throw new IllegalStateException("使用数据开关保存失败", e);
        }
    }

    @Override
    public Gate gate(Long memberId, boolean lockForWrite) {
        if (memberId == null || memberId <= 0) return Gate.DROP_ALL;
        MemberAnalyticsPreference row;
        try {
            row = lockForWrite ? mapper.selectByMemberIdForUpdate(memberId) : mapper.selectByMemberId(memberId);
        } catch (RuntimeException unreadable) {
            // 读不到开关就不知道本人是否同意：宁可丢事件，也不落库。
            return Gate.DROP_ALL;
        }
        if (row == null) return defaultEnabled ? Gate.KEEP_ALL : Gate.DROP_ALL;
        if (!Boolean.TRUE.equals(row.getEnabled())) return Gate.DROP_ALL;
        // 重新打开后，打开时刻之前发生的事件（含关闭期间攒在手机上的）一律不收。
        return row.getChangedAt() == null ? Gate.DROP_ALL : new Gate(false, row.getChangedAt());
    }

    private State toState(MemberAnalyticsPreference row) {
        if (row == null) return new State(defaultEnabled, null, SOURCE_DEFAULT);
        return new State(Boolean.TRUE.equals(row.getEnabled()), row.getChangedAt(), SOURCE_MEMBER);
    }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new IllegalArgumentException("请先登录");
    }
}
