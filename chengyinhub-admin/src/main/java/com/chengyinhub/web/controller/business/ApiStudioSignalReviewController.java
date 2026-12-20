package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.StudioSignalReportService;
import com.chengyinhub.business.service.support.StudioSignalReportService.Decision;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.BusinessType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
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

/** 后台审核工作台。/api/ 使用前台会员令牌，不能承载此权限。 */
@RestController
@RequestMapping("/business/studio/signal-review")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioSignalReviewController extends BaseController {
    private static final String READ = "principal instanceof T(com.chengyinhub.common.core.domain.model.LoginUser)"
            + " and @ss.hasPermi('business:audit:list')";
    private final StudioSignalReportService reviews;

    public ApiStudioSignalReviewController(StudioSignalReportService reviews) {
        this.reviews = reviews;
    }

    @PreAuthorize(READ)
    @GetMapping("/queue")
    public AjaxResult queue(@RequestParam(value = "beforeId", required = false) Long beforeId,
                            HttpServletResponse response) {
        return execute(response, reviewer -> reviews.queue(reviewer, beforeId));
    }

    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')")
    @Log(title = "工作室互动举报处理", businessType = BusinessType.UPDATE, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping(path = "/decide", consumes = "application/json")
    public AjaxResult decide(@RequestBody Decision decision, HttpServletResponse response) {
        return execute(response, reviewer -> reviews.decide(reviewer, decision));
    }

    private AjaxResult execute(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(action.apply(getUserId()));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 500 : failure.getCode(), failure.getMessage());
        }
    }
}
