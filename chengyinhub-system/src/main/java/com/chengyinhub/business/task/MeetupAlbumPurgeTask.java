package com.chengyinhub.business.task;

import com.chengyinhub.business.service.album.MeetupAlbumFilePurger;
import com.chengyinhub.business.service.album.MeetupAlbumRetention;
import java.util.Date;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 活动相册定时清理(sys_job:meetupAlbumPurgeTask.run(),由 POST_DEPLOY 迁移登记):
 * ① 已删除/已取消场次满 30 天的照片交给删除队列(每轮最多 {@link #BATCH} 张);
 * ② 删除队列每轮最多 {@link #BATCH} 个对象,没人再写的相册也能删掉已排队的文件。
 * 不看功能开关:开关关着时清理照样要做。两台服务器同时跑也安全(逐行领取/行锁复核)。
 */
@Component("meetupAlbumPurgeTask")
public class MeetupAlbumPurgeTask {
    static final int BATCH = 50;
    private static final Logger log = LoggerFactory.getLogger(MeetupAlbumPurgeTask.class);

    private final MeetupAlbumRetention retention;
    private final MeetupAlbumFilePurger purger;

    public MeetupAlbumPurgeTask(MeetupAlbumRetention retention, MeetupAlbumFilePurger purger) {
        this.retention = retention;
        this.purger = purger;
    }

    public void run() {
        Date now = new Date();
        MeetupAlbumRetention.Result expired = null;
        try {
            expired = retention.sweep(now, BATCH);
        } catch (RuntimeException e) {
            // 保留期这一步整体失败也不能挡住删文件
            log.warn("活动相册保留期清理失败,继续删除队列 exceptionType={}", e.getClass().getSimpleName());
        }
        int deleted = 0;
        try {
            deleted = purger.drain(now, BATCH);
        } catch (RuntimeException e) {
            log.warn("活动相册删除队列本轮失败 exceptionType={}", e.getClass().getSimpleName());
        }
        log.info("活动相册清理完成 expiredPhotos={} expiredFailed={} deletedFiles={}",
                expired == null ? 0 : expired.moved(), expired == null ? -1 : expired.failed(), deleted);
    }
}
