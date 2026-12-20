package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioReleaseService;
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
@RequestMapping("/api/studio/releases")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioReleaseController extends BaseController {
    private final StudioReleaseService releases;

    public ApiStudioReleaseController(StudioReleaseService releases) {
        this.releases = releases;
    }

    public record Listing(UUID submissionId, Integer expectedRevision, Boolean listed) {}
    public record Launch(UUID submissionId, Long teamId, UUID requestId) {}
    public record SwitchDefault(UUID submissionId, Integer expectedRevision, UUID requestId, String reason) {}
    public record LaunchDefault(UUID inviteId, Long teamId, UUID requestId) {}

    @GetMapping("/mine")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult mine(@RequestParam(required = false) Long beforeId, HttpServletResponse response) {
        return call(response, member -> releases.mine(member, beforeId));
    }

    @GetMapping("/journey")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult journey(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> releases.journey(member, submissionId));
    }

    @GetMapping("/info")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult info(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> releases.info(member, submissionId));
    }

    @PostMapping(path = "/listing", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult listing(@RequestBody Listing body, HttpServletResponse response) {
        return call(response, member -> releases.listing(member, body.submissionId(), body.expectedRevision(), body.listed()));
    }

    @PostMapping(path = "/launch", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult launch(@RequestBody Launch body, HttpServletResponse response) {
        return call(response, member -> releases.launch(member, body.submissionId(), body.teamId(), body.requestId()));
    }

    @GetMapping("/default")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult defaultInvite(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> releases.defaultInvite(member, submissionId));
    }

    @PostMapping(path = "/default", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult switchDefault(@RequestBody SwitchDefault body, HttpServletResponse response) {
        return call(response, member -> releases.switchDefault(member, body.submissionId(),
                body.expectedRevision(), body.requestId(), body.reason()));
    }

    @PostMapping(path = "/launch-default", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult launchDefault(@RequestBody LaunchDefault body, HttpServletResponse response) {
        return call(response, member -> releases.launchDefault(member, body.inviteId(), body.teamId(), body.requestId()));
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
