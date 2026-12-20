package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.collectible.CollectibleException;
import com.chengyinhub.business.collectible.CollectibleFeatureGate;
import com.chengyinhub.business.collectible.CollectiblePlayerService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Function;

/**
 * bet ② 玩家:到店找到并收下收藏品、我的城市收藏册(契约见 docs/api/collectibles.md)。
 *
 * <p>全部需要登录(没有匿名端点);总开关 feature.flag.collectibles 关闭时 404 COLLECTIBLE_DISABLED。
 * 玩家身份只取登录态,写操作都按 member_id 过滤(删除别人的找到记录 = 404)。
 * 没有出售、转让、抽取端点 —— 收藏品不可交易,分享也不给任何奖励。
 */
@RestController
@Tag(name = "扫码收藏品-玩家")
@RequestMapping("/api/collectible")
public class ApiCollectibleController extends BaseController {

    @Autowired private CollectiblePlayerService playerService;
    @Autowired private CollectibleFeatureGate gate;

    @Operation(summary = "到店:这家店能找的收藏品")
    @GetMapping("/shop/{merchantId}")
    public AjaxResult shop(@PathVariable("merchantId") Long merchantId) {
        return run(member -> playerService.shop(member, merchantId));
    }

    @Operation(summary = "收下(店码或定位到店;每人每件一次)")
    @PostMapping("/collect")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult collect(@RequestBody(required = false) Map<String, Object> body) {
        return run(member -> playerService.collect(member, body));
    }

    @Operation(summary = "我的城市收藏册(未收下的给剪影)")
    @GetMapping("/collection")
    public AjaxResult collection(@RequestParam(value = "city", required = false) String city,
                                 @RequestParam(value = "district", required = false) String district) {
        return run(member -> playerService.collection(member, city, district));
    }

    @Operation(summary = "有收藏品的城市")
    @GetMapping("/cities")
    public AjaxResult cities() {
        return run(playerService::cities);
    }

    @Operation(summary = "收藏品详情")
    @GetMapping("/item/{itemId}")
    public AjaxResult item(@PathVariable("itemId") Long itemId) {
        return run(member -> playerService.item(member, itemId));
    }

    @Operation(summary = "删除一条找到记录")
    @PostMapping("/find/delete")
    public AjaxResult deleteFind(@RequestBody(required = false) Map<String, Object> body) {
        return run(member -> playerService.deleteFind(member, body));
    }

    @Operation(summary = "清空本人全部找到地点")
    @PostMapping("/location-history/clear")
    public AjaxResult clearLocations() {
        return run(playerService::clearLocations);
    }

    private AjaxResult run(Function<Long, Object> action) {
        Long member;
        try { member = getAppUserId(); } catch (Exception e) { return new AjaxResult(401, "请先登录"); }
        if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
        try {
            gate.require();
            return success(action.apply(member));
        } catch (CollectibleException e) {
            return CollectibleResponses.error(e);
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
