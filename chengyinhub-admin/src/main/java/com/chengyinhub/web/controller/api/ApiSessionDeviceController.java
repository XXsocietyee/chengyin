package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.framework.web.service.session.AppSessionDeviceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.alibaba.fastjson2.JSON;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** 登录设备：查看本人登录过的设备、下线某台或其它全部。只作用于当前登录会员自己的会话。 */
@RestController
@Tag(name = "登录设备")
@RequestMapping("/api/session/devices")
public class ApiSessionDeviceController extends BaseController {

    private static final int MAX_JSON_BODY = 1024;

    @Resource
    private AppSessionDeviceService appSessionDeviceService;

    @Operation(summary = "我的登录设备")
    @PostMapping("/list")
    public AjaxResult list() {
        LoginAppUser current = currentSession();
        return current == null ? error("请先登录") : appSessionDeviceService.list(current);
    }

    @Operation(summary = "下线一台设备")
    @PostMapping("/revoke")
    public AjaxResult revoke(@RequestParam(value = "deviceId", required = false) String deviceId,
            HttpServletRequest request) {
        LoginAppUser current = currentSession();
        if (current == null) {
            return error("请先登录");
        }
        String id = deviceId != null ? deviceId : deviceIdFromJson(request);
        return appSessionDeviceService.revoke(current, id);
    }

    @Operation(summary = "下线其它全部设备")
    @PostMapping("/revoke-others")
    public AjaxResult revokeOthers() {
        LoginAppUser current = currentSession();
        return current == null ? error("请先登录") : appSessionDeviceService.revokeOthers(current);
    }

    /** JSON 请求体 {"deviceId": "..."}；体积上限 1 KB，读不出就当没传。 */
    private static String deviceIdFromJson(HttpServletRequest request) {
        String contentType = request.getContentType();
        if (contentType == null || !contentType.toLowerCase(Locale.ROOT).startsWith(MediaType.APPLICATION_JSON_VALUE)) {
            return null;
        }
        try {
            byte[] body = request.getInputStream().readNBytes(MAX_JSON_BODY + 1);
            if (body.length > MAX_JSON_BODY) {
                return null;
            }
            Object value = JSON.parseObject(new String(body, StandardCharsets.UTF_8)).get("deviceId");
            return value instanceof String ? (String) value : null;
        } catch (IOException | RuntimeException unreadable) {
            return null;
        }
    }

    /** 会员与当前 token 只取自已鉴权的会话，绝不取自请求参数。 */
    private LoginAppUser currentSession() {
        try {
            LoginAppUser current = getLoginAppUser();
            return current == null || current.getUserId() == null || current.getToken() == null ? null : current;
        } catch (RuntimeException notAppSession) {
            return null;
        }
    }
}
