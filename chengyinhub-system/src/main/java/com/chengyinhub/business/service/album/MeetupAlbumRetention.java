package com.chengyinhub.business.service.album;

import com.chengyinhub.business.mapper.MeetupAlbumMapper;
import java.util.Date;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 已删除/已取消场次的相册照片保留期。仓库里没有现成的活动照片保留规则,按负责人定的兜底:
 * 场次删除或取消后保留 {@link #RETENTION_DAYS} 天,然后照片(连同下架请求、申诉)删掉,对象键交给同一个删除队列。
 * 场次恢复则保留起点作废。两台服务器同时跑也安全:逐张照片行锁 + 复核仍已到期,删过的另一边拿到 null。
 */
@Component
public class MeetupAlbumRetention {
    public static final int RETENTION_DAYS = 30;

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

    /** 返回本轮交给删除队列的照片数。 */
    public int sweep(Date now, int limit) {
        mapper.markEndedActivities(now);
        mapper.unmarkRestoredActivities();
        Date cutoff = new Date(now.getTime() - RETENTION_DAYS * 24L * 3600_000L);
        int moved = 0;
        for (Long photoId : mapper.selectExpiredPhotoIds(cutoff, Math.max(1, Math.min(limit, 200)))) {
            Integer one = tx == null ? expire(photoId, cutoff, now) : tx.execute(s -> expire(photoId, cutoff, now));
            moved += one == null ? 0 : one;
        }
        return moved;
    }

    private int expire(Long photoId, Date cutoff, Date now) {
        com.chengyinhub.business.domain.MeetupAlbumPhoto photo = mapper.selectExpiredPhotoForUpdate(photoId, cutoff);
        if (photo == null) return 0;
        mapper.enqueuePurge(photo.getObjectKey(), now);
        mapper.deleteTakedownsOfPhoto(photoId);
        mapper.deleteAppealOfPhoto(photoId);
        return mapper.deletePhoto(photoId) == 1 ? 1 : 0;
    }
}
