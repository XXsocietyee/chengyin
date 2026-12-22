package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ITeamSignalService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;
import java.util.function.Function;

/**
 * r17 L34 普通队伍的定向互动(求助 / 请提示 / 准备好 / 感谢星)与本队短句。
 * 只认登录本人;在不在这支队、目标席位是不是现任队友,都在服务里按场次判定。
 */
@RestController
@Tag(name = "队友互动")
@RequestMapping("/api/team/signal")
public class ApiTeamSignalController extends BaseController {

    @Autowired
    private ITeamSignalService teamSignalService;

    public record Send(Long activityId, Integer toSlot, String kind, UUID requestId) {}
    public record Mute(Long activityId, Integer slot, Boolean muted, Integer expectedRevision, UUID requestId) {}
    public record Report(Long activityId, String signalId, String reason, UUID requestId) {}
    public record Phrase(Long activityId, String phraseId, UUID requestId) {}

    @Operation(summary = "本人视角的队友互动(轮询)")
    @GetMapping("/state")
    public AjaxResult state(Long activityId) {
        return run(me -> teamSignalService.state(me, activityId));
    }

    @Operation(summary = "发给一位队友")
    @PostMapping("/send")
    @RateLimiter(time = 60, count = 18, limitType = LimitType.MEMBER)
    public AjaxResult send(@RequestBody Send in) {
        return run(me -> teamSignalService.send(me, in.activityId(), in.toSlot(), in.kind(), in.requestId()));
    }

    @Operation(summary = "对一位队友免打扰 / 恢复")
    @PostMapping("/mute")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult mute(@RequestBody Mute in) {
        return run(me -> teamSignalService.mute(me, in.activityId(), in.slot(), in.muted(), in.expectedRevision(), in.requestId()));
    }

    @Operation(summary = "举报收到的一条互动")
    @PostMapping("/report")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult report(@RequestBody Report in) {
        return run(me -> teamSignalService.report(me, in.activityId(), in.signalId(), in.reason(), in.requestId()));
    }

    @Operation(summary = "发一句平台短句到本队群聊")
    @PostMapping("/phrase")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult phrase(@RequestBody Phrase in) {
        return run(me -> teamSignalService.phrase(me, in.activityId(), in.phraseId(), in.requestId()));
    }

    private AjaxResult run(Function<Long, Object> call) {
        Long me;
        try {
            me = getAppUserId();
        } catch (Exception e) {
            me = null;
        }
        if (me == null || me <= 0L) return new AjaxResult(401, "请先登录");
        try {
            return success(call.apply(me));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
