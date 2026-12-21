package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.StudioSiteBindingService;
import com.chengyinhub.business.service.support.StudioSiteBindingService.Review;
import com.chengyinhub.business.service.support.StudioSiteSurvey;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.BusinessType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/business/studio/site-binding")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioSiteBindingReviewController extends BaseController {
    private static final String READ = "principal instanceof T(com.chengyinhub.common.core.domain.model.LoginUser)"
            + " and @ss.hasPermi('business:audit:list')";
    private final StudioSiteBindingService sites;

    public ApiStudioSiteBindingReviewController(StudioSiteBindingService sites) { this.sites = sites; }

    @GetMapping("/queue")
    @PreAuthorize(READ)
    public AjaxResult queue(@RequestParam(required = false) Long beforeId,
                            @RequestParam(defaultValue = "false") boolean recheck, HttpServletResponse response) {
        return call(response, reviewer -> sites.queue(reviewer, beforeId, recheck));
    }

    @GetMapping("/detail")
    @PreAuthorize(READ)
    public AjaxResult detail(@RequestParam UUID bindingId, HttpServletResponse response) {
        return call(response, reviewer -> sites.detail(reviewer, bindingId));
    }

    @PostMapping(path = "/photo", consumes = "application/json")
    @PreAuthorize(READ + " and @ss.hasPermi('business:mediaReview:query')")
    public AjaxResult photo(@RequestBody StudioSiteSurvey.Open request, HttpServletResponse response) {
        return call(response, reviewer -> sites.photo(reviewer, request));
    }

    @PostMapping(path = "/review", consumes = "application/json")
    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')"
            + " and (#p0.previewId() == null or @ss.hasPermi('business:mediaReview:query'))")
    @Log(title = "工作室现场核验", businessType = BusinessType.UPDATE, isSaveRequestData = false, isSaveResponseData = false)
    public AjaxResult review(@RequestBody Review command, HttpServletResponse response) {
        return call(response, reviewer -> sites.review(reviewer, command));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(action.apply(getUserId()));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 500 : failure.getCode(), failure.getMessage());
        }
    }
}
