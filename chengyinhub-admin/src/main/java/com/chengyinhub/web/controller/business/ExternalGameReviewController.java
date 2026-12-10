package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.function.Supplier;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 外部小游戏后台审核:列表 / 通过 / 驳回 / 下架。权限 {@code business:externalGame:review}
 * 由迁移建为 F 按钮权限,默认不授予任何角色(超管走通配)。
 */
@Tag(name = "外部小游戏审核(后台)")
@RestController
@RequestMapping("/business/external-game")
public class ExternalGameReviewController extends BaseController {
    private static final String PERM = "@ss.hasPermi('business:externalGame:review')";
    private final ExternalGameService service;

    public ExternalGameReviewController(ExternalGameService service) { this.service = service; }

    public record RejectRequest(String reason) { }

    @Operation(summary = "审核列表(status=PENDING/APPROVED/REJECTED/CANCELLED，可空)")
    @PreAuthorize(PERM)
    @GetMapping("/list")
    public AjaxResult list(@RequestParam(value = "status", required = false) String status,
                           @RequestParam(value = "beforeId", required = false) Long beforeId,
                           @RequestParam(value = "limit", required = false) Integer limit) {
        return call(() -> success(service.reviewList(status, beforeId, limit)));
    }

    @Operation(summary = "审核通过(不自动发布；由作者发布)")
    @PreAuthorize(PERM)
    @PostMapping("/{id}/approve")
    public AjaxResult approve(@PathVariable("id") Long id) {
        return call(() -> success(service.approve(id, getUsername())));
    }

    @Operation(summary = "驳回(原因 1–500 字，作者可见)")
    @PreAuthorize(PERM)
    @PostMapping("/{id}/reject")
    public AjaxResult reject(@PathVariable("id") Long id, @RequestBody(required = false) RejectRequest request) {
        return call(() -> success(service.reject(id, request == null ? null : request.reason(), getUsername())));
    }

    @Operation(summary = "下架已发布版本")
    @PreAuthorize(PERM)
    @PostMapping("/{id}/takedown")
    public AjaxResult takedown(@PathVariable("id") Long id) {
        return call(() -> success(service.takedown(id, getUsername())));
    }

    private static AjaxResult call(Supplier<AjaxResult> action) {
        try {
            return action.get();
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
