package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.PublisherInsightsService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/studio/publisher")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiPublisherInsightsController extends BaseController {
    private final PublisherInsightsService insights;

    public ApiPublisherInsightsController(PublisherInsightsService insights) { this.insights = insights; }

    @GetMapping("/topics")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult topics(@RequestParam(required = false) Long beforeTopicId, HttpServletResponse response) {
        return read(response, member -> insights.topics(member, beforeTopicId));
    }

    @GetMapping("/metrics")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult metrics(@RequestParam Long topicId, HttpServletResponse response) {
        return read(response, member -> insights.metrics(member, topicId));
    }

    private AjaxResult read(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(action.apply(getAppUserId()));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 401 : failure.getCode(), failure.getMessage());
        }
    }
}
