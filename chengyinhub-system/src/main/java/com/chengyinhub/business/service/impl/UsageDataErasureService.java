package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.mapper.BizEventLogMapper;
import com.chengyinhub.business.mapper.MemberAnalyticsPreferenceMapper;
import com.chengyinhub.business.mapper.TmsBrowseRecordMapper;
import com.chengyinhub.business.support.UsageDataReadGuard;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Date;
import java.util.List;
import java.util.function.Supplier;

/**
 * 关掉使用数据后删除本人已存的行为事件（biz_event_log）与浏览记录（tms_browse_record）。
 * 开关 chengyin.analytics.erase-events-on-opt-out.enabled，缺省 false：关着时什么都不做，也不碰待删列。
 *
 * <p>做法：开关真的改成「关」的同一事务里，AnalyticsPreferenceServiceImpl 在 member_analytics_preference 记下
 * erase_events_before（关闭时刻）；提交后这里分批删除本人早于这个时刻的行，每句至多 {@link #BATCH} 行、各自一个
 * 短事务，删完再把 erase_events_before 清回空。进程在中途退出时，待删记录还在表里，{@link #drainPending()}
 * （UsageDataErasureJob 定时调用）接着删；未删完期间，报表与浏览数经 {@link UsageDataReadGuard} 不读这些行。
 * 重复执行无害：删过的行不会再出现，清空只对同一时刻生效。本人中途又打开，时刻不变，只删关闭之前的行。
 */
@Service
public class UsageDataErasureService {
    private static final Logger log = LoggerFactory.getLogger(UsageDataErasureService.class);
    static final int BATCH = 500;
    /** 一次 drain 对一个会员至多删的批数；没删完的留给定时步骤。 */
    static final int MAX_BATCHES_PER_MEMBER = 200;
    static final int PENDING_PAGE = 50;

    private final boolean enabled;
    private final MemberAnalyticsPreferenceMapper preferences;
    private final BizEventLogMapper events;
    private final TmsBrowseRecordMapper browses;
    private final TransactionTemplate shortTransaction;

    public UsageDataErasureService(@Value("${chengyin.analytics.erase-events-on-opt-out.enabled:false}") boolean enabled,
                                   MemberAnalyticsPreferenceMapper preferences, BizEventLogMapper events,
                                   TmsBrowseRecordMapper browses,
                                   PlatformTransactionManager transactionManager) {
        this.enabled = enabled;
        this.preferences = preferences;
        this.events = events;
        this.browses = browses;
        if (transactionManager == null) {
            // 只在单测里：每句自动提交。
            this.shortTransaction = null;
        } else {
            TransactionTemplate template = new TransactionTemplate(transactionManager);
            // 提交后回调里资源仍绑在原事务上，必须另起事务；READ COMMITTED 下按会员删不留间隙锁。
            template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            template.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
            this.shortTransaction = template;
        }
        UsageDataReadGuard.configure(enabled);
    }

    public boolean enabled() {
        return enabled;
    }

    /**
     * 在开关的事务里调用：记下本人 before 之前的行待删，并在提交后立即开始删。
     * 开关关着时什么都不做。调用方须已锁住本人的 member_analytics_preference 行。
     */
    public void requestErasure(Long memberId, Date before) {
        if (!enabled) return;
        if (preferences.markEventErasure(memberId, before) != 1) {
            throw new IllegalStateException("使用数据清除待办写入失败");
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    drainQuietly(memberId);
                }
            });
        }
        // 没有事务（只在单测里）：不立即删，由 drainPending 续删。
    }

    /** 删本人待删的行；返回 true = 已删完（或本来就没有待删）。失败抛出，待删记录保留。 */
    public boolean drain(Long memberId) {
        if (!enabled || memberId == null || memberId <= 0) return true;
        for (int round = 0; round < MAX_BATCHES_PER_MEMBER; round++) {
            Date before = preferences.selectEventErasureBefore(memberId);
            if (before == null) return true;
            int deletedEvents = inShortTransaction(() -> events.eraseByMemberBefore(memberId, before, BATCH));
            int deletedViews = inShortTransaction(() -> browses.eraseByMemberBefore(memberId, before, BATCH));
            if (deletedEvents < BATCH && deletedViews < BATCH) {
                // 清空只对同一时刻生效：期间本人又关了一次（时刻更新），下一轮按新时刻再删。
                inShortTransaction(() -> preferences.clearEventErasure(memberId, before));
            }
        }
        return preferences.selectEventErasureBefore(memberId) == null;
    }

    /** 定时续删（含进程中途退出留下的）：每次至多一页会员，单个会员失败不挡其他人。 */
    public int drainPending() {
        if (!enabled) return 0;
        List<Long> pending = preferences.selectPendingEventErasures(PENDING_PAGE);
        int finished = 0;
        for (Long memberId : pending) {
            if (drainQuietly(memberId)) finished++;
        }
        return finished;
    }

    private boolean drainQuietly(Long memberId) {
        try {
            return drain(memberId);
        } catch (RuntimeException failure) {
            // 不记会员号以外的内容；待删记录还在，定时步骤会再来。
            log.warn("使用数据清除未完成，稍后重试 memberId={} failureType={}", memberId, failure.getClass().getSimpleName());
            return false;
        }
    }

    private int inShortTransaction(Supplier<Integer> step) {
        if (shortTransaction == null) return step.get();
        Integer result = shortTransaction.execute(status -> step.get());
        return result == null ? 0 : result;
    }
}
