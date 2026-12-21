package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.impl.AiGenerationUsageService;
import com.chengyinhub.common.core.domain.AjaxResult;
import jakarta.servlet.http.HttpServletResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class AiGenerationUsageController {
    private final AiGenerationUsageService usage;

    public AiGenerationUsageController(AiGenerationUsageService usage) {
        this.usage = usage;
    }

    public record Query(String scope, String id, String day) {}

    @PreAuthorize("@ss.hasPermi('business:ailog:list') and @ss.hasPermi('business:ailog:query')")
    @PostMapping("/business/ailog/usage")
    public AjaxResult read(@RequestBody(required = false) Query query, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        if (query == null || !("TOPIC".equals(query.scope()) || "MEMBER".equals(query.scope()))
                || query.id() == null || !query.id().matches("[1-9][0-9]{0,18}")
                || query.day() == null || !query.day().matches("[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}"))
            return AjaxResult.error(400, "请选择主题或会员，填写有效编号和日期");
        final long id;
        final LocalDate day;
        try {
            id = Long.parseLong(query.id());
            day = LocalDate.parse(query.day());
        } catch (NumberFormatException | DateTimeParseException invalid) {
            return AjaxResult.error(400, "编号或日期无效");
        }
        if (day.isAfter(LocalDate.now(ZoneId.of("Asia/Shanghai"))))
            return AjaxResult.error(400, "不能查询未来日期");
        try {
            return AjaxResult.success(usage.read("TOPIC".equals(query.scope()), id, day));
        } catch (RuntimeException unavailable) {
            return AjaxResult.error(503, "用量暂时无法核对");
        }
    }
}
