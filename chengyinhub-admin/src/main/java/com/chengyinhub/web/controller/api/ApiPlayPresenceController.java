package com.chengyinhub.web.controller.api;

import java.util.Map;
import com.chengyinhub.business.domain.PlayPresenceScope;
import com.chengyinhub.business.service.IPlayPresenceService;
import com.chengyinhub.business.service.IPlayPresenceService.PlayPresenceException;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 一起玩·在场名单。合同见 docs/api/play-presence.md(App 端按此开发,别改路由与字段)。
 * 薄 Controller:只解析参数、取登录会员、把业务拒绝映射成 {code,msg,errorCode}。
 */
@RestController
@RequestMapping("/api/play/presence")
public class ApiPlayPresenceController extends BaseController
{
    @Autowired
    private IPlayPresenceService playPresenceService;

    @Operation(summary = "一起玩:我在这 + 现在也在玩的人")
    @PostMapping
    public AjaxResult presence(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId = currentMemberId();
        if (memberId <= 0)
        {
            return AjaxResult.error(401, "请先登录");
        }
        if (body == null)
        {
            return reject(PlayPresenceException.badScope());
        }
        Object rawVisible = body.get("visible");
        if (rawVisible != null && !(rawVisible instanceof Boolean))
        {
            return reject(PlayPresenceException.badScope());
        }
        try
        {
            return success(playPresenceService.heartbeat(memberId, PlayPresenceScope.parse(body.get("scope")),
                    (Boolean) rawVisible));
        }
        catch (PlayPresenceException rejected)
        {
            return reject(rejected);
        }
    }

    @Operation(summary = "一起玩:离开名单(游戏关闭时)")
    @PostMapping("/leave")
    public AjaxResult leave(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId = currentMemberId();
        if (memberId <= 0)
        {
            return AjaxResult.error(401, "请先登录");
        }
        try
        {
            playPresenceService.leave(memberId, body == null ? null : PlayPresenceScope.parse(body.get("scope")));
            return success(Map.of("left", true));
        }
        catch (PlayPresenceException rejected)
        {
            return reject(rejected);
        }
    }

    static AjaxResult reject(PlayPresenceException rejected)
    {
        AjaxResult result = AjaxResult.error(rejected.getCode(), rejected.getMessage())
                .put("errorCode", rejected.getErrorCode());
        if (rejected.isChoiceSaved())
        {
            result.put("choiceSaved", true);
        }
        return result;
    }

    private Long currentMemberId()
    {
        try
        {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        }
        catch (Exception e)
        {
            return 0L;
        }
    }
}
