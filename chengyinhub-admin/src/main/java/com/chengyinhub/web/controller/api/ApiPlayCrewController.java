package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.PlayCrewService;
import com.chengyinhub.business.service.support.PlayOpenTeamService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.Map;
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
 * 公开队伍(open / open-teams / join-open / remove)见 docs/api/play-open-teams.md。
 */
@RestController
@RequestMapping("/api/play/crew")
public class ApiPlayCrewController extends BaseController {
    private final PlayCrewService crews;
    private final PlayOpenTeamService openTeams;

    public ApiPlayCrewController(PlayCrewService crews, PlayOpenTeamService openTeams) {
        this.crews = crews;
        this.openTeams = openTeams;
    }

    /** scope / open 可不带;不带时与原来完全一样。 */
    public record Create(UUID requestId, Object scope, Boolean open) {
        public Create(UUID requestId) { this(requestId, null, null); }
    }
    public record Join(String code) {}
    public record Leave(Long teamId) {}
    public record Open(Long teamId, Boolean open) {}
    public record JoinOpen(Object scope, String teamRef) {}
    public record Remove(Long teamId, String personRef) {}

    @PostMapping(path = "/create", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult create(@RequestBody(required = false) Create body, HttpServletResponse response) {
        if (body == null || (body.scope() == null && body.open() == null))
            return call(response, member -> crews.create(member, body == null ? null : body.requestId()));
        return call(response, member -> openTeams.create(member, body.requestId(), body.scope(), body.open()));
    }

    @PostMapping(path = "/open", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult open(@RequestBody(required = false) Open body, HttpServletResponse response) {
        return call(response, member -> crews.setOpen(member, body == null ? null : body.teamId(),
                body == null ? null : body.open()));
    }

    @GetMapping("/open-teams")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult openTeams(@RequestParam(required = false) String kind, @RequestParam(required = false) String id,
                                @RequestParam(required = false) String city, HttpServletResponse response) {
        Map<String, Object> scope = new LinkedHashMap<>();
        scope.put("kind", kind);
        scope.put("id", id);
        if (city != null) scope.put("city", city);
        return call(response, member -> openTeams.list(member, scope));
    }

    @PostMapping(path = "/join-open", consumes = "application/json")
    @RateLimiter(time = 600, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult joinOpen(@RequestBody(required = false) JoinOpen body, HttpServletResponse response) {
        return call(response, member -> openTeams.joinOpen(member, body == null ? null : body.scope(),
                body == null ? null : body.teamRef()));
    }

    @PostMapping(path = "/remove", consumes = "application/json")
    @RateLimiter(time = 600, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult remove(@RequestBody(required = false) Remove body, HttpServletResponse response) {
        return call(response, member -> openTeams.remove(member, body == null ? null : body.teamId(),
                body == null ? null : body.personRef()));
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
