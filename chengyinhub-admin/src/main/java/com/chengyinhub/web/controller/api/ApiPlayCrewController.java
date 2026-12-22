package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 一起玩的队伍(免费私密队,最多 4 人,12 小时)。说明见 docs/api/play-crew.md。
 * 开关 feature.flag.playTogether 默认关:关着时 create/join 回 404 CREW_OFF,status/leave 照常可用。
 */
@RestController
@RequestMapping("/api/play/crew")
public class ApiPlayCrewController extends BaseController {
    private final PlayCrewService crews;

    public ApiPlayCrewController(PlayCrewService crews) { this.crews = crews; }

    public record Create(UUID requestId) {}
    public record Join(String code) {}
    public record Leave(Long teamId) {}

    @PostMapping(path = "/create", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult create(@RequestBody(required = false) Create body, HttpServletResponse response) {
        return call(response, member -> crews.create(member, body == null ? null : body.requestId()));
    }

    @PostMapping(path = "/join", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult join(@RequestBody(required = false) Join body, HttpServletResponse response) {
        return call(response, member -> crews.join(member, body == null ? null : body.code()));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam(defaultValue = "0") Long teamId, HttpServletResponse response) {
        return call(response, member -> crews.status(member, teamId));
    }

    @PostMapping(path = "/leave", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult leave(@RequestBody(required = false) Leave body, HttpServletResponse response) {
        return call(response, member -> crews.leave(member, body == null ? null : body.teamId()));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> operation) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(operation.apply(member));
        } catch (ServiceException failure) {
            AjaxResult answer = new AjaxResult(failure.getCode() == null ? 500 : failure.getCode(), failure.getMessage());
            String errorCode = failure.getDetailMessage();
            if (errorCode != null && (errorCode.startsWith("CREW_") || PlayCrewService.ALREADY_IN.equals(errorCode))) {
                answer.put("errorCode", errorCode);
            }
            return answer;
        }
    }
}
