package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioPreviewService;
import com.chengyinhub.business.service.support.StudioVaultService;
import com.chengyinhub.business.service.support.StudioVaultService.Change;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/studio/vault")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioVaultController extends BaseController {
    private final StudioVaultService vaults;

    public ApiStudioVaultController(StudioVaultService vaults) { this.vaults = vaults; }

    @PostMapping("/open")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult open(HttpServletResponse response) {
        return call(response, vaults::open);
    }

    @GetMapping("/read")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult read(@RequestParam UUID vaultId, @RequestParam UUID projectId, @RequestParam int version,
                           HttpServletResponse response) {
        return call(response, member -> vaults.read(member, vaultId, projectId, version));
    }

    @PostMapping(path = "/save", consumes = "application/vnd.chein.studio+json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult save(@RequestParam UUID vaultId, @RequestParam UUID projectId,
                           @RequestParam int expectedRevision, @RequestParam UUID requestId,
                           HttpServletRequest request, HttpServletResponse response) {
        return call(response, member -> {
            if (request.getContentLengthLong() > StudioPreviewService.MAX_BYTES)
                throw new ServiceException("剧本过大", 413);
            try {
                String[] marker = request.getParameterValues("adoptedProjectId");
                if (marker != null && (marker.length != 1 || !projectId.toString().equalsIgnoreCase(marker[0])))
                    throw new ServiceException("请核对采用项目编号", 400);
                byte[] bytes = request.getInputStream().readNBytes(StudioPreviewService.MAX_BYTES + 1);
                return vaults.save(member, new Change(vaultId, projectId, expectedRevision, requestId,
                        marker == null ? null : projectId), bytes);
            } catch (IOException e) {
                throw new ServiceException("剧本读取失败", 400);
            }
        });
    }

    @PostMapping("/restore")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult restore(@RequestParam UUID vaultId, @RequestParam UUID projectId,
                              @RequestParam int expectedRevision, @RequestParam UUID requestId,
                              @RequestParam int version, HttpServletResponse response) {
        return call(response, member -> vaults.restore(member, new Change(vaultId, projectId, expectedRevision, requestId), version));
    }

    @PostMapping("/delete")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult delete(@RequestParam UUID vaultId, @RequestParam UUID projectId,
                             @RequestParam int expectedRevision, @RequestParam UUID requestId,
                             HttpServletResponse response) {
        return call(response, member -> vaults.delete(member, new Change(vaultId, projectId, expectedRevision, requestId)));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(action.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
