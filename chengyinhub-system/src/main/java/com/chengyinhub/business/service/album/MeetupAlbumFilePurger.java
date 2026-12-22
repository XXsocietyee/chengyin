package com.chengyinhub.business.service.album;

import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 相册存储对象删除队列(meetup_album_file_purge)。行在删照片的同一事务里入队,事务提交后立即删;
 * 删失败按退避留在队列里,由之后任意一次相册写操作或注销提交后顺带重试(每次最多 {@link #BATCH} 行)。
 * 没有单独的定时任务:见 PR 说明「open questions」。
 */
@Component
public class MeetupAlbumFilePurger {
    static final int BATCH = 10;
    private static final long LEASE_MS = 10 * 60 * 1000L;
    private static final long MAX_BACKOFF_MS = 24 * 60 * 60 * 1000L;
    private static final Logger log = LoggerFactory.getLogger(MeetupAlbumFilePurger.class);

    private final MeetupAlbumMapper mapper;
    private final MeetupAlbumFiles files;
    /** afterCommit 里原事务的连接仍绑定在线程上:队列写必须开独立事务(REQUIRES_NEW),不能落在已提交的连接上。 */
    private final TransactionTemplate own;

    @Autowired
    public MeetupAlbumFilePurger(MeetupAlbumMapper mapper, MeetupAlbumFiles files, PlatformTransactionManager transactions) {
        this.mapper = mapper;
        this.files = files;
        if (transactions == null) {
            this.own = null;
        } else {
            this.own = new TransactionTemplate(transactions);
            this.own.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        }
    }

    MeetupAlbumFilePurger(MeetupAlbumMapper mapper, MeetupAlbumFiles files) {
        this(mapper, files, null);
    }

    private <T> T write(java.util.function.Supplier<T> action) {
        return own == null ? action.get() : own.execute(status -> action.get());
    }

    /** 当前事务提交后跑一轮;不在事务里就直接跑。 */
    public void drainAfterCommit() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    drainQuietly();
                }
            });
        } else {
            drainQuietly();
        }
    }

    void drainQuietly() {
        try {
            drain(new Date());
        } catch (RuntimeException e) {
            log.warn("相册存储对象删除队列本轮未完成,留待下次重试: {}", e.getClass().getSimpleName());
        }
    }

    /** 返回本轮删除成功的对象数(写操作后顺带的一轮,最多 {@link #BATCH} 行)。 */
    public int drain(Date now) {
        return drain(now, BATCH);
    }

    /**
     * 定时任务与写操作共用的一轮:最多 limit 行。两台服务器同时跑也安全 —— 每行先用条件 UPDATE 领取
     * (next_attempt_at 推到租约之后),没领到的跳过,所以同一对象不会被两边同时删。
     */
    public int drain(Date now, int limit) {
        int batch = Math.max(1, Math.min(limit, 200));
        int done = 0;
        List<Map<String, Object>> due = write(() -> mapper.selectDuePurges(now, batch));
        for (Map<String, Object> row : due) {
            Long id = ((Number) row.get("id")).longValue();
            String key = (String) row.get("objectKey");
            int attempts = row.get("attemptCount") == null ? 0 : ((Number) row.get("attemptCount")).intValue();
            if (write(() -> mapper.claimPurge(id, now, new Date(now.getTime() + LEASE_MS))) != 1) continue;
            try {
                files.delete(key);
                write(() -> mapper.markPurgeDone(id, now));
                done++;
            } catch (RuntimeException e) {
                long backoff = Math.min(MAX_BACKOFF_MS, (5 * 60 * 1000L) << Math.min(attempts, 10));
                write(() -> mapper.deferPurge(id, new Date(now.getTime() + backoff), now));
                log.warn("相册存储对象删除失败,已排队重试 purgeId={} attempt={}", id, attempts + 1);
            }
        }
        return done;
    }
}
