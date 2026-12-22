package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.album.MeetupAlbumException;
import com.chengyinhub.business.service.album.MeetupAlbumFeatureGate;
import com.chengyinhub.business.service.album.MeetupAlbumFiles;
import com.chengyinhub.business.service.album.MeetupAlbumService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 活动相册 App 接口(合同:docs/api/meetup-album.md)。控制器只做开关、登录与参数解析,规则全在 MeetupAlbumService。
 * 待 #453 年龄规则合入后应加年龄检查的路由:/upload、/list、/share/create、/share/open。
 */
@RestController
@Tag(name = "活动相册")
@RequestMapping("/api/meetup/album")
public class ApiMeetupAlbumController extends BaseController {

    @Autowired
    private MeetupAlbumService albumService;

    @Autowired
    private MeetupAlbumFeatureGate featureGate;

    @Autowired
    private MeetupAlbumUploadPipeline uploadPipeline;

    @Autowired
    private MeetupAlbumFiles albumFiles;

    @Operation(summary = "相册照片列表(分页)")
    @PostMapping("/list")
    public AjaxResult list(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.list(member, id(body, "activityId"),
                integer(body, "pageNum", 1), integer(body, "pageSize", 20)));
    }

    @Operation(summary = "上传照片(服务端去元数据、内容检查通过后才保存)")
    @PostMapping("/upload")
    // 与 /api/common/uploadOSS 同口径按会员限频:每张图都要解码重编码并等内容检查,不限频单个客户端就能占满线程与存储
    @RateLimiter(time = 60, count = 30, limitType = LimitType.MEMBER)
    public AjaxResult upload(@RequestParam(value = "file", required = false) MultipartFile file,
                             @RequestParam(value = "activityId", required = false) String activityId,
                             @RequestParam(value = "nodeId", required = false) String nodeId) {
        return call(member -> {
            Long activity = parseId(activityId, true);
            Long node = parseId(nodeId, false);
            albumService.checkUpload(member, activity, node);
            MeetupAlbumUploadPipeline.Stored stored = uploadPipeline.process(file, member);
            try {
                return albumService.createPhoto(member, activity, node, stored.objectKey(), stored.contentType(),
                        stored.byteSize(), stored.width(), stored.height());
            } catch (RuntimeException e) {
                try {
                    albumFiles.delete(stored.objectKey());
                } catch (RuntimeException ignored) {
                    // 存了却没落库:对象没有任何行指向它,私有且不可达;删除失败只能留待存储侧清理。
                }
                throw e;
            }
        });
    }

    @Operation(summary = "删除照片(拍摄者或主办方)")
    @PostMapping("/delete")
    public AjaxResult delete(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.delete(member, id(body, "photoId")));
    }

    @Operation(summary = "请求下架(立即对所有人隐藏,等客服裁决)")
    @PostMapping("/takedown")
    public AjaxResult takedown(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.takedown(member, id(body, "photoId")));
    }

    @Operation(summary = "对被隐藏的照片申诉(每张一次)")
    @PostMapping("/appeal")
    public AjaxResult appeal(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.appeal(member, id(body, "photoId"), text(body, "text")));
    }

    @Operation(summary = "我被隐藏的照片与处理结果")
    @PostMapping("/mine")
    public AjaxResult mine(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.mine(member, integer(body, "pageNum", 1), integer(body, "pageSize", 20)));
    }

    @Operation(summary = "主办方创建分享链接")
    @PostMapping("/share/create")
    public AjaxResult createShare(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.createShare(member, id(body, "activityId"),
                body != null && body.get("expiresInHours") != null ? integer(body, "expiresInHours", 0) : null));
    }

    @Operation(summary = "主办方撤回分享链接")
    @PostMapping("/share/revoke")
    public AjaxResult revokeShare(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.revokeShare(member, id(body, "shareId")));
    }

    @Operation(summary = "打开分享链接(只对参与者与主办方有效)")
    @PostMapping("/share/open")
    public AjaxResult openShare(@RequestBody(required = false) Map<String, Object> body) {
        return call(member -> albumService.openShare(member, text(body, "token")));
    }

    private AjaxResult call(Function<Long, Object> action) {
        if (!featureGate.on()) {
            return AjaxResult.error(404, "功能未开放").put("err", "ALBUM_FEATURE_OFF");
        }
        Long member = viewer();
        if (member == null || member <= 0) {
            return AjaxResult.error(401, "请先登录").put("err", "LOGIN_REQUIRED");
        }
        try {
            return AjaxResult.success(action.apply(member));
        } catch (MeetupAlbumException e) {
            return AjaxResult.error(e.getCode(), e.getMessage()).put("err", e.getErr());
        }
    }

    private Long viewer() {
        try {
            return getAppUserId();
        } catch (Exception unauthenticated) {
            return null;
        }
    }

    static Long id(Map<String, Object> body, String key) {
        return parseId(body == null || body.get(key) == null ? null : String.valueOf(body.get(key)), true);
    }

    static Long parseId(String raw, boolean required) {
        if (raw == null || raw.trim().isEmpty()) {
            if (required) throw new MeetupAlbumException(400, "PARAM_INVALID", "参数缺失");
            return null;
        }
        try {
            long value = Long.parseLong(raw.trim());
            if (value <= 0) throw new NumberFormatException();
            return value;
        } catch (NumberFormatException e) {
            throw new MeetupAlbumException(400, "PARAM_INVALID", "参数格式不正确");
        }
    }

    static int integer(Map<String, Object> body, String key, int fallback) {
        Object raw = body == null ? null : body.get(key);
        if (raw == null) return fallback;
        try {
            return Integer.parseInt(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new MeetupAlbumException(400, "PARAM_INVALID", "参数格式不正确");
        }
    }

    static String text(Map<String, Object> body, String key) {
        Object raw = body == null ? null : body.get(key);
        return raw == null ? null : String.valueOf(raw);
    }
}
