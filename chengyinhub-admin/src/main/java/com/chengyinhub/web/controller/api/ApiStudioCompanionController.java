package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioCompanionService;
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
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/companion")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioCompanionController extends BaseController {
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, DeserializationFeature.FAIL_ON_NUMBERS_FOR_ENUMS)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS);
    private final StudioCompanionService service;
    public ApiStudioCompanionController(StudioCompanionService service) { this.service = service; }

    @GetMapping("/state")
    @RateLimiter(time = 60, count = 40, limitType = LimitType.MEMBER)
    public AjaxResult state(@RequestParam Long teamId, @RequestParam UUID roomId, @RequestParam Integer slot,
                            HttpServletResponse response) {
        return invoke(response, member -> service.state(member, teamId, roomId, slot));
    }

    @PostMapping(path = "/act", consumes = "application/json")
    @RateLimiter(time = 60, count = 18, limitType = LimitType.MEMBER)
    public AjaxResult act(HttpServletRequest request, HttpServletResponse response) {
        return invoke(response, member -> {
            try {
                byte[] bytes = request.getInputStream().readNBytes(1025);
                if (bytes.length > 1024) throw new ServiceException("搭档操作过长", 413);
                return service.act(member, JSON.readValue(bytes, StudioCompanionService.Command.class));
            } catch (IOException ignored) {
                throw new ServiceException("搭档操作无效", 400);
            }
        });
    }

    private AjaxResult invoke(HttpServletResponse response, Function<Long, StudioCompanionService.View> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member < 1) return new AjaxResult(401, "请先登录");
            return success(action.apply(member));
        } catch (ServiceException ex) {
            return new AjaxResult(ex.getCode() == null ? 500 : ex.getCode(), ex.getMessage());
        }
    }
}
