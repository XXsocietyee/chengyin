package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.web.service.verify.XmasCardClaimApplication;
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

    @Operation(summary = "留一句(一局一句):to=other 放到树下过内容安全 / to=self 给明年的自己;可带一张本人这一局拍的照片。不带 to = 旧弹窗")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    @PostMapping("/wish")
    public AjaxResult wish(Long routeSessionId, String text, String to, String photo) {
        return xmasCardClaimApplication.leaveWish(appUid(), routeSessionId, text, to, photo);
    }

    @Operation(summary = "结尾第 3 页:别人留在树下、过了审的祝福(最多 20 条,照片只给机审通过的)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/wishes")
    public AjaxResult wishes(Long routeSessionId) {
        return xmasCardClaimApplication.wishes(appUid(), routeSessionId);
    }

    @Operation(summary = "给明年的自己:本人留过的话,下一年 12 月起读得到")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/notes")
    public AjaxResult notes() {
        return xmasCardClaimApplication.notes(appUid());
    }

    /* 边走边拾(2026-12-14):六件东西的排程与拾得 / 丢下,只认本人这一局 */
    @Operation(summary = "这一局的六件:目录、排程(开局算好存进这一局)、拾到过 / 丢下 / 背包里的")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/items")
    public AjaxResult items(Long routeSessionId) {
        return xmasCardClaimApplication.items(appUid(), routeSessionId);
    }

    @Operation(summary = "拾得一件(act=found)或丢下(act=drop,丢下也算找到过;钥匙不能丢);结局章里用钥匙开门(itemId=key,act=open,通关后、拾到过钥匙,一局一次)")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/item")
    public AjaxResult item(Long routeSessionId, String itemId, String act, String place) {
        return xmasCardClaimApplication.itemEvent(appUid(), routeSessionId, itemId, act, place);
    }

    @Operation(summary = "查询本局 5 棵神秘圣诞树核验进度")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/trees")
    public AjaxResult trees(Long routeSessionId) {
        return xmasCardClaimApplication.trees(appUid(), routeSessionId);
    }

    @Operation(summary = "在本路线这一带拍下一棵圣诞树并进行 AI 视觉核验(须带拍照位置)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/tree-verify")
    public AjaxResult treeVerify(Long routeSessionId, Integer treeIndex, String photo, Double lat, Double lng) {
        return xmasCardClaimApplication.verifyTree(appUid(), routeSessionId, treeIndex, photo, lat, lng);
    }

    @Operation(summary = "登记千元抽奖(需走完全程且 5 棵圣诞树全部核验通过,每人一次)")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/tree-claim-code")
    public AjaxResult treeClaimCode(Long routeSessionId) {
        return xmasCardClaimApplication.issueTreeGift(appUid(), routeSessionId);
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
