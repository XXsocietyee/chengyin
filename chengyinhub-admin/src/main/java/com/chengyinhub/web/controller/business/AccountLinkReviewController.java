package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.accountlink.AccountLinkReviewService;
import com.chengyinhub.business.accountlink.AccountMergeService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import com.chengyinhub.common.enums.BusinessType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 客服处理「两个账号都有内容」的合并申请。只能处理本人短信验证后产生的申请，任何接口都不接收会员号。
 * 开关 chengyin.account-link.enabled 关闭时全部拒绝。契约见 docs/api/account-link.md。
 */
@RestController
@RequestMapping("/business/accountLink")
public class AccountLinkReviewController extends BaseController {
    public record PrepareRequest(String keepSide, String fingerprint) { }

    public record ApproveRequest(String fingerprint) { }

    public record RejectRequest(String reason) { }

    @Autowired
    private AccountLinkReviewService reviewService;
    @Autowired
    private AccountMergeService mergeService;

    @PreAuthorize("@ss.hasPermi('business:accountLink:list')")
    @GetMapping("/list")
    public TableDataInfo list(@RequestParam(required = false) String status) {
        startPage();
        return getDataTable(reviewService.list(status));
    }

    /** 只读预览；keepSide = REQUESTER / PHONE_HOLDER，不传按建议的一方。 */
    @PreAuthorize("@ss.hasPermi('business:accountLink:list')")
    @GetMapping("/{id}/preview")
    public AjaxResult preview(@PathVariable Long id, @RequestParam(required = false) String keepSide) {
        return success(mergeService.preview(id, keepSide));
    }

    @PreAuthorize("@ss.hasPermi('business:accountLink:prepare')")
    @Log(title = "账号合并提交", businessType = BusinessType.UPDATE)
    @PostMapping("/{id}/prepare")
    public AjaxResult prepare(@PathVariable Long id, @RequestBody PrepareRequest request) {
        mergeService.prepare(id, request.keepSide(), request.fingerprint(), getUsername());
        return success("已提交，等待另一位同事复核");
    }

    @PreAuthorize("@ss.hasPermi('business:accountLink:approve')")
    @Log(title = "账号合并复核执行", businessType = BusinessType.UPDATE)
    @PostMapping("/{id}/approve")
    public AjaxResult approve(@PathVariable Long id, @RequestBody ApproveRequest request) {
        mergeService.approve(id, request.fingerprint(), getUsername());
        return success("账号已合并");
    }

    @PreAuthorize("@ss.hasPermi('business:accountLink:reject')")
    @Log(title = "账号合并驳回", businessType = BusinessType.UPDATE)
    @PostMapping("/{id}/reject")
    public AjaxResult reject(@PathVariable Long id, @RequestBody RejectRequest request) {
        reviewService.reject(id, getUsername(), request.reason());
        return success("申请已关闭");
    }
}
