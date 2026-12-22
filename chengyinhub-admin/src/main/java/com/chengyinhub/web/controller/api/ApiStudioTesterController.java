package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioTesterInviteService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.ip.IpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

/** Tester invites for one version's test run. The author is always the session member. */
@RestController
@RequestMapping("/api/studio/testers")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioTesterController extends BaseController {
    private final StudioTesterInviteService invites;

    public ApiStudioTesterController(StudioTesterInviteService invites) {
        this.invites = invites;
    }

    public record Issue(UUID submissionId, UUID requestId, Integer expiresInDays) {}
    public record Withdraw(UUID submissionId, UUID requestId) {}
    public record Join(String code) {}

    @PostMapping(path = "/invite", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult invite(@RequestBody Issue body, HttpServletResponse response) {
        return call(response, member -> invites.create(member, body.submissionId(), body.requestId(), body.expiresInDays()));
    }

    @PostMapping(path = "/renew", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult renew(@RequestBody Issue body, HttpServletResponse response) {
        return call(response, member -> invites.renew(member, body.submissionId(), body.requestId(), body.expiresInDays()));
    }

    @PostMapping(path = "/withdraw", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult withdraw(@RequestBody Withdraw body, HttpServletResponse response) {
        return call(response, member -> invites.withdraw(member, body.submissionId(), body.requestId()));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> invites.status(member, submissionId));
    }

    @PostMapping(path = "/join", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult join(@RequestBody Join body, HttpServletRequest request, HttpServletResponse response) {
        String address = IpUtils.getIpAddr(request);
        return call(response, member -> invites.join(member, body == null ? null : body.code(), address));
    }

    /** Looks at a code before joining. Shares the join route's wrong-try counter and refusals. */
    @PostMapping(path = "/preview", consumes = "application/json")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult preview(@RequestBody Join body, HttpServletRequest request, HttpServletResponse response) {
        String address = IpUtils.getIpAddr(request);
        return call(response, member -> invites.preview(member, body == null ? null : body.code(), address));
    }

    @GetMapping("/joined")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult joined(HttpServletResponse response) {
        return call(response, invites::joined);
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
