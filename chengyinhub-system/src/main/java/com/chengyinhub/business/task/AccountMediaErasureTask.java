package com.chengyinhub.business.task;

import com.chengyinhub.business.service.impl.AccountMediaErasureService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** 会员照片文件(注销、已删帖文)的延后删除;开关 account.media.erasure.enabled 关着时只报数。 */
@Component("accountMediaErasureTask")
public class AccountMediaErasureTask {
    private static final Logger logger = LoggerFactory.getLogger(AccountMediaErasureTask.class);
    private final AccountMediaErasureService erasureService;

    public AccountMediaErasureTask(AccountMediaErasureService erasureService) {
        this.erasureService = erasureService;
    }

    public void run() {
        try {
            erasureService.runOnce();
        } catch (Exception batchFailure) {
            logger.error("照片文件删除批次失败,等待下一轮 exceptionType={}", batchFailure.getClass().getSimpleName());
        }
    }
}
