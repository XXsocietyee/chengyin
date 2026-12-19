package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.passport.PassportException;
import com.chengyinhub.business.service.passport.PassportRewardService;
import com.chengyinhub.business.service.passport.PassportService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Supplier;

/**
 * 护照 2.0 季节印章 · 玩家接口(合同 docs/api/passport.md,开关 feature.flag.passportSets 默认关)。
 * 薄控制器:身份只取登录态,归属与幂等都在 PassportService / PassportRewardService。
 */
@RestController
@RequestMapping("/api/passport")
public class ApiPassportController extends BaseController {
    private final PassportService passport;
    private final PassportRewardService rewards;

    public ApiPassportController(PassportService passport, PassportRewardService rewards) {
        this.passport = passport;
        this.rewards = rewards;
    }

    Long uid() { return getAppUserId(); }

    public record ClaimBody(String tier, Long pickupMerchantId, String idemKey) { }

    public record ShopBody(Long pickupMerchantId) { }

    public record GiftBody(Long toMemberId) { }

    @GetMapping("/sets")
    public AjaxResult sets(@RequestParam(required = false) String cityCode) {
        return run(() -> passport.listSets(uid(), cityCode));
    }

    @GetMapping("/sets/{setId}")
    public AjaxResult set(@PathVariable Long setId) {
        return run(() -> passport.setDetail(uid(), setId));
    }

    @PostMapping("/stamps/earn")
    public AjaxResult earn(@RequestBody PassportService.EarnRequest body) {
        return run(() -> passport.earn(uid(), body));
    }

    @GetMapping("/stations/{stationId}/merchant-code")
    public AjaxResult merchantCode(@PathVariable Long stationId) {
        return run(() -> passport.colourCode(uid(), stationId));
    }

    @GetMapping("/sets/{setId}/rewards")
    public AjaxResult rewards(@PathVariable Long setId) {
        return run(() -> rewards.rewards(uid(), setId));
    }

    @PostMapping("/sets/{setId}/rewards/claim")
    public AjaxResult claim(@PathVariable Long setId, @RequestBody ClaimBody body) {
        if (body == null) return new PassportException("BAD_REQUEST", "参数缺失").toResult();
        return run(() -> rewards.claim(uid(), setId, body.tier(), body.pickupMerchantId(), body.idemKey()));
    }

    @GetMapping("/claims/mine")
    public AjaxResult myClaims() {
        return run(() -> rewards.myClaims(uid()));
    }

    @PostMapping("/claims/{claimId}/shop")
    public AjaxResult shop(@PathVariable Long claimId, @RequestBody ShopBody body) {
        return run(() -> rewards.changeShop(uid(), claimId, body == null ? null : body.pickupMerchantId()));
    }

    @PostMapping("/claims/{claimId}/forfeit")
    public AjaxResult forfeit(@PathVariable Long claimId) {
        return run(() -> rewards.forfeit(uid(), claimId));
    }

    @PostMapping("/claims/{claimId}/gift")
    public AjaxResult gift(@PathVariable Long claimId, @RequestBody GiftBody body) {
        return run(() -> rewards.gift(uid(), claimId, body == null ? null : body.toMemberId()));
    }

    static AjaxResult run(Supplier<Map<String, Object>> call) {
        try {
            return AjaxResult.success(call.get());
        } catch (PassportException e) {
            return e.toResult();
        }
    }
}
