package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.service.album.MeetupAlbumException;
import com.chengyinhub.business.service.album.MeetupAlbumFeatureGate;
import com.chengyinhub.business.service.album.MeetupAlbumService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import com.chengyinhub.common.enums.BusinessType;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 客服处理活动相册下架请求。主办方没有任何恢复入口;每次裁决写 business_audit_event。 */
@RestController
@RequestMapping("/business/meetup/album")
public class MeetupAlbumSupportController extends BaseController {
    private final MeetupAlbumService service;
    private final MeetupAlbumFeatureGate featureGate;

    public MeetupAlbumSupportController(MeetupAlbumService service, MeetupAlbumFeatureGate featureGate) {
        this.service = service;
        this.featureGate = featureGate;
    }

    @PreAuthorize("@ss.hasPermi('business:meetupAlbum:list')")
    @GetMapping("/takedowns")
    public Object takedowns(@RequestParam(required = false) String status,
                            @RequestParam(required = false, defaultValue = "1") int pageNum,
                            @RequestParam(required = false, defaultValue = "20") int pageSize) {
        if (!featureGate.on()) return off();
        boolean decided = "DECIDED".equals(status);
        int size = Math.max(1, Math.min(pageSize, 100));
        int offset = (Math.max(1, pageNum) - 1) * size;
        List<Map<String, Object>> rows = new ArrayList<>();
        for (MeetupAlbumPhoto p : service.supportQueue(decided, offset, size)) {
            rows.add(MeetupAlbumService.supportRow(p));
        }
        TableDataInfo table = new TableDataInfo(rows, service.supportQueueCount(decided));
        table.setCode(HttpStatus.SUCCESS);
        table.setMsg("查询成功");
        return table;
    }

    @PreAuthorize("@ss.hasPermi('business:meetupAlbum:list')")
    @GetMapping("/photos/{photoId}")
    public AjaxResult photo(@PathVariable Long photoId) {
        if (!featureGate.on()) return off();
        try {
            return success(service.supportPhoto(photoId));
        } catch (MeetupAlbumException e) {
            return AjaxResult.error(e.getCode(), e.getMessage()).put("err", e.getErr());
        }
    }

    @PreAuthorize("@ss.hasPermi('business:meetupAlbum:review')")
    @Log(title = "活动相册下架裁决", businessType = BusinessType.UPDATE)
    @PostMapping("/photos/{photoId}/decision")
    public AjaxResult decide(@PathVariable Long photoId, @RequestBody(required = false) Map<String, Object> body) {
        if (!featureGate.on()) return off();
        try {
            String decision = body == null || body.get("decision") == null ? null : String.valueOf(body.get("decision"));
            String reason = body == null || body.get("reason") == null ? null : String.valueOf(body.get("reason"));
            return success(service.decide(photoId, decision, reason, getUserId(), getUsername()));
        } catch (MeetupAlbumException e) {
            return AjaxResult.error(e.getCode(), e.getMessage()).put("err", e.getErr());
        }
    }

    private static AjaxResult off() {
        return AjaxResult.error(404, "功能未开放").put("err", "ALBUM_FEATURE_OFF");
    }
}
