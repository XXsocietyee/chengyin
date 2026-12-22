package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.reactive.ReactiveLinesTable;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * L13 作者端「台词表」:CSV 导入 / 导出 + 检查,纯计算(不查库、不写库、不碰任何主题)。
 * 检查与发布门是同一个 ReactiveLint / ReactiveRulesValidator;保存仍走主题保存接口(journeyStory),发布门再查一遍。
 */
@RestController
@RequestMapping("/api/topic/reactive")
public class ApiTopicReactiveController extends BaseController {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Operation(summary = "台词表:CSV 导入导出与检查")
    @RateLimiter(time = 10, count = 30, limitType = LimitType.MEMBER)
    @PostMapping("/table")
    public AjaxResult table(String reactive, String csv) {
        if (currentMemberId() <= 0) return error("请先登录");
        try {
            JsonNode rules;
            if (csv != null && !csv.trim().isEmpty()) {
                rules = ReactiveLinesTable.fromCsv(csv);
            } else if (reactive != null && !reactive.trim().isEmpty()) {
                if (reactive.length() > ReactiveLinesTable.MAX_CSV_CHARS) return error("台词表太大");
                rules = JSON.readTree(reactive);
                if (rules == null || !rules.isObject()) return error("台词表格式不正确");
            } else {
                rules = null;
            }
            return success(ReactiveLinesTable.view(rules));
        } catch (IllegalArgumentException unreadable) {
            return error(unreadable.getMessage());
        } catch (com.fasterxml.jackson.core.JsonProcessingException unreadable) {
            return error("台词表格式不正确");
        }
    }

    private Long currentMemberId() {
        try {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        } catch (Exception e) {
            return 0L;
        }
    }
}
