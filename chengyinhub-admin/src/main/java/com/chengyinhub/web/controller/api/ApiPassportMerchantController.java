package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.passport.PassportRewardService;
import com.chengyinhub.business.service.passport.PassportService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 护照 2.0 · 商家接口:彩色版到店核销、集齐奖励取件(docs/api/passport.md)。
 * 权限走既有 IMerchantAccessService(merchant:verify),不回玩家身份。
 */
@RestController
@RequestMapping("/api/passport/merchant")
public class ApiPassportMerchantController extends BaseController {
    private final PassportService passport;
    private final PassportRewardService rewards;

    public ApiPassportMerchantController(PassportService passport, PassportRewardService rewards) {
        this.passport = passport;
        this.rewards = rewards;
    }

    Long uid() { return getAppUserId(); }

    public record CodeBody(String code) { }

    public record PickupBody(String pickupCode) { }

    @PostMapping("/colour-unlock")
    public AjaxResult colourUnlock(@RequestBody CodeBody body) {
        return ApiPassportController.run(() -> passport.colourUnlock(uid(), body == null ? null : body.code()));
    }

    @PostMapping("/pickup/lookup")
    public AjaxResult lookup(@RequestBody PickupBody body) {
        return ApiPassportController.run(() -> rewards.pickupLookup(uid(), body == null ? null : body.pickupCode()));
    }

    @PostMapping("/pickup/redeem")
    public AjaxResult redeem(@RequestBody PickupBody body) {
        return ApiPassportController.run(() -> rewards.pickupRedeem(uid(), body == null ? null : body.pickupCode()));
    }
}
