package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.service.push.DevicePushTokenService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.chengyinhub.business.service.push.PushOutboxService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** iOS APNs 设备令牌登记/撤销与会员推送开关。契约:docs/api/device-push-token.md、docs/api/push-notifications.md */
@RestController
@Tag(name = "设备推送令牌")
@RequestMapping("/api/device")
public class ApiDevicePushController extends BaseController
{
    @Autowired
    private DevicePushTokenService pushTokenService;

    @Autowired
    private PushOutboxService pushOutboxService;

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

    @Operation(summary = "退出登录时撤销当前设备的 APNs 推送令牌(只撤销本人名下的)")
    @PostMapping(value = "/push-token/revoke", consumes = "application/json")
    public AjaxResult revoke(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId = signedIn();
        if (memberId == null) return reject(new DevicePushTokenService.Rejected(401, "UNAUTHORIZED", "请先登录"));
        try
        {
            pushTokenService.revoke(memberId, body);
            // 不区分「撤销了」与「本来就没有」:不让调用方探测别人的令牌。
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("revoked", true);
            return success(data);
        }
        catch (DevicePushTokenService.Rejected e)
        {
            return reject(e);
        }
        catch (RuntimeException e)
        {
            logger.error("设备推送令牌撤销异常 type={}", e.getClass().getSimpleName());
            return AjaxResult.error("撤销失败，请稍后重试");
        }
    }

    @Operation(summary = "读取本人的推送类型开关(活动提醒/订单/聊天,默认全开)")
    @GetMapping("/push-preferences")
    public AjaxResult preferences()
    {
        Long memberId = signedIn();
        if (memberId == null) return reject(new DevicePushTokenService.Rejected(401, "UNAUTHORIZED", "请先登录"));
        try
        {
            return success(pushOutboxService.preferences(memberId));
        }
        catch (RuntimeException e)
        {
            logger.error("推送开关读取异常 type={}", e.getClass().getSimpleName());
            return AjaxResult.error("读取失败，请稍后重试");
        }
    }

    @Operation(summary = "修改本人的推送类型开关(部分更新)")
    @PostMapping(value = "/push-preferences", consumes = "application/json")
    public AjaxResult updatePreferences(@RequestBody(required = false) Map<String, Object> body)
    {
        Long memberId = signedIn();
        if (memberId == null) return reject(new DevicePushTokenService.Rejected(401, "UNAUTHORIZED", "请先登录"));
        try
        {
            return success(pushOutboxService.updatePreferences(memberId, body));
        }
        catch (DevicePushTokenService.Rejected e)
        {
            return reject(e);
        }
        catch (RuntimeException e)
        {
            logger.error("推送开关保存异常 type={}", e.getClass().getSimpleName());
            return AjaxResult.error("保存失败，请稍后重试");
        }
    }

    private Long signedIn()
    {
        try
        {
            Long id = getAppUserId();
            return id == null || id <= 0 ? null : id;
        }
        catch (Exception e)
        {
            return null;
        }
    }

    private static AjaxResult reject(DevicePushTokenService.Rejected e)
    {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reasonCode", e.getReasonCode());
        return new AjaxResult(e.getCode(), e.getMessage(), data);
    }
}
