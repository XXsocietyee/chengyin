package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioCrewService;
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
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/crew")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioCrewController extends BaseController {
    private final StudioCrewService crews;

    public ApiStudioCrewController(StudioCrewService crews) { this.crews = crews; }

    public record Create(UUID requestId) {}
    public record Join(String code) {}
    public record Leave(Long teamId) {}

    @PostMapping(path = "/create", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult create(@RequestBody Create body, HttpServletResponse response) {
        return call(response, member -> crews.create(member, body.requestId()));
    }

    @PostMapping(path = "/join", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult join(@RequestBody Join body, HttpServletResponse response) {
        return call(response, member -> crews.join(member, body.code()));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam Long teamId, HttpServletResponse response) {
        return call(response, member -> crews.status(member, teamId));
    }

    @PostMapping(path = "/leave", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult leave(@RequestBody Leave body, HttpServletResponse response) {
        return call(response, member -> crews.leave(member, body.teamId()));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> operation) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(operation.apply(member));
        } catch (ServiceException failure) {
            return new AjaxResult(failure.getCode() == null ? 500 : failure.getCode(), failure.getMessage());
        }
    }
}
