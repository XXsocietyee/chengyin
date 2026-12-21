package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioSiteBindingService;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Bind;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/studio/sites")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioSiteBindingController extends BaseController {
    private final StudioSiteBindingService sites;

    public ApiStudioSiteBindingController(StudioSiteBindingService sites) { this.sites = sites; }

    @GetMapping("/photos")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult photos(@RequestParam(required = false) Long beforeId, HttpServletResponse response) {
        return call(response, member -> sites.photos(member, beforeId));
    }

    @GetMapping("/landmarks")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult landmarks(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> sites.landmarks(member, submissionId));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam UUID submissionId, @RequestParam UUID projectId,
                             @RequestParam int version, @RequestParam UUID sceneId, HttpServletResponse response) {
        return call(response, member -> sites.status(member, submissionId, projectId, version, sceneId));
    }

    @PostMapping(path = "/search", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult search(@RequestBody StudioSiteBindingService.Search body, HttpServletResponse response) {
        return call(response, member -> sites.search(member, body));
    }

    @PostMapping(path = "/bind", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult bind(@RequestBody Bind body, HttpServletResponse response) {
        return call(response, member -> sites.bind(member, body));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(action.apply(getAppUserId()));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 401 : failure.getCode(), failure.getMessage());
        }
    }
}
