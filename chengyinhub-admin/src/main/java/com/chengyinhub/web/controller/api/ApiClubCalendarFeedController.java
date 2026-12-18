package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IClubCalendarFeedService;
import com.chengyinhub.common.annotation.Anonymous;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * be-clubs 俱乐部日历:订阅源管理 + ICS + JSON 列表(合同见 docs/api/club-loop-calendar.md)。
 * 与 ApiClubCalendarController(/sessions 月历)共用前缀但互不改动。开关 feature.flag.clubCalendarFeed。
 */
@RestController
@Tag(name = "俱乐部日历订阅")
@RequestMapping("/api/club/calendar")
public class ApiClubCalendarFeedController extends BaseController {

    static final MediaType TEXT_CALENDAR = new MediaType("text", "calendar", StandardCharsets.UTF_8);

    private final IClubCalendarFeedService service;

    public ApiClubCalendarFeedController(IClubCalendarFeedService service) {
        this.service = service;
    }

    @Operation(summary = "订阅俱乐部日历(clubId 为空 = 我的全部俱乐部);首次或换新时返回一次性 ICS 路径")
    @PostMapping("/feed/subscribe")
    public AjaxResult subscribe(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        boolean rotate = body != null && Boolean.TRUE.equals(Convert.toBool(body.get("rotate"), false));
        return success(service.subscribe(viewer, longOf(body, "clubId"), rotate));
    }

    @Operation(summary = "我的日历订阅状态")
    @PostMapping("/feed/status")
    public AjaxResult status(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.status(viewer, longOf(body, "clubId")));
    }

    @Operation(summary = "撤销日历订阅(日历 App 下次拉取即 404)")
    @PostMapping("/feed/revoke")
    public AjaxResult revoke(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.revoke(viewer, longOf(body, "clubId")));
    }

    @Operation(summary = "ICS 订阅源(免登录,token 即凭据;webcal:// 用同一路径)")
    @Anonymous
    @RateLimiter(key = "club_calendar_feed:", time = 60, count = 120, limitType = LimitType.IP)
    @GetMapping("/feed/{file}")
    public ResponseEntity<byte[]> feed(@PathVariable("file") String file) {
        try {
            String ics = service.feed(file);
            return ResponseEntity.ok()
                    .contentType(TEXT_CALENDAR)
                    .header("Cache-Control", "private, max-age=900")
                    .header("X-Content-Type-Options", "nosniff")
                    .body(ics.getBytes(StandardCharsets.UTF_8));
        } catch (ServiceException missing) {
            // 日历 App 只认 HTTP 状态:开关关、token 无效、已撤销一律真 404,不回 200 + JSON。
            return ResponseEntity.status(404).contentType(MediaType.TEXT_PLAIN).body(new byte[0]);
        }
    }

    @Operation(summary = "俱乐部日历 JSON 列表:UPCOMING 接下来 / PAST 往期(带照片数)")
    @PostMapping("/events")
    public AjaxResult events(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        Integer limit = body == null ? null : Convert.toInt(body.get("limit"));
        Object range = body == null ? null : body.get("range");
        return success(service.events(viewer, longOf(body, "clubId"), range == null ? null : String.valueOf(range), limit));
    }

    private Long viewer() {
        try {
            Long id = getAppUserId();
            return id == null || id <= 0 ? null : id;
        } catch (Exception notLoggedIn) {
            return null;
        }
    }

    private AjaxResult loginRequired() {
        return AjaxResult.error(HttpStatus.UNAUTHORIZED, "请先登录");
    }

    private static Long longOf(Map<String, Object> body, String key) {
        return body == null ? null : Convert.toLong(body.get(key));
    }
}
