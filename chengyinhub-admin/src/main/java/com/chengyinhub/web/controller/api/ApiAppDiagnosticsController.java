package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IAppDiagnosticsService;
import com.chengyinhub.business.service.support.AppDiagnosticsFeatureGate;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * be-platform L09:iOS MetricKit 诊断上报。合同见 docs/api/diagnostics.md。
 *
 * <p>需要 App 登录态(不新增匿名入口);按会员限流;请求体上限 {@value #MAX_BODY_BYTES} 字节,
 * 先看 Content-Length、再按上限有界读取,超限不解析。开关 feature.flag.appDiagnostics 关闭时返回 503,客户端保留本地缓冲。
 * 落库不关联会员,只存诊断本身。
 */
@RestController
@Tag(name = "App 诊断上报")
@RequestMapping("/api/app")
public class ApiAppDiagnosticsController extends BaseController {
    static final int MAX_BODY_BYTES = 512 * 1024;
    static final int CODE_INVALID = 400;
    static final int CODE_TOO_LARGE = 413;
    static final int CODE_DISABLED = 503;

    @Autowired
    private IAppDiagnosticsService appDiagnosticsService;

    @Autowired
    private AppDiagnosticsFeatureGate appDiagnosticsFeatureGate;

    @Operation(summary = "上报 MetricKit 诊断 payload")
    @PostMapping("/diagnostics")
    @RateLimiter(time = 3600, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult diagnostics(HttpServletRequest request) {
        Long memberId = null;
        try {
            memberId = getAppUserId();
        } catch (Exception ignored) {
        }
        if (memberId == null) {
            return error("诊断上报需要登录");
        }
        if (!appDiagnosticsFeatureGate.isEnabled()) {
            return AjaxResult.error(CODE_DISABLED, "诊断上报未开启");
        }
        long declared = request.getContentLengthLong();
        if (declared > MAX_BODY_BYTES) {
            return AjaxResult.error(CODE_TOO_LARGE, "诊断数据过大");
        }
        String body;
        try {
            body = readBounded(request.getInputStream(), MAX_BODY_BYTES);
        } catch (IOException unreadable) {
            return AjaxResult.error(CODE_INVALID, "诊断数据读取失败");
        }
        if (body == null) {
            return AjaxResult.error(CODE_TOO_LARGE, "诊断数据过大");
        }
        try {
            return success(appDiagnosticsService.ingest(body));
        } catch (IllegalArgumentException invalid) {
            return AjaxResult.error(CODE_INVALID, invalid.getMessage());
        }
    }

    /** 最多读 limit 字节;超过返回 null(不继续读完)。 */
    static String readBounded(InputStream in, int limit) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (total > limit) {
                return null;
            }
            out.write(buffer, 0, read);
        }
        return out.toString(StandardCharsets.UTF_8);
    }
}
