package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioPublicReviewService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import java.util.function.Function;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/public-review")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioPublicReviewController extends BaseController {
    private final StudioPublicReviewService reviews;
    public ApiStudioPublicReviewController(StudioPublicReviewService reviews) { this.reviews = reviews; }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam("submissionId") UUID submissionId, HttpServletResponse response) {
        return invoke(response, member -> reviews.status(member, submissionId));
    }

    @PostMapping(path = "/apply", consumes = "application/json")
    @RateLimiter(time = 60, count = 5, limitType = LimitType.MEMBER)
    public AjaxResult apply(@RequestBody StudioPublicReviewService.Apply input, HttpServletResponse response) {
        return invoke(response, member -> reviews.apply(member, input));
    }

    @PostMapping(path = "/withdraw", consumes = "application/json")
    @RateLimiter(time = 60, count = 5, limitType = LimitType.MEMBER)
    public AjaxResult withdraw(@RequestBody StudioPublicReviewService.Withdraw input, HttpServletResponse response) {
        return invoke(response, member -> reviews.withdraw(member, input));
    }

    private AjaxResult invoke(HttpServletResponse response, Function<Long, ?> call) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(call.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
