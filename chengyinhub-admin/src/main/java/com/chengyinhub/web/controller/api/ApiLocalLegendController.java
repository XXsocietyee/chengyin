package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ILocalLegendService;
import com.chengyinhub.business.service.impl.LocalLegendFeatureGate;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 常客(Local Legend):近 90 天在某据点/商家到访日最多的玩家。原型 station-legend + poi-detail 常客行。
 * 全部端点先过 feature.flag.localLegend(关 = 404),再要求登录;业务与归属校验在 ILocalLegendService。
 */
@RestController
@Tag(name = "常客")
@RequestMapping("/api/legend")
public class ApiLocalLegendController extends BaseController {

    private final ILocalLegendService legendService;
    private final LocalLegendFeatureGate gate;

    public ApiLocalLegendController(ILocalLegendService legendService, LocalLegendFeatureGate gate) {
        this.legendService = legendService;
        this.gate = gate;
    }

    @Operation(summary = "常客页:常客、榜单、你的次数与 13 周图、福利、数据天数、退出状态")
    @PostMapping("/place")
    public AjaxResult place(@RequestBody(required = false) Map<String, Object> body) {
        gate.requireEnabled();
        return success(legendService.place(viewer(), str(body, "placeType"), id(body)));
    }

    @Operation(summary = "据点卡常客行:常客昵称 / 常客次数 / 你的次数")
    @PostMapping("/row")
    public AjaxResult row(@RequestBody(required = false) Map<String, Object> body) {
        gate.requireEnabled();
        return success(legendService.row(viewer(), str(body, "placeType"), id(body)));
    }

    @Operation(summary = "退出常客榜(本人;立即从榜上隐藏,到访不再计入)")
    @PostMapping("/opt-out")
    public AjaxResult optOut() {
        gate.requireEnabled();
        return success(legendService.optOut(viewer()));
    }

    @Operation(summary = "重新加入常客榜(本人;只从加入当天起计)")
    @PostMapping("/opt-in")
    public AjaxResult optIn() {
        gate.requireEnabled();
        return success(legendService.optIn(viewer()));
    }

    @Operation(summary = "商家保存常客福利(仅自己的据点/店;商家提供,平台不收费;不得要求分享)")
    @PostMapping("/perk/save")
    public AjaxResult savePerk(@RequestBody(required = false) Map<String, Object> body) {
        gate.requireEnabled();
        Object limit = body == null ? null : body.get("monthlyLimit");
        Integer monthlyLimit = limit == null || "".equals(limit) ? null : Convert.toInt(limit, -1);
        return success(legendService.savePerk(viewer(), str(body, "placeType"), id(body),
                str(body, "text"), monthlyLimit));
    }

    @Operation(summary = "商家移除常客福利(仅自己的据点/店)")
    @PostMapping("/perk/remove")
    public AjaxResult removePerk(@RequestBody(required = false) Map<String, Object> body) {
        gate.requireEnabled();
        return success(legendService.removePerk(viewer(), str(body, "placeType"), id(body)));
    }

    /** 未登录返回 null,由服务层给出「请先登录」(401),保证闸关时先 404。 */
    private Long viewer() {
        try {
            return getAppUserId();
        } catch (Exception notLoggedIn) {
            return null;
        }
    }

    private static String str(Map<String, Object> body, String key) {
        Object v = body == null ? null : body.get(key);
        return v == null ? null : String.valueOf(v);
    }

    private static Long id(Map<String, Object> body) {
        return body == null ? null : Convert.toLong(body.get("placeId"), null);
    }
}
