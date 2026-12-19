package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.collectible.CollectibleException;
import com.chengyinhub.business.collectible.CollectibleFeatureGate;
import com.chengyinhub.business.collectible.CollectibleMerchantService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Function;

/**
 * bet ② 商家「把招牌做成收藏品」(契约见 docs/api/collectibles.md)。
 *
 * <p>每个端点:登录 → 总开关 feature.flag.collectibles(关 = 404 COLLECTIBLE_DISABLED,不读写新表)→
 * 商家权限 {@link IMerchantAccessService#require}。门店归属只取服务端解析的上下文,请求体里的 merchantId 一律不认。
 * 读 = merchant:basic:read,写 = merchant:profile:write(店长 / 店主)。
 */
@RestController
@Tag(name = "扫码收藏品-商家")
@RequestMapping("/api/merchant/collectible")
public class ApiMerchantCollectibleController extends BaseController {

    @Autowired private IMerchantAccessService merchantAccessService;
    @Autowired private CollectibleMerchantService collectibleService;
    @Autowired private CollectibleFeatureGate gate;

    @Operation(summary = "本店收藏品列表(含本周被找到、收藏者、审核态、店码)")
    @PostMapping("/list")
    public AjaxResult list() {
        return run(MerchantPermission.BASIC_READ, access -> collectibleService.list(access));
    }

    @Operation(summary = "单件统计:本周被找到 / 收藏者")
    @PostMapping("/stats")
    public AjaxResult stats(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.BASIC_READ, access -> collectibleService.stats(access, itemId(body)));
    }

    @Operation(summary = "新建草稿(requestId 幂等)")
    @PostMapping("/create")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    public AjaxResult create(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.create(access, body));
    }

    @Operation(summary = "修改草稿 / 未通过的(版本 CAS)")
    @PostMapping("/update")
    public AjaxResult update(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.update(access, body));
    }

    @Operation(summary = "提交审核(媒体已通过则当场上线)")
    @PostMapping("/submit")
    public AjaxResult submit(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.submit(access, body));
    }

    @Operation(summary = "暂停展示")
    @PostMapping("/pause")
    public AjaxResult pause(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.pause(access, body));
    }

    @Operation(summary = "恢复展示")
    @PostMapping("/resume")
    public AjaxResult resume(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.resume(access, body));
    }

    @Operation(summary = "下架(终态,已收下的玩家保留)")
    @PostMapping("/retire")
    public AjaxResult retire(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.retire(access, body));
    }

    @Operation(summary = "隐藏款店里开关(活动日 / 雨天)")
    @PostMapping("/hidden-switch")
    public AjaxResult hiddenSwitch(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.hiddenSwitch(access, body));
    }

    @Operation(summary = "重置柜台店码")
    @PostMapping("/shop-code/regenerate")
    public AjaxResult regenerateShopCode(@RequestBody(required = false) Map<String, Object> body) {
        return run(MerchantPermission.PROFILE_WRITE, access -> collectibleService.regenerateShopCode(access, body));
    }

    private AjaxResult run(String permission, Function<MerchantAccessContext, Object> action) {
        Long principal;
        try { principal = getAppUserId(); } catch (Exception e) { return new AjaxResult(401, "请先登录"); }
        if (principal == null || principal <= 0) return new AjaxResult(401, "请先登录");
        try {
            gate.require();
            MerchantAccessContext access = merchantAccessService.require(principal, permission);
            return success(action.apply(access));
        } catch (CollectibleException e) {
            return CollectibleResponses.error(e);
        } catch (DuplicateKeyException e) {
            AjaxResult result = new AjaxResult(409, "同一请求正在处理,请稍后刷新");
            result.put("errorCode", "COLLECTIBLE_IN_FLIGHT");
            return result;
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }

    private static Long itemId(Map<String, Object> body) {
        Object value = body == null ? null : body.get("itemId");
        if (value instanceof Number && ((Number) value).longValue() > 0) return ((Number) value).longValue();
        if (value instanceof String && ((String) value).matches("[1-9][0-9]{0,18}")) return Long.valueOf((String) value);
        throw CollectibleException.badRequest("缺少 itemId");
    }
}
