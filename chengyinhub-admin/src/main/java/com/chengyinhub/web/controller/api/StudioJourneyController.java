package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioJourneyService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioJourneyController extends BaseController {
    private final StudioJourneyService service;

    public StudioJourneyController(StudioJourneyService service) { this.service = service; }

    @PostMapping(path = "/api/studio/releases/observation", consumes = "application/json")
    @RateLimiter(time = 60, count = 15, limitType = LimitType.MEMBER)
    public AjaxResult report(@RequestBody StudioJourneyService.Report input, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(service.report(getAppUserId(), input));
        } catch (ServiceException error) {
            return new AjaxResult(error.getCode() == null ? 500 : error.getCode(), error.getMessage());
        }
    }
}
