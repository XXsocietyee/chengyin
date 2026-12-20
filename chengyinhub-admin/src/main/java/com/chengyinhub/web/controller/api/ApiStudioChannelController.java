package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioChannelService;
import com.chengyinhub.business.service.support.StudioPreviewService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.UUID;
import java.util.function.Function;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/channel")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioChannelController extends BaseController {
    private final StudioChannelService games;
    public ApiStudioChannelController(StudioChannelService games) { this.games = games; }

    @PostMapping(path = "/start", consumes = "application/vnd.chein.studio+json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult start(@RequestParam Long teamId, @RequestParam UUID requestId, HttpServletRequest request,
                            HttpServletResponse response) {
        return invoke(response, member -> {
            int limit = StudioPreviewService.MAX_BYTES;
            if (request.getContentLengthLong() > limit) throw new ServiceException("剧本过大", 413);
            try {
                byte[] bytes = request.getInputStream().readNBytes(limit + 1);
                if (bytes.length > limit) throw new ServiceException("剧本过大", 413);
                return games.start(member, teamId, requestId, bytes);
            } catch (IOException e) {
                throw new ServiceException("剧本读取失败", 400);
            }
        });
    }

    @GetMapping("/state")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult state(@RequestParam Long teamId, HttpServletResponse response) {
        return invoke(response, member -> games.state(member, teamId));
    }

    @PostMapping(path = "/answer", consumes = "application/json")
    @RateLimiter(time = 60, count = 45, limitType = LimitType.MEMBER)
    public AjaxResult answer(@RequestBody StudioChannelService.Answer input, HttpServletResponse response) {
        return invoke(response, member -> games.answer(member, input));
    }

    @PostMapping(path = "/signal", consumes = "application/json")
    @RateLimiter(time = 60, count = 18, limitType = LimitType.MEMBER)
    public AjaxResult signal(@RequestBody StudioChannelService.Signal input, HttpServletResponse response) {
        return invoke(response, member -> games.signal(member, input));
    }

    @PostMapping(path = "/mute", consumes = "application/json")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult mute(@RequestBody StudioChannelService.Mute input, HttpServletResponse response) {
        return invoke(response, member -> games.mute(member, input));
    }

    private AjaxResult invoke(HttpServletResponse response, Function<Long, StudioChannelService.View> call) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(call.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
