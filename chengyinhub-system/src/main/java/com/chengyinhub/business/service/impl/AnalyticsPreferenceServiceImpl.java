package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberAnalyticsPreference;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.MemberInterestProfileMapper;
import com.chengyinhub.business.mapper.RecommendationScoreDailyMapper;
import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.UUID;

/**
 * 会员「使用数据」开关。本人没选过时的缺省值按会话渠道取两个配置之一：
 * privacy.analytics.default-enabled-app（iPhone App，缺省 false：先征得同意）与
 * privacy.analytics.default-enabled-mini（小程序和没有渠道的旧会话，缺省 true）。见 docs/api/analytics-opt-out.md。
 */
@Service
public class AnalyticsPreferenceServiceImpl implements IAnalyticsPreferenceService {
    static final String SOURCE_DEFAULT = "DEFAULT";
    static final String SOURCE_MEMBER = "MEMBER";
    /** 选择历史写进 consent_record（只追加、注销后保留）；doc_type 固定，按它另行做保留期清理。 */
    static final String HISTORY_DOC_TYPE = "usage_data";
    static final String HISTORY_DOC_VERSION = "1";
    static final String HISTORY_SCENE_SETTINGS = "privacy_settings";
    static final String HISTORY_SCENE_ACCOUNT_LINK = "account_link";

    private final MemberAnalyticsPreferenceMapper mapper;
    private final boolean defaultEnabledApp;
    private final boolean defaultEnabledMini;

    /** 关掉时一并删除由使用数据算出的个人画像与推荐分（原始事件另由 UsageDataErasureService 按开关删，见 docs/api/analytics-opt-out.md）。 */
    @Autowired
    private MemberInterestProfileMapper interestProfileMapper;
    @Autowired
    private RecommendationScoreDailyMapper recommendationScoreDailyMapper;
    /** 每次真实改动（开 / 关、时间）追加一条 consent_record，不写 IP。 */
    @Autowired
    private IConsentRecordService consentRecordService;
    /** 关掉时删已存的行为事件与浏览记录；有自己的开关，缺省关。 */
    @Autowired(required = false)
    private UsageDataErasureService usageDataErasure;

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
     * 真的改了取值（含第一次选择）时，同一事务追加一条选择历史；清除开关打开时再记下待删的已存记录，提交后开始删。
     * READ COMMITTED：锁本人这一行时，没有行也不留间隙锁，不同会员第一次选择互不阻塞。
     */
    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public State set(Long memberId, boolean enabled) {
        requireMember(memberId);
        try {
            Date now = new Date();
            boolean changed = writeIfChanged(memberId, enabled, now);
            if (changed) {
                recordHistory(memberId, enabled, HISTORY_SCENE_SETTINGS);
            }
            if (!enabled) {
                eraseDerivedData(memberId);
                if (changed) {
                    requestEventErasure(memberId, now);
                }
            }
            // 刚写过行，渠道不影响结果（本人的选择优先）。
            return toState(mapper.selectByMemberId(memberId), CHANNEL_UNREADABLE);
        } catch (RuntimeException e) {
            throw new IllegalStateException("使用数据开关保存失败", e);
        }
    }

    /** 锁本人这一行后比较旧值；返回 true = 真的改了（含第一次选择）。同值不动 changed_at。 */
    private boolean writeIfChanged(Long memberId, boolean enabled, Date now) {
        MemberAnalyticsPreference current = mapper.selectByMemberIdForUpdate(memberId);
        if (current == null) {
            try {
                mapper.insertChoice(memberId, enabled, now);
                return true;
            } catch (DuplicateKeyException concurrentFirstChoice) {
                // 同一会员的另一次请求刚插入并已提交（未提交时插入会等它）：按那一行比较。
                current = mapper.selectByMemberIdForUpdate(memberId);
                if (current == null) throw concurrentFirstChoice;
            }
        }
        if (Boolean.TRUE.equals(current.getEnabled()) == enabled) {
            return false;
        }
        if (mapper.updateChoice(memberId, enabled, now) != 1) {
            throw new IllegalStateException("使用数据开关未写入");
        }
        return true;
    }

    /** 选择历史：一次真实改动一条，AGREE = 打开、REVOKE = 关闭；不写 IP。 */
    private void recordHistory(Long memberId, boolean enabled, String scene) {
        if (consentRecordService == null) {
            throw new IllegalStateException("选择历史未接线");
        }
        consentRecordService.record(memberId, HISTORY_DOC_TYPE, HISTORY_DOC_VERSION, scene,
                enabled ? "AGREE" : "REVOKE", "usage-data-" + UUID.randomUUID(), null);
    }

    /** 清除开关关着时什么都不做（与今天一样）。 */
    private void requestEventErasure(Long memberId, Date before) {
        if (usageDataErasure != null && usageDataErasure.enabled()) {
            usageDataErasure.requestErasure(memberId, before);
        }
    }

    private boolean erasingEvents() {
        return usageDataErasure != null && usageDataErasure.enabled();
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
        boolean keptChanged;
        if (retiredOn && keptOn) {
            // 「开」从合并这一刻算：任一账号此前排队的事件都不收。
            keptChanged = kept == null;
            mapper.writeChoice(toMemberId, true, now);
            if (keptChanged) recordHistory(toMemberId, true, HISTORY_SCENE_ACCOUNT_LINK);
            mapper.deleteByMemberId(fromMemberId);
            return;
        }
        // 任一方「关」就是「关」；时间取已关一方的选择时间。
        keptChanged = kept == null || Boolean.TRUE.equals(kept.getEnabled());
        Date offAt = kept != null && !Boolean.TRUE.equals(kept.getEnabled()) ? kept.getChangedAt() : retired.getChangedAt();
        mapper.writeChoice(toMemberId, false, offAt == null ? now : offAt);
        if (keptChanged) recordHistory(toMemberId, false, HISTORY_SCENE_ACCOUNT_LINK);
        eraseDerivedData(toMemberId);
        if (erasingEvents()) {
            // 清除开关打开时，两个账号合并时刻之前的已存记录都删。停用账号的行保留（只为记下待删），删完后它仍是「关」。
            usageDataErasure.requestErasure(toMemberId, now);
            if (retiredOn) {
                mapper.writeChoice(fromMemberId, false, now);
            }
            usageDataErasure.requestErasure(fromMemberId, now);
            return;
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
