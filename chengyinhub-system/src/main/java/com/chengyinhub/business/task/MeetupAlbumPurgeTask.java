package com.chengyinhub.business.task;

import com.chengyinhub.business.service.album.MeetupAlbumFilePurger;
import java.util.Date;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 活动相册定时清理(sys_job:meetupAlbumPurgeTask.run(),由 POST_DEPLOY 迁移登记):
 * 删除队列每轮最多 {@link #BATCH} 个对象,没人再写的相册也能删掉已排队的文件。
 * 不看功能开关:开关关着时清理照样要做。两台服务器同时跑也安全(逐行条件领取)。
 */
@Component("meetupAlbumPurgeTask")
public class MeetupAlbumPurgeTask {
    static final int BATCH = 50;
    private static final Logger log = LoggerFactory.getLogger(MeetupAlbumPurgeTask.class);

    private final MeetupAlbumFilePurger purger;

    public MeetupAlbumPurgeTask(MeetupAlbumFilePurger purger) {
        this.purger = purger;
    }

    public void run() {
        int deleted = purger.drain(new Date(), BATCH);
        log.info("活动相册清理完成 deletedFiles={}", deleted);
    }
}
