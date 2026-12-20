package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioPlayEnvironmentService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiPlayEnvironmentController extends BaseController {
    private final StudioPlayEnvironmentService environment;

    public ApiPlayEnvironmentController(StudioPlayEnvironmentService environment) {
        this.environment = environment;
    }

    @GetMapping("/api/play/environment")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult snapshot(@RequestParam("topicId") Long topicId, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(environment.snapshot(getAppUserId(), topicId));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 401 : failure.getCode(), failure.getMessage());
        }
    }
}
