package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioReviewAppealService;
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

/** The author's review result with per-scene notes, and the one appeal of a returned version. */
@RestController
@RequestMapping("/api/studio")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioAppealController extends BaseController {
    private final StudioReviewAppealService appeals;

    public ApiStudioAppealController(StudioReviewAppealService appeals) {
        this.appeals = appeals;
    }

    @GetMapping("/submissions/review")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult review(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> appeals.review(member, submissionId));
    }

    @PostMapping(path = "/appeals/submit", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult submit(@RequestBody StudioReviewAppealService.Submit body, HttpServletResponse response) {
        return call(response, member -> appeals.submit(member, body));
    }

    @PostMapping(path = "/appeals/withdraw", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult withdraw(@RequestBody StudioReviewAppealService.Withdraw body, HttpServletResponse response) {
        return call(response, member -> appeals.withdraw(member, body));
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
