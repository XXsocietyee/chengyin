package com.chengyinhub.web.controller.api;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.IClubEventRsvpService;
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
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * be-clubs 俱乐部活动回复 / 分享落地页 / 照片墙(合同见 docs/api/club-loop-rsvp.md)。
 * 只做取参与身份,规则全在 IClubEventRsvpService;功能闸 feature.flag.clubRsvp 关时一律 404。
 */
@RestController
@Tag(name = "俱乐部活动回复")
@RequestMapping("/api/club/event")
public class ApiClubEventRsvpController extends BaseController {

    private final IClubEventRsvpService service;

    public ApiClubEventRsvpController(IClubEventRsvpService service) {
        this.service = service;
    }

    @Operation(summary = "回复活动：GOING / INTERESTED / CANT(意向，不占名额)")
    @PostMapping("/rsvp")
    public AjaxResult rsvp(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.rsvp(viewer, longOf(body, "activityId"), str(body, "response"), str(body, "shareToken")));
    }

    @Operation(summary = "活动回复概况：我的回复、三类人数、最多 8 个「我去」头像")
    @PostMapping("/rsvp/summary")
    public AjaxResult summary(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.summary(viewer, longOf(body, "activityId"), str(body, "shareToken")));
    }

    @Operation(summary = "来宾名单(回复过的人或主理人可见)")
    @PostMapping("/rsvp/guests")
    public AjaxResult guests(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.guests(viewer, longOf(body, "activityId"), str(body, "response"), longOf(body, "beforeId")));
    }

    @Operation(summary = "取得(或换新)我的分享链接；分享没有任何奖励")
    @PostMapping("/share-link")
    public AjaxResult shareLink(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        boolean rotate = body != null && Boolean.TRUE.equals(Convert.toBool(body.get("rotate"), false));
        return success(service.shareLink(viewer, longOf(body, "activityId"), rotate));
    }

    @Operation(summary = "分享链接落地页(免登录)：封面、俱乐部、时间、地点、人数、最多 8 个头像")
    @Anonymous
    @RateLimiter(key = "club_event_invite:", time = 60, count = 60, limitType = LimitType.IP)
    @GetMapping("/invite/{token}")
    public AjaxResult invite(@PathVariable("token") String token) {
        return success(service.invite(token));
    }

    @Operation(summary = "经分享链接免登录回复(称呼 + 手机号或邮箱)；开关 feature.flag.clubGuestReply 关时 409 GUEST_REPLY_OFF")
    @Anonymous
    @RateLimiter(key = "club_event_guest_rsvp:", time = 60, count = 10, limitType = LimitType.IP)
    @PostMapping("/invite/{token}/rsvp")
    public AjaxResult guestRsvp(@PathVariable("token") String token, HttpServletRequest request) {
        // 先判开关，再读请求体：开关关着时称呼和联系方式不进入任何处理
        service.requireGuestReplyOpen();
        Map<String, Object> body = readBody(request);
        return success(service.guestRsvp(token, str(body, "response"), str(body, "name"),
                str(body, "contactType"), str(body, "contact")));
    }

    /** 来宾回复的请求体很小(称呼 + 联系方式);超过 GUEST_BODY_LIMIT 直接拒绝。 */
    static final int GUEST_BODY_LIMIT = 4096;

    static Map<String, Object> readBody(HttpServletRequest request) {
        byte[] raw;
        try (InputStream in = request.getInputStream()) {
            raw = in.readNBytes(GUEST_BODY_LIMIT + 1);
        } catch (IOException e) {
            throw badBody();
        }
        if (raw.length > GUEST_BODY_LIMIT) throw badBody();
        if (raw.length == 0) return null;
        try {
            return JSON.parseObject(new String(raw, StandardCharsets.UTF_8));
        } catch (RuntimeException e) {
            throw badBody();
        }
    }

    private static ServiceException badBody() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reason", "BODY_INVALID");
        return new ServiceException("请求内容无效", HttpStatus.BAD_REQUEST).setData(data);
    }

    @Operation(summary = "照片墙(来过的人和俱乐部成员可见，只出审核通过的照片)")
    @PostMapping("/photos")
    public AjaxResult photos(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.photos(viewer, longOf(body, "activityId"), longOf(body, "beforeId")));
    }

    @Operation(summary = "往照片墙放一张本人已上传的图片(media asset)")
    @PostMapping("/photos/add")
    public AjaxResult addPhoto(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.addPhoto(viewer, longOf(body, "activityId"), longOf(body, "mediaAssetId")));
    }

    @Operation(summary = "删除本人照片 / 主理人隐藏照片")
    @PostMapping("/photos/remove")
    public AjaxResult removePhoto(@RequestBody(required = false) Map<String, Object> body) {
        Long viewer = viewer();
        if (viewer == null) return loginRequired();
        return success(service.removePhoto(viewer, longOf(body, "photoId")));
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

    private static String str(Map<String, Object> body, String key) {
        Object v = body == null ? null : body.get(key);
        return v == null ? null : String.valueOf(v);
    }
}
