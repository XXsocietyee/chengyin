package com.chengyinhub.web.controller.api;

import java.util.Map;
import java.util.function.Function;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.service.IPlayInviteService;
import com.chengyinhub.business.service.IPlayInviteService.PlayInviteException;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 一起玩·邀请、拉黑、举报。合同见 docs/api/play-invites.md(App 端按此开发,别改路由与字段)。
 * 薄 Controller:只解析参数、取登录会员、把业务拒绝映射成 {code,msg,errorCode}。
 * 开关 feature.flag.playTogether 关着时:发送与接受回 404 PLAY_TOGETHER_OFF,列表回空;拒绝、撤回、拉黑、举报照常。
 */
@RestController
@RequestMapping("/api/play")
public class ApiPlayInviteController extends BaseController
{
    private final IPlayInviteService invites;

    public ApiPlayInviteController(IPlayInviteService invites)
    {
        this.invites = invites;
    }

    @PostMapping(path = "/invites", consumes = "application/json")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult send(@RequestBody(required = false) Map<String, Object> body, HttpServletResponse response)
    {
        return call(response, member -> {
            if (body == null)
            {
                throw PlayInviteException.badRequest();
            }
            return invites.send(member, text(body.get("requestId")), scope(body), text(body.get("personRef")));
        });
    }

    @GetMapping("/invites")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult open(HttpServletResponse response)
    {
        return call(response, invites::open);
    }

    @PostMapping("/invites/{inviteId}/accept")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult accept(@PathVariable("inviteId") String inviteId, HttpServletResponse response)
    {
        return call(response, member -> invites.accept(member, inviteId));
    }

    @PostMapping("/invites/{inviteId}/decline")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult decline(@PathVariable("inviteId") String inviteId, HttpServletResponse response)
    {
        return call(response, member -> invites.decline(member, inviteId));
    }

    @PostMapping("/invites/{inviteId}/cancel")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult cancel(@PathVariable("inviteId") String inviteId, HttpServletResponse response)
    {
        return call(response, member -> invites.cancel(member, inviteId));
    }

    @PostMapping(path = "/people/{personRef}/block", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult block(@PathVariable("personRef") String personRef,
            @RequestBody(required = false) Map<String, Object> body, HttpServletResponse response)
    {
        return call(response, member -> invites.block(member, scope(body), personRef));
    }

    @PostMapping(path = "/people/{personRef}/report", consumes = "application/json")
    @RateLimiter(time = 60, count = 5, limitType = LimitType.MEMBER)
    public AjaxResult report(@PathVariable("personRef") String personRef,
            @RequestBody(required = false) Map<String, Object> body, HttpServletResponse response)
    {
        return call(response, member -> {
            if (body == null)
            {
                throw PlayInviteException.badRequest();
            }
            Object note = body.get("note");
            if (note != null && !(note instanceof String))
            {
                throw PlayInviteException.badRequest();
            }
            return invites.report(member, scope(body), personRef, text(body.get("reason")), (String) note);
        });
    }

    /** scope 解析不了 → 400,不进服务。 */
    private static PlayPresenceScope scope(Map<String, Object> body)
    {
        PlayPresenceScope scope = body == null ? null : PlayPresenceScope.parse(body.get("scope"));
        if (scope == null)
        {
            throw PlayInviteException.badRequest();
        }
        return scope;
    }

    private static String text(Object value)
    {
        if (value != null && !(value instanceof String))
        {
            throw PlayInviteException.badRequest();
        }
        return (String) value;
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> operation)
    {
        response.setHeader("Cache-Control", "private, no-store");
        try
        {
            Long member = currentMemberId();
            if (member == null || member <= 0)
            {
                return AjaxResult.error(401, "请先登录");
            }
            return success(operation.apply(member));
        }
        catch (PlayInviteException rejected)
        {
            return AjaxResult.error(rejected.getCode(), rejected.getMessage()).put("errorCode", rejected.getErrorCode());
        }
        catch (ServiceException failure)
        {
            // 既有服务(登录态、举报受理)的拒绝:照原样给 code 与文案,不带 errorCode
            return AjaxResult.error(failure.getCode() == null ? 500 : failure.getCode(), failure.getMessage());
        }
    }

    private Long currentMemberId()
    {
        try
        {
            return getAppUserId();
        }
        catch (Exception e)
        {
            return 0L;
        }
    }
}
