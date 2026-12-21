package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioMemoryService;
import com.chengyinhub.business.service.support.StudioSeasonService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.function.BiFunction;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/season")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioSeasonController extends BaseController {
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS);
    private final StudioSeasonService service;

    public ApiStudioSeasonController(StudioSeasonService service) { this.service = service; }

    @PostMapping(path = "/status", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioMemoryService.Read.class, service::status);
    }

    @PostMapping(path = "/claim", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult claim(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioSeasonService.Claim.class, service::claim);
    }

    @PostMapping(path = "/receipt", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult receipt(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioSeasonService.Lookup.class, service::receipt);
    }

    @PostMapping(path = "/history", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult history(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioSeasonService.Page.class, service::history);
    }

    @PostMapping(path = "/appeal", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult appeal(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioSeasonService.Appeal.class, service::appeal);
    }

    private <T> AjaxResult invoke(HttpServletRequest request, HttpServletResponse response, Class<T> type,
                                  BiFunction<Long, T, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            byte[] body = request.getInputStream().readNBytes(1025);
            if (body.length > 1024) return new AjaxResult(413, "虚拟挑战请求过长");
            T input = JSON.readValue(body, type);
            if (input == null) return new AjaxResult(400, "虚拟挑战请求无效");
            return success(action.apply(member, input));
        } catch (IOException ignored) {
            return new AjaxResult(400, "虚拟挑战请求无效");
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
