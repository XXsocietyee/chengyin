package com.chengyinhub.web.controller.api;

import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.service.play.OwnedPlayManifestApplication;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.function.Supplier;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 业主 12-19 #39:小程序买过的主题/活动在 App 全量可玩 —— 只读清单(报名、票、主题、全部节点任务类型与配置)。 */
@Tag(name = "已购内容清单(App)")
@RestController
@RequestMapping("/api/play")
public class ApiOwnedPlayController extends BaseController {
    private final OwnedPlayManifestApplication application;

    public ApiOwnedPlayController(OwnedPlayManifestApplication application) { this.application = application; }

    @Operation(summary = "我名下全部可玩票(不分购买渠道)+ 任务类型摘要")
    @RateLimiter(time = 10, count = 30, limitType = LimitType.MEMBER)
    @GetMapping("/owned")
    public AjaxResult owned() {
        return call(() -> success(application.owned(principal())));
    }

    @Operation(summary = "单张票的完整清单:报名、票、主题/活动、每个节点的任务类型与去敏配置")
    @RateLimiter(time = 10, count = 60, limitType = LimitType.MEMBER)
    @GetMapping("/owned-manifest")
    public AjaxResult manifest(@RequestParam("registrationId") Long registrationId) {
        return call(() -> success(application.manifest(principal(), registrationId)));
    }

    private Long principal() {
        Long id;
        try { id = getAppUserId(); } catch (Exception e) { id = null; }
        if (id == null || id <= 0) throw new ServiceException("请先登录", 401);
        return id;
    }

    private static AjaxResult call(Supplier<AjaxResult> action) {
        try {
            return action.get();
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
