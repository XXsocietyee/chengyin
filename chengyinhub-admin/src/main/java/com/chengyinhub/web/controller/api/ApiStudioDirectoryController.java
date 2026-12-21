package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.support.StudioDirectoryService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/studio/directory")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class ApiStudioDirectoryController extends BaseController {
    private final StudioDirectoryService directory;

    public ApiStudioDirectoryController(StudioDirectoryService directory) {
        this.directory = directory;
    }

    @GetMapping("/signing")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult signing(HttpServletResponse response) {
        return call(response, directory::signing);
    }

    @GetMapping("/my-clips")
    @RateLimiter(time = 60, count = 12, limitType = LimitType.MEMBER)
    public AjaxResult myClips(HttpServletResponse response) {
        return call(response, directory::myClips);
    }

    @GetMapping("/clip")
    @RateLimiter(time = 60, count = 90, limitType = LimitType.MEMBER)
    public AjaxResult clip(@RequestParam Long teamId, @RequestParam UUID roomId,
                           @RequestParam int revision, @RequestParam int scene,
                           @RequestParam long offset, HttpServletResponse response) {
        return call(response, member -> directory.clip(member, teamId, roomId, revision, scene, offset));
    }

    @GetMapping("/list")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult list(@RequestParam(required = false) Long beforeId,
                            @RequestParam(defaultValue = "CN") String region, HttpServletResponse response) {
        return call(response, member -> directory.browse(member, beforeId, region));
    }

    @GetMapping("/status")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult status(@RequestParam UUID submissionId, HttpServletResponse response) {
        return call(response, member -> directory.status(member, submissionId));
    }

    @GetMapping("/history")
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult history(@RequestParam UUID submissionId, @RequestParam(required = false) Integer beforeRevision,
                              HttpServletResponse response) {
        return call(response, member -> directory.history(member, submissionId, beforeRevision));
    }

    @PostMapping(path = "/change", consumes = "application/json")
    @RateLimiter(time = 60, count = 8, limitType = LimitType.MEMBER)
    public AjaxResult change(@RequestBody StudioDirectoryService.Listing body, HttpServletResponse response) {
        return call(response, member -> directory.change(member, body));
    }

    @PostMapping(path = "/launch", consumes = "application/json")
    @RateLimiter(time = 60, count = 6, limitType = LimitType.MEMBER)
    public AjaxResult launch(@RequestBody StudioDirectoryService.Launch body, HttpServletResponse response) {
        return call(response, member -> directory.launch(member, body));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long, ?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            Long member = getAppUserId();
            if (member == null || member <= 0) return new AjaxResult(401, "请先登录");
            return success(action.apply(member));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
