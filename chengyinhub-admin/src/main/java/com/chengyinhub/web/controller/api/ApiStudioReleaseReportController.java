package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioReleaseReportService;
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
@RequestMapping("/api/studio/directory")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioReleaseReportController extends BaseController {
    private final StudioReleaseReportService reports;
    public ApiStudioReleaseReportController(StudioReleaseReportService reports) { this.reports = reports; }

    @PostMapping(path = "/report", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult report(@RequestBody StudioReleaseReportService.Report input, HttpServletResponse response) {
        return invoke(response, member -> reports.report(member, input));
    }

    @GetMapping("/report")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam UUID workId, @RequestParam Integer revision,
                             HttpServletResponse response) {
        return invoke(response, member -> reports.status(member, workId, revision));
    }

    @GetMapping("/reports")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult history(@RequestParam(value = "before", required = false) UUID before,
                              HttpServletResponse response) {
        return invoke(response, member -> reports.history(member, before));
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
