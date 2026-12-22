package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.StudioReviewAppealService;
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

/** 后台申诉工作台。权限同送审审核；退回该版本的审核员不能裁定其申诉（服务端 MakerCheckerGuard）。 */
@RestController
@RequestMapping("/business/studio/appeal-review")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioAppealReviewController extends BaseController {
    private static final String READ = "principal instanceof T(com.chengyinhub.common.core.domain.model.LoginUser)"
            + " and @ss.hasPermi('business:audit:list')";
    private final StudioReviewAppealService appeals;

    public ApiStudioAppealReviewController(StudioReviewAppealService appeals) {
        this.appeals = appeals;
    }

    @PreAuthorize(READ)
    @GetMapping("/queue")
    public AjaxResult queue(@RequestParam(value = "beforeId", required = false) Long beforeId,
                            HttpServletResponse response) {
        return execute(response, reviewer -> appeals.queue(reviewer, beforeId));
    }

    @PreAuthorize(READ)
    @GetMapping("/detail")
    public AjaxResult detail(@RequestParam("appealId") String appealId, HttpServletResponse response) {
        return execute(response, reviewer -> appeals.detail(reviewer, appealId));
    }

    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')")
    @Log(title = "工作室申诉结论", businessType = BusinessType.UPDATE, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping("/decide")
    public AjaxResult decide(@RequestBody StudioReviewAppealService.Decision decision, HttpServletResponse response) {
        return execute(response, reviewer -> appeals.decide(reviewer, decision));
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
