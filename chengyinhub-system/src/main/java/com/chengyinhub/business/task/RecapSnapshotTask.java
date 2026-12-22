package com.chengyinhub.business.task;

import com.chengyinhub.business.service.recap.RecapService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 回顾快照:每小时补算本局 / 上一周 / 年度(12-28 起)快照。feature.flag.recapStories 关时空跑。
 * 注册见 migration_20261219_recap.sql(sys_job 暂停态,随开关一起启用)。
 */
@Component("recapSnapshotTask")
public class RecapSnapshotTask {
    private static final Logger log = LoggerFactory.getLogger(RecapSnapshotTask.class);
    private final RecapService recaps;

    public RecapSnapshotTask(RecapService recaps) {
        this.recaps = recaps;
    }

    public void run() {
        int n = recaps.runJob();
        if (n > 0) log.info("recap snapshots computed n={}", n);
    }
}
