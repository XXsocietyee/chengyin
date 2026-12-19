package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.service.push.DevicePushTokenService;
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

/** iOS APNs 设备令牌登记。契约:docs/api/device-push-token.md */
@RestController
@Tag(name = "设备推送令牌")
@RequestMapping("/api/device")
public class ApiDevicePushController extends BaseController
{
    @Autowired
    private DevicePushTokenService pushTokenService;

    @Operation(summary = "登记当前设备的 APNs 推送令牌")
    @PostMapping(value = "/push-token", consumes = "application/json")
    public AjaxResult register(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId;
        try
        {
            memberId = getAppUserId();
        }
        catch (Exception e)
        {
            return reject(new DevicePushTokenService.Rejected(401, "UNAUTHORIZED", "请先登录"));
        }
        try
        {
            AppDevicePushToken saved = pushTokenService.register(memberId, body);
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("registered", true);
            data.put("platform", saved.getPlatform());
            data.put("environment", saved.getEnvironment());
            data.put("bundleId", saved.getBundleId());
            return success(data);
        }
        catch (DevicePushTokenService.Rejected e)
        {
            return reject(e);
        }
        catch (RuntimeException e)
        {
            logger.error("设备推送令牌登记异常", e);
            return AjaxResult.error("登记失败，请稍后重试");
        }
    }

    private static AjaxResult reject(DevicePushTokenService.Rejected e)
    {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reasonCode", e.getReasonCode());
        return new AjaxResult(e.getCode(), e.getMessage(), data);
    }
}
