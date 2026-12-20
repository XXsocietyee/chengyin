package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.StudioTrialService;
import java.util.UUID;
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
@RequestMapping("/business/studio/trial")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioTrialReviewController extends BaseController {
    private static final String READ = "principal instanceof T(com.chengyinhub.common.core.domain.model.LoginUser)"
            + " and @ss.hasPermi('business:audit:list')";
    private final StudioTrialService trials;

    public ApiStudioTrialReviewController(StudioTrialService trials) {
        this.trials = trials;
    }

    @PreAuthorize(READ)
    @GetMapping("/status")
    public AjaxResult status(@RequestParam("submissionId") UUID submissionId, HttpServletResponse response) {
        return execute(response, reviewer -> trials.status(reviewer, submissionId));
    }

    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')")
    @Log(title = "工作室试玩预登记", businessType = BusinessType.INSERT, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping(path = "/register", consumes = "application/json")
    public AjaxResult register(@RequestBody byte[] input, HttpServletResponse response) {
        return execute(response, reviewer -> trials.register(reviewer, input));
    }

    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')")
    @Log(title = "工作室试玩独立评分", businessType = BusinessType.INSERT, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping(path = "/review", consumes = "application/json")
    public AjaxResult review(@RequestBody byte[] input, HttpServletResponse response) {
        return execute(response, reviewer -> trials.review(reviewer, input));
    }

    @PreAuthorize(READ + " and @ss.hasPermi('business:audit:review')")
    @Log(title = "工作室试玩签收", businessType = BusinessType.INSERT, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping(path = "/seal", consumes = "application/json")
    public AjaxResult seal(@RequestBody byte[] input, HttpServletResponse response) {
        return execute(response, reviewer -> trials.seal(reviewer, input));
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
