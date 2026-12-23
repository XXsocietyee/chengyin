package com.chengyinhub.web.job;

import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;

import java.util.Date;

@Component
@ConditionalOnProperty(name = "chengyin.jobs.enabled", havingValue = "true", matchIfMissing = true)
public class AccountDeregistrationJob {
    private static final Logger log = LoggerFactory.getLogger(AccountDeregistrationJob.class);

    private final IAccountDeregistrationService deregistrationService;
    private final AppleTokenService appleTokenService;

    public AccountDeregistrationJob(IAccountDeregistrationService deregistrationService,
                                    AppleTokenService appleTokenService) {
        this.deregistrationService = deregistrationService;
        this.appleTokenService = appleTokenService;
    }

    public void executeDueDeregistrations() {
        Date now = new Date();
        try {
            deregistrationService.executeDue(now);
        } finally {
            // 可重试步骤:撤销已完成注销账号的 Sign in with Apple 令牌。注销结论已先提交,
            // 这里失败只留待下一轮(退避重试 + 审计),绝不回滚、也不阻塞注销本身。
            try {
                appleTokenService.revokeDue(now);
            } catch (RuntimeException e) {
                log.warn("apple token revoke step failed type={}", e.getClass().getSimpleName());
            }
            // 可重试步骤:已注销账号剩下的关系清理(开关默认关);失败留待下一轮。
            try {
                deregistrationService.finishRelations(now);
            } catch (RuntimeException e) {
                log.warn("relation follow-up step failed type={}", e.getClass().getSimpleName());
            }
        }
    }
}
