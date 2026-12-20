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
import java.util.function.Supplier;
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
    public AjaxResult start(@RequestParam Long teamId, @RequestParam UUID requestId, HttpServletRequest request) {
        if (request.getContentLengthLong() > StudioPreviewService.MAX_BYTES) return new AjaxResult(413, "剧本过大");
        try {
            byte[] bytes = request.getInputStream().readNBytes(StudioPreviewService.MAX_BYTES + 1);
            if (bytes.length > StudioPreviewService.MAX_BYTES) return new AjaxResult(413, "剧本过大");
            return invoke(() -> games.start(getAppUserId(), teamId, requestId, bytes));
        } catch (IOException e) {
            return new AjaxResult(400, "剧本读取失败");
        }
    }

    @GetMapping("/state")
    @RateLimiter(time = 60, count = 60, limitType = LimitType.MEMBER)
    public AjaxResult state(@RequestParam Long teamId) {
        return invoke(() -> games.state(getAppUserId(), teamId));
    }

    @PostMapping(path = "/answer", consumes = "application/json")
    @RateLimiter(time = 60, count = 45, limitType = LimitType.MEMBER)
    public AjaxResult answer(@RequestBody StudioChannelService.Answer input) {
        return invoke(() -> games.answer(getAppUserId(), input));
    }

    private AjaxResult invoke(Supplier<StudioChannelService.View> call) {
        try {
            return success(call.get());
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
