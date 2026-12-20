package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioSubmissionService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/submissions")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioSubmissionController extends BaseController {
    private final StudioSubmissionService submissions;

    public ApiStudioSubmissionController(StudioSubmissionService submissions) {
        this.submissions = submissions;
    }

    public record Submit(UUID vaultId, UUID projectId, int version, UUID requestId) {}
    public record Withdraw(UUID submissionId, UUID requestId) {}

    @PostMapping(path = "/submit", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult submit(@RequestBody Submit body, HttpServletResponse response) {
        return call(response, member -> submissions.submit(member, body.vaultId(), body.projectId(),
                body.version(), body.requestId()));
    }

    @GetMapping("/copy")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult copy(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> submissions.copy(member, submissionId));
    }

    @PostMapping(path = "/revise", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult revise(@RequestBody StudioSubmissionService.Revise body, HttpServletResponse response) {
        return call(response, member -> submissions.revise(member, body));
    }

    @GetMapping("/history")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult history(@RequestParam(required = false) Long beforeId, HttpServletResponse response) {
        return call(response, member -> submissions.history(member, beforeId));
    }

    @GetMapping("/compare")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult compare(@RequestParam UUID referenceId, @RequestParam UUID candidateId, HttpServletResponse response) {
        return call(response, member -> submissions.compare(member, referenceId, candidateId));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam UUID vaultId, @RequestParam UUID projectId,
                             @RequestParam int version, HttpServletResponse response) {
        return call(response, member -> submissions.status(member, vaultId, projectId, version));
    }

    @PostMapping(path = "/withdraw", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult withdraw(@RequestBody Withdraw body, HttpServletResponse response) {
        return call(response, member -> submissions.withdraw(member, body.submissionId(), body.requestId()));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(action.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
