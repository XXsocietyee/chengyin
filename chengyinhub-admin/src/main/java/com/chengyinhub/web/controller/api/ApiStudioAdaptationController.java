package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioAdaptationService;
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
@RequestMapping("/api/studio/adaptation")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioAdaptationController extends BaseController {
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS);
    private final StudioAdaptationService service;

    public ApiStudioAdaptationController(StudioAdaptationService service) { this.service = service; }

    @PostMapping(path = "/status", consumes = "application/json")
    @RateLimiter(time = 60, count = 40, limitType = LimitType.MEMBER)
    public AjaxResult status(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioAdaptationService.Status.class, service::status);
    }

    @PostMapping(path = "/change", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult change(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioAdaptationService.Change.class, service::change);
    }

    @PostMapping(path = "/adopt", consumes = "application/json")
    @RateLimiter(time = 60, count = 10, limitType = LimitType.MEMBER)
    public AjaxResult adopt(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioAdaptationService.Adopt.class, service::adopt);
    }

    @PostMapping(path = "/origin", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult origin(HttpServletRequest request, HttpServletResponse response) {
        return invoke(request, response, StudioAdaptationService.Lookup.class, service::origin);
    }

    private <T> AjaxResult invoke(HttpServletRequest request, HttpServletResponse response, Class<T> type,
                                  BiFunction<Long, T, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            byte[] body = request.getInputStream().readNBytes(1025);
            if (body.length > 1024) return new AjaxResult(413, "采用请求过长");
            T input = JSON.readValue(body, type);
            if (input == null) return new AjaxResult(400, "采用请求无效");
            return success(action.apply(member, input));
        } catch (IOException ignored) {
            return new AjaxResult(400, "采用请求无效");
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
