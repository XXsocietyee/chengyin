package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAnalyticsPreferenceService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 会员「使用数据」开关：只读写当前登录会员自己的一行。合同见 docs/api/analytics-opt-out.md。
 * 关掉之后 /api/analytics/events/batch 在写库前丢弃本人的全部行为事件。
 */
@RestController
@Tag(name = "隐私-使用数据开关")
@RequestMapping("/api/privacy/analytics")
public class ApiPrivacyAnalyticsController extends BaseController {
    static final String LOGIN_REQUIRED = "ANALYTICS_LOGIN_REQUIRED";
    static final String ENABLED_REQUIRED = "ANALYTICS_ENABLED_REQUIRED";
    static final String UNAVAILABLE = "ANALYTICS_PREFERENCE_UNAVAILABLE";

    private final IAnalyticsPreferenceService preferenceService;

    public ApiPrivacyAnalyticsController(IAnalyticsPreferenceService preferenceService) {
        this.preferenceService = preferenceService;
    }

    @Operation(summary = "读取本人使用数据开关")
    @PostMapping("/state")
    public AjaxResult state() {
        Long memberId = currentMemberId();
        if (memberId == null) return coded("请先登录", LOGIN_REQUIRED);
        try {
            return success(view(preferenceService.state(memberId)));
        } catch (IllegalStateException e) {
            return coded("使用数据开关暂时读取失败，请稍后重试", UNAVAILABLE);
        }
    }

    @Operation(summary = "设置本人使用数据开关")
    @PostMapping("/set")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult set(@RequestBody(required = false) Map<String, Object> body) {
        Long memberId = currentMemberId();
        if (memberId == null) return coded("请先登录", LOGIN_REQUIRED);
        Object enabled = body == null ? null : body.get("enabled");
        if (!(enabled instanceof Boolean value)) return coded("enabled 必须是 true 或 false", ENABLED_REQUIRED);
        try {
            return success(view(preferenceService.set(memberId, value)));
        } catch (IllegalStateException e) {
            return coded("使用数据开关保存失败，请稍后重试", UNAVAILABLE);
        }
    }

    private static Map<String, Object> view(IAnalyticsPreferenceService.State state) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("enabled", state.enabled());
        data.put("changedAt", state.changedAt());
        data.put("source", state.source());
        return data;
    }

    private AjaxResult coded(String message, String errorCode) {
        AjaxResult result = error(message);
        result.put("errorCode", errorCode);
        return result;
    }

    private Long currentMemberId() {
        try {
            Long memberId = getAppUserId();
            return memberId != null && memberId > 0 ? memberId : null;
        } catch (Exception e) {
            return null;
        }
    }
}
