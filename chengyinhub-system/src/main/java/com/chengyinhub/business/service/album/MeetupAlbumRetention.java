package com.chengyinhub.business.service.album;

import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 已删除/已取消场次的相册照片保留期。仓库里没有现成的活动照片保留规则,按负责人定的兜底(待负责人确认):
 * 场次删除或取消后保留 {@link #RETENTION_DAYS} 天,然后照片(连同下架请求、申诉)删掉,对象键交给同一个删除队列。
 * 场次恢复则保留起点作废。两台服务器同时跑也安全:逐张照片行锁 + 复核仍已到期,删过的另一边拿到 null。
 *
 * <p>一张坏照片不能挡住清理:逐张捕获失败、只记异常类型与照片号,按 id 往后继续;失败的不占本轮配额,
 * 但每轮最多尝试 {@link #MAX_ATTEMPTS_FACTOR} 倍配额,防止大批坏行把一轮拖成死循环。
 */
@Component
public class MeetupAlbumRetention {
    public static final int RETENTION_DAYS = 30;
    static final int MAX_ATTEMPTS_FACTOR = 4;
    private static final Logger log = LoggerFactory.getLogger(MeetupAlbumRetention.class);

    /** 一轮的结果:moved 交给删除队列的张数,failed 本轮失败的张数。 */
    public record Result(int moved, int failed) { }

    private final MeetupAlbumMapper mapper;
    private final TransactionTemplate tx;

    @Autowired
    public MeetupAlbumRetention(MeetupAlbumMapper mapper, PlatformTransactionManager transactions) {
        this.mapper = mapper;
        this.tx = transactions == null ? null : new TransactionTemplate(transactions);
    }

    MeetupAlbumRetention(MeetupAlbumMapper mapper) {
        this(mapper, null);
    }

    public Result sweep(Date now, int limit) {
        int batch = Math.max(1, Math.min(limit, 200));
        try {
            mapper.markEndedActivities(now);
        } catch (RuntimeException e) {
            log.warn("相册保留期起点登记失败,本轮继续处理已登记的 exceptionType={}", e.getClass().getSimpleName());
        }
        try {
            mapper.unmarkRestoredActivities();
        } catch (RuntimeException e) {
            log.warn("相册保留期作废失败,本轮继续 exceptionType={}", e.getClass().getSimpleName());
        }
        Date cutoff = new Date(now.getTime() - RETENTION_DAYS * 24L * 3600_000L);
        int moved = 0;
        int failed = 0;
        int attempts = 0;
        long afterId = 0L;
        while (moved < batch && attempts < batch * MAX_ATTEMPTS_FACTOR) {
            List<Long> ids = mapper.selectExpiredPhotoIds(cutoff, afterId, batch - moved);
            if (ids == null || ids.isEmpty()) break;
            for (Long photoId : ids) {
                afterId = photoId;
                attempts++;
                try {
                    Integer one = tx == null ? expire(photoId, cutoff, now) : tx.execute(s -> expire(photoId, cutoff, now));
                    moved += one == null ? 0 : one;
                } catch (RuntimeException e) {
                    failed++;
                    log.warn("相册到期照片处理失败,跳过继续 photoId={} exceptionType={}", photoId, e.getClass().getSimpleName());
                }
                if (moved >= batch || attempts >= batch * MAX_ATTEMPTS_FACTOR) break;
            }
        }
        return new Result(moved, failed);
    }

    private int expire(Long photoId, Date cutoff, Date now) {
        MeetupAlbumPhoto photo = mapper.selectExpiredPhotoForUpdate(photoId, cutoff);
        if (photo == null) return 0;
        mapper.enqueuePurge(photo.getObjectKey(), now);
        mapper.deleteTakedownsOfPhoto(photoId);
        mapper.deleteAppealOfPhoto(photoId);
        return mapper.deletePhoto(photoId) == 1 ? 1 : 0;
    }
}
