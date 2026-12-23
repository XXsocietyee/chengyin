package com.chengyinhub.business.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 续删关掉使用数据后还没删完的行为事件与浏览记录（例如提交后进程退出）。开关关着时不读不写。
 * 用现有的 chengyin.jobs.enabled 调度（BackgroundSchedulingConfig），不进 sys_job；多实例同时跑也无害（删除可重复）。
 */
@Component
public class UsageDataErasureJob {
    private static final Logger log = LoggerFactory.getLogger(UsageDataErasureJob.class);
    private final UsageDataErasureService erasure;
    private final AtomicBoolean running = new AtomicBoolean();

    public UsageDataErasureJob(UsageDataErasureService erasure) {
        this.erasure = erasure;
    }

    @Scheduled(fixedDelayString = "${chengyin.analytics.erase-events-on-opt-out.retry-delay-ms:60000}",
               initialDelayString = "${chengyin.analytics.erase-events-on-opt-out.retry-delay-ms:60000}")
    public void drainPending() {
        if (!erasure.enabled() || !running.compareAndSet(false, true)) return;
        try {
            erasure.drainPending();
        } catch (RuntimeException failure) {
            log.warn("使用数据清除续删暂不可用 failureType={}", failure.getClass().getSimpleName());
        } finally {
            running.set(false);
        }
    }
}
