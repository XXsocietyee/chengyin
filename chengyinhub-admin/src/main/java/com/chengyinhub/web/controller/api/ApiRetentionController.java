package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.retention.RetentionService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * r17-L16 §3 每周城市连签 + §4 每日城谜。身份只看登录态，日期只认服务器时钟（Asia/Shanghai）。
 * 冻结卡只由连签推导产生：这里没有、也不得增加任何购买 / 兑换 / 发放冻结卡的接口。
 */
@RestController
@Tag(name = "留存:连签与每日城谜")
@RequestMapping("/api/retention")
public class ApiRetentionController extends BaseController {

    private final RetentionService retention;

    public ApiRetentionController(RetentionService retention) {
        this.retention = retention;
    }

    @Operation(summary = "每周城市连签(读取时由已有记录推导)")
    @GetMapping("/streak")
    public AjaxResult streak() {
        Long memberId = currentMember();
        if (memberId == null) return AjaxResult.error(401, "请先登录");
        return run(() -> retention.streak(memberId));
    }

    @Operation(summary = "今天的城谜(作答前不含答案)")
    @GetMapping("/daily-question")
    public AjaxResult dailyQuestion(@RequestParam(value = "city", required = false) String city) {
        Long memberId = currentMember();
        if (memberId == null) return AjaxResult.error(401, "请先登录");
        return run(() -> retention.dailyQuestion(memberId, city));
    }

    @Operation(summary = "回答今天的城谜(一天一次,重复提交返回第一次结果)")
    @RateLimiter(time = 60, count = 20, limitType = LimitType.MEMBER)
    @PostMapping("/daily-question/answer")
    public AjaxResult answer(@RequestBody(required = false) Map<String, Object> body) {
        Long memberId = currentMember();
        if (memberId == null) return AjaxResult.error(401, "请先登录");
        if (body == null) return AjaxResult.error(400, "参数不能为空");
        return run(() -> retention.answer(memberId, Convert.toStr(body.get("date")),
                Convert.toStr(body.get("optionId")), Convert.toStr(body.get("city"))));
    }

    @Operation(summary = "本周无剧透格(只含对错)")
    @GetMapping("/daily-question/grid")
    public AjaxResult grid() {
        Long memberId = currentMember();
        if (memberId == null) return AjaxResult.error(401, "请先登录");
        return run(() -> retention.grid(memberId));
    }

    private Long currentMember() {
        try {
            Long memberId = getAppUserId();
            return memberId != null && memberId > 0 ? memberId : null;
        } catch (Exception anonymous) {
            return null;
        }
    }

    private AjaxResult run(java.util.function.Supplier<Map<String, Object>> action) {
        try {
            return AjaxResult.success(action.get());
        } catch (ServiceException refused) {
            return AjaxResult.error(refused.getCode() == null ? 400 : refused.getCode(), refused.getMessage());
        }
    }
}
