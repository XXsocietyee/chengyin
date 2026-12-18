package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.push.LiveActivityTokenService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** iOS Live Activity 推送令牌登记。契约:docs/api/live-activity-token.md */
@RestController
@Tag(name = "Live Activity 推送令牌")
@RequestMapping("/api/live-activity")
public class ApiLiveActivityController extends BaseController
{
    @Autowired
    private LiveActivityTokenService tokenService;

    @Operation(summary = "登记 / 结束 Live Activity 推送令牌")
    @PostMapping(value = "/token", consumes = "application/json")
    public AjaxResult token(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId;
        try
        {
            memberId = getAppUserId();
        }
        catch (Exception e)
        {
            return reject(new LiveActivityTokenService.Rejected(401, "UNAUTHORIZED", "请先登录"));
        }
        try
        {
            LiveActivityTokenService.Outcome outcome = tokenService.register(memberId, body);
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("scope", outcome.getScope());
            if (LiveActivityTokenService.ENDED.equals(outcome.getScope()))
            {
                data.put("ended", outcome.getEnded());
            }
            else
            {
                data.put("registered", true);
            }
            return success(data);
        }
        catch (LiveActivityTokenService.Rejected e)
        {
            return reject(e);
        }
        catch (RuntimeException e)
        {
            logger.error("Live Activity 令牌登记异常", e);
            return AjaxResult.error("登记失败,请稍后重试");
        }
    }

    private static AjaxResult reject(LiveActivityTokenService.Rejected e)
    {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reasonCode", e.getReasonCode());
        return new AjaxResult(e.getCode(), e.getMessage(), data);
    }
}
