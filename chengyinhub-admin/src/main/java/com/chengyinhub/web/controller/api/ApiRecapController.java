package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.recap.RecapException;
import com.chengyinhub.business.service.recap.RecapService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.utils.ip.IpUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * 回顾故事 · 玩家接口(合同 docs/api/recap.md,开关 feature.flag.recapStories 默认关)。
 * 身份只取登录态;本局只看本人的局,日记只看自己所在分组里同意了足迹分享的人。
 */
@RestController
@RequestMapping("/api/recap")
public class ApiRecapController extends BaseController {
    private final RecapService recaps;

    public ApiRecapController(RecapService recaps) {
        this.recaps = recaps;
    }

    Long uid() { return getAppUserId(); }

    String ip() { return IpUtils.getIpAddr(); }

    public record PhotoBody(String week, List<Long> roamStampIds) { }

    public record ConsentBody(Boolean share, String requestId) { }

    @GetMapping("/games/{routeSessionId}")
    public AjaxResult game(@PathVariable Long routeSessionId) {
        return run(() -> recaps.game(uid(), routeSessionId));
    }

    @GetMapping("/games")
    public AjaxResult games(@RequestParam(required = false) Integer limit) {
        return run(() -> recaps.games(uid(), limit));
    }

    @GetMapping("/week")
    public AjaxResult week(@RequestParam(required = false) String week) {
        return run(() -> recaps.week(uid(), week));
    }

    @PutMapping("/week/photos")
    public AjaxResult photos(@RequestBody PhotoBody body) {
        if (body == null) return new RecapException("BAD_REQUEST", "参数缺失").toResult();
        return run(() -> recaps.choosePhotos(uid(), body.week(), body.roamStampIds()));
    }

    @GetMapping("/crew")
    public AjaxResult crew(@RequestParam String groupType, @RequestParam Long groupId,
                           @RequestParam(required = false) String week) {
        return run(() -> recaps.crew(uid(), groupType, groupId, week));
    }

    @GetMapping("/footprint-consent")
    public AjaxResult consent() {
        return run(() -> recaps.consentState(uid()));
    }

    @PostMapping("/footprint-consent")
    public AjaxResult setConsent(@RequestBody ConsentBody body) {
        if (body == null) return new RecapException("BAD_REQUEST", "参数缺失").toResult();
        return run(() -> recaps.setConsent(uid(), body.share(), body.requestId(), ip()));
    }

    @PostMapping("/location-history/delete")
    public AjaxResult deleteLocationHistory() {
        return run(() -> recaps.deleteLocationHistory(uid(), ip()));
    }

    @GetMapping("/year")
    public AjaxResult year(@RequestParam(required = false) Integer year) {
        return run(() -> recaps.year(uid(), year));
    }

    static AjaxResult run(Supplier<Map<String, Object>> call) {
        try {
            return AjaxResult.success(call.get());
        } catch (RecapException e) {
            return e.toResult();
        }
    }
}
