package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioPreviewService;
import com.chengyinhub.business.service.support.StudioAuthorSchema;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Test-only draft lint. No upload, publication, session, score or completion side effect. */
@RestController
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioPreviewController extends BaseController {
    private final StudioPreviewService previews;

    public ApiStudioPreviewController(StudioPreviewService previews) {
        this.previews = previews;
    }

    @GetMapping("/api/studio/catalog")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult catalog() {
        Long member = getAppUserId();
        if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
        return success(com.chengyinhub.business.service.support.StudioCapability.catalog());
    }

    @GetMapping("/api/studio/preview/schema")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult schema(@RequestParam(value = "version", required = false) String version) {
        Long member;
        try {
            member = getAppUserId();
        } catch (ServiceException e) {
            member = null;
        }
        if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
        if (!"1".equals(version) && !"2".equals(version)) return new AjaxResult(400, "请选择工作室格式版本 1 或 2");
        return success(StudioAuthorSchema.document(Integer.parseInt(version)));
    }

    // Read the source document as bounded bytes, including when Content-Length is absent.
    @PostMapping(path = "/api/studio/preview", consumes = "application/vnd.chein.studio+json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult preview(HttpServletRequest request) {
        Long member;
        try {
            member = getAppUserId();
        } catch (ServiceException e) {
            member = null;
        }
        if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
        int limit = StudioPreviewService.MAX_BYTES;
        if (request.getContentLengthLong() > limit) return new AjaxResult(413, "主题文件超过 512 KiB");
        try {
            byte[] document = request.getInputStream().readNBytes(limit + 1);
            if (document.length > limit) return new AjaxResult(413, "主题文件超过 512 KiB");
            return success(previews.inspect(document));
        } catch (IOException e) {
            return new AjaxResult(400, "主题文件读取失败");
        }
    }
}
