package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioRetestService;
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
@RequestMapping("/api/studio/retest")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioRetestController extends BaseController {
    private final StudioRetestService plans;

    public ApiStudioRetestController(StudioRetestService plans) { this.plans = plans; }

    @GetMapping("/plan")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult plan(@RequestParam(required = false) Long topicId, @RequestParam(required = false) Long nodeId,
                           @RequestParam(required = false) UUID submissionId, @RequestParam(required = false) String digest,
                           @RequestParam(required = false) Integer scene, HttpServletResponse response) {
        return call(response, member -> {
            if (submissionId == null && digest == null && scene == null) return plans.plan(member, topicId, nodeId);
            if (topicId != null || nodeId != null) throw new ServiceException("请只选择一种复测对象", 400);
            return plans.releasePlan(member, submissionId, digest, scene);
        });
    }

    @PostMapping(path = "/save", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult save(@RequestBody StudioRetestService.Save input, HttpServletResponse response) {
        return call(response, member -> input.release() ? plans.saveRelease(member, input) : plans.save(member, input));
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
