package com.chengyinhub.business.task;

import com.chengyinhub.business.service.passport.PassportRewardService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 护照集齐奖励:保留期(默认 14 天)已过还没取件的号码退回给其他人。
 * 注册见 migration_20261219_passport.sql(sys_job 暂停态,随 feature.flag.passportSets 一起启用)。
 */
@Component("passportRewardExpiryTask")
public class PassportRewardExpiryTask {
    private static final Logger log = LoggerFactory.getLogger(PassportRewardExpiryTask.class);
    private final PassportRewardService rewards;

    public PassportRewardExpiryTask(PassportRewardService rewards) {
        this.rewards = rewards;
    }

    public void run() {
        int n = rewards.expireDue();
        if (n > 0) log.info("passport reward claims expired n={}", n);
    }
}
