package com.chengyinhub.web.job;

import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import com.chengyinhub.business.service.impl.AccountPublicContentEraser;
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
    private final AccountPublicContentEraser publicContentEraser;

    public AccountDeregistrationJob(IAccountDeregistrationService deregistrationService,
                                    AppleTokenService appleTokenService,
                                    @org.springframework.context.annotation.Lazy AccountPublicContentEraser publicContentEraser) {
        this.deregistrationService = deregistrationService;
        this.appleTokenService = appleTokenService;
        this.publicContentEraser = publicContentEraser;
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
            // 可重复步骤:注销时因未结审核/举报单留证的公开内容,结案后在这里清空(开关关着时什么都不做)。
            try {
                publicContentEraser.releaseHeld(now);
            } catch (RuntimeException e) {
                log.warn("public content release step failed type={}", e.getClass().getSimpleName());
            }
        }
    }
}
