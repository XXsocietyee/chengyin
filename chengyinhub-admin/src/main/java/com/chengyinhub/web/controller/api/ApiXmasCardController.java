package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.web.service.verify.XmasCardClaimApplication;
import com.chengyinhub.web.service.verify.XmasTreeLineApplication;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 圣诞寻树收尾卡领取码(2026-12-07)。玩家出码;店员核验(只读)与领取(当前商家 VERIFY 权限,一局一次)。
 * 身份只取真实登录态,未登录直接拒绝。
 */
@Tag(name = "圣诞卡领取码")
@RestController
@RequestMapping("/api/xmas-card")
public class ApiXmasCardController extends BaseController {

    @Autowired
    private XmasCardClaimApplication xmasCardClaimApplication;

    @Autowired
    private XmasTreeLineApplication xmasTreeLineApplication;

    @Operation(summary = "签发我这一局的圣诞卡领取码(通关后;重复调用返回同一个码)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/claim-code")
    public AjaxResult claimCode(Long routeSessionId) {
        return xmasCardClaimApplication.issue(appUid(), routeSessionId);
    }

    @Operation(summary = "店员核验圣诞卡领取码(只读:主题、路线、通关日期、是否已领)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/verify")
    public AjaxResult verify(String code) {
        return xmasCardClaimApplication.verify(appUid(), code);
    }

    @Operation(summary = "店员确认领取(一局一次)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/redeem")
    public AjaxResult redeem(String code) {
        return xmasCardClaimApplication.redeem(appUid(), code);
    }

    /* 全国的圣诞树(2026-12-13):点亮 / 结局 / 树下祝福 / 公开读数 */
    @Operation(summary = "这一局点亮一棵树(同一局同一棵只算一次),回全国读数")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/light")
    public AjaxResult light(Long routeSessionId, Long nodeId) {
        return xmasCardClaimApplication.lightTree(appUid(), routeSessionId, nodeId);
    }

    @Operation(summary = "记下这一局跟了哪个幽灵(future / past,一局一次),回全国读数")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/ending")
    public AjaxResult ending(Long routeSessionId, String ending) {
        return xmasCardClaimApplication.recordEnding(appUid(), routeSessionId, ending);
    }

    @Operation(summary = "最后一棵树下留一句祝福(一局一句,过内容安全),换回一句别城玩家的")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    @PostMapping("/wish")
    public AjaxResult wish(Long routeSessionId, String text) {
        return xmasCardClaimApplication.leaveWish(appUid(), routeSessionId, text);
    }

    /* 每棵树下留一句给下一个陌生人(2026-12-14) */
    @Operation(summary = "读一句别人留在这一棵(第 N 棵)树下的话(同城优先,否则全国;只读已过审的),外加自己这一局在这里留过的")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/line")
    public AjaxResult line(Long routeSessionId, Long nodeId) {
        return xmasTreeLineApplication.read(appUid(), routeSessionId, nodeId);
    }

    @Operation(summary = "在这棵树下留一句给下一个人(一局一棵树一句,最多 40 字,过内容安全;需复核的先扣住不展示)")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    @PostMapping("/line/leave")
    public AjaxResult leaveLine(Long routeSessionId, Long nodeId, String text) {
        return xmasTreeLineApplication.leave(appUid(), routeSessionId, nodeId, text);
    }

    @Operation(summary = "收好这一局写下的话(一局一次);remind=1 表示刚同意了「明年的今天」订阅")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    @PostMapping("/promise")
    public AjaxResult promise(Long routeSessionId, Boolean remind) {
        return xmasCardClaimApplication.keepPromise(appUid(), routeSessionId, Boolean.TRUE.equals(remind));
    }

    @Operation(summary = "我收好的约定(本人,新的在前,最多 20 局)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/promises")
    public AjaxResult promises() {
        return xmasCardClaimApplication.promises(appUid());
    }

    @Operation(summary = "全国的圣诞树:点亮数(总 / 今天 / 各城)与两个结局的人数(公开,缓存一分钟)")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.IP)
    @PostMapping("/pulse")
    public AjaxResult pulse() {
        return AjaxResult.success(xmasCardClaimApplication.pulse());
    }

    /** 取当前登录 App 用户 id;未登录/异常返回 0。 */
    private long appUid() {
        try {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        } catch (Exception e) {
            return 0L;
        }
    }
}
