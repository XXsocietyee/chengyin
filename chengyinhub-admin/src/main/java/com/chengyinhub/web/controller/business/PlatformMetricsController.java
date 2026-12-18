package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.IPlatformMetricsService;
import com.chengyinhub.business.service.support.PlatformMetricsFeatureGate;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.BusinessType;
import com.chengyinhub.common.utils.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * be-platform B06 平台指标后台入口:Questify 指标(questify_metrics_v1)只读 + 测试/内部账号标记。
 * 合同见 docs/api/platform-metrics.md;开关 feature.flag.platformMetrics 关闭时两个入口都拒绝。
 */
@RestController
@RequestMapping("/business/analytics/platform")
public class PlatformMetricsController extends BaseController {
    static final int MAX_WINDOW_DAYS = 366;
    static final int DEFAULT_WINDOW_DAYS = 90;
    static final String DISABLED = "平台指标未开启";

    @Autowired
    private IPlatformMetricsService platformMetricsService;

    @Autowired
    private PlatformMetricsFeatureGate platformMetricsFeatureGate;

    /** 「今天」按库时区取;单测替换为固定时钟。 */
    private Clock clock = Clock.system(ZoneId.of("Asia/Shanghai"));

    @PreAuthorize("@ss.hasPermi('business:analytics:list')")
    @GetMapping("/questify-metrics")
    public AjaxResult questifyMetrics(String startDate, String endDate) {
        if (!platformMetricsFeatureGate.isEnabled()) {
            return error(DISABLED);
        }
        Object window = window(startDate, endDate);
        if (window instanceof String message) {
            return error(message);
        }
        LocalDate[] range = (LocalDate[]) window;
        try {
            return success(platformMetricsService.questifyMetrics(range[0], range[1]));
        } catch (IllegalStateException unavailable) {
            // 视图读不到 ⇒ 明确报错;不得把未知数据当成 0 展示。
            return error(unavailable.getMessage());
        }
    }

    /** 请求体 {"memberId": 123, "type": 0|1|2};0 真实 1 测试 2 内部。 */
    @PreAuthorize("@ss.hasPermi('business:member:edit')")
    @Log(title = "指标测试账号标记", businessType = BusinessType.UPDATE)
    @PutMapping("/test-account")
    public AjaxResult markTestAccount(@RequestBody(required = false) Map<String, Object> body) {
        if (!platformMetricsFeatureGate.isEnabled()) {
            return error(DISABLED);
        }
        Long memberId = longValue(body == null ? null : body.get("memberId"));
        Long type = longValue(body == null ? null : body.get("type"));
        if (memberId == null || type == null || type < 0 || type > 2) {
            return error("参数不合法:memberId 必填,type 只能是 0/1/2");
        }
        try {
            int previous = platformMetricsService.markTestAccount(memberId, type.intValue());
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("memberId", memberId);
            data.put("previousType", previous);
            data.put("type", type.intValue());
            return success(data);
        } catch (IllegalArgumentException invalid) {
            return error(invalid.getMessage());
        }
    }

    private static Long longValue(Object raw) {
        if (raw instanceof Number number) {
            double value = number.doubleValue();
            return value == Math.rint(value) ? number.longValue() : null;
        }
        if (raw instanceof String text && text.matches("-?[0-9]{1,18}")) {
            return Long.valueOf(text);
        }
        return null;
    }

    /** 缺省最近 90 天,最多 366 天(年度队列);返回 {start, end} 或错误文案。 */
    Object window(String startDate, String endDate) {
        final LocalDate start;
        final LocalDate end;
        try {
            start = StringUtils.isNotBlank(startDate) && startDate.length() == 10 ? LocalDate.parse(startDate) : null;
            end = StringUtils.isNotBlank(endDate) && endDate.length() == 10 ? LocalDate.parse(endDate) : null;
        } catch (DateTimeParseException e) {
            return "日期格式必须为 yyyy-MM-dd";
        }
        if ((StringUtils.isNotBlank(startDate) && start == null) || (StringUtils.isNotBlank(endDate) && end == null)) {
            return "日期格式必须为 yyyy-MM-dd";
        }
        if (start != null && end != null && start.isAfter(end)) {
            return "开始日期不能晚于结束日期";
        }
        LocalDate effectiveEnd = end != null ? end
                : start != null ? start.plusDays(DEFAULT_WINDOW_DAYS - 1) : LocalDate.now(clock);
        LocalDate effectiveStart = start != null ? start : effectiveEnd.minusDays(DEFAULT_WINDOW_DAYS - 1);
        if (effectiveStart.getYear() < 2000 || effectiveEnd.getYear() > 9000) {
            return "日期超出可查询范围";
        }
        if (ChronoUnit.DAYS.between(effectiveStart, effectiveEnd) + 1 > MAX_WINDOW_DAYS) {
            return "查询窗口不能超过" + MAX_WINDOW_DAYS + "天";
        }
        return new LocalDate[] {effectiveStart, effectiveEnd};
    }
}
