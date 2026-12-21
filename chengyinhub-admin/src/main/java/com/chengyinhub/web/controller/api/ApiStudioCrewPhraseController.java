package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioCrewPhraseService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/crew/phrases")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioCrewPhraseController extends BaseController {
    private final StudioCrewPhraseService phrases;
    private final IImService im;

    public ApiStudioCrewPhraseController(StudioCrewPhraseService phrases, IImService im) {
        this.phrases = phrases;
        this.im = im;
    }

    @GetMapping
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult list(HttpServletResponse response) {
        return call(response, phrases::list);
    }

    @PostMapping(path = "/suggest", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult suggest(@RequestBody Map<String,Object> input, HttpServletResponse response) {
        return call(response, member -> {
            if (!input.keySet().equals(Set.of("text", "requestId")) || !(input.get("text") instanceof String text))
                throw invalid();
            return phrases.suggest(member, new StudioCrewPhraseService.Suggest(text, requestId(input)));
        });
    }

    @PostMapping(path = "/send", consumes = "application/json")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult send(@RequestBody Map<String,Object> input, HttpServletResponse response) {
        return call(response, member -> {
            if (!input.keySet().equals(Set.of("teamId", "conversationId", "phraseId", "requestId"))
                    || !(input.get("phraseId") instanceof String phrase)) throw invalid();
            return Map.of("messageId", im.sendStudioCrewPhrase(member, positive(input.get("teamId")),
                    positive(input.get("conversationId")), phrase, requestId(input)));
        });
    }

    private static long positive(Object value) {
        if (!(value instanceof Integer || value instanceof Long) || ((Number) value).longValue() <= 0) throw invalid();
        return ((Number) value).longValue();
    }

    private static UUID requestId(Map<String,Object> input) {
        if (!(input.get("requestId") instanceof String s)
                || !s.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw invalid();
        return UUID.fromString(s);
    }

    private static ServiceException invalid() { return new ServiceException("请核对短句及请求参数", 400); }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(action.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 403 : e.getCode(), e.getMessage());
        }
    }
}
