package com.chengyinhub.business.service.support.externalgame;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 每个外部游戏随投稿落库的安全沙箱声明(审核看的、客户端照做的同一份)。
 *
 * <p>链接游戏是跨源页面，允许脚本与同源存储(仅限它自己的源);一律不给顶层跳转、弹窗、表单外发、
 * 下载与支付。只有 AR_SCENE 额外声明 xr-spatial-tracking / camera / 陀螺仪(仍由系统弹权限框);
 * 离线包游戏另有包内 manifest.permissions(storage / haptics / audio)。
 */
public final class ExternalGameSandbox {
    private ExternalGameSandbox() { }

    public static final List<String> FORBIDDEN = List.of("allow-top-navigation", "allow-top-navigation-by-user-activation",
            "allow-popups", "allow-popups-to-escape-sandbox", "allow-forms", "allow-downloads", "allow-modals",
            "payment", "in-app-purchase");

    public static Map<String, Object> forKind(ExternalGameKind kind, ExternalGameKind.Source source) {
        Map<String, Object> sandbox = new LinkedHashMap<>();
        sandbox.put("version", 1);
        sandbox.put("runtime", kind.runtime().name());
        if (source == ExternalGameKind.Source.AR_MODEL) {
            sandbox.put("iframe", List.of());
            sandbox.put("permissionsPolicy", List.of());
            sandbox.put("native", "AR_QUICK_LOOK_OR_XR_FRAME");
        } else {
            sandbox.put("iframe", source == ExternalGameKind.Source.LINK
                    ? List.of("allow-scripts", "allow-same-origin", "allow-pointer-lock")
                    : List.of("allow-scripts", "allow-pointer-lock"));
            sandbox.put("permissionsPolicy", kind == ExternalGameKind.AR_SCENE
                    ? List.of("fullscreen", "xr-spatial-tracking", "camera", "gyroscope", "accelerometer")
                    : kind == ExternalGameKind.WEBGL_LINK ? List.of("fullscreen", "gamepad") : List.of("fullscreen"));
        }
        sandbox.put("forbidden", FORBIDDEN);
        sandbox.put("navigation", source == ExternalGameKind.Source.LINK ? "SAME_HOST_ONLY" : "NONE");
        sandbox.put("referrerPolicy", "no-referrer");
        return sandbox;
    }
}
