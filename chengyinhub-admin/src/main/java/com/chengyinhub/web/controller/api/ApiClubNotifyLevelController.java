package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.impl.ClubNotifyDefaultService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 俱乐部默认通知级别。契约:docs/api/club-notify-level.md */
@RestController
@Tag(name = "俱乐部默认通知级别")
@RequestMapping("/api/club/settings")
public class ApiClubNotifyLevelController extends BaseController {

    @Autowired
    private ClubNotifyDefaultService notifyDefaultService;

    @Operation(summary = "读取俱乐部默认通知级别(主理人或在册成员)")
    @GetMapping("/notify-level")
    public AjaxResult read(@RequestParam(value = "clubId", required = false) String clubId) {
        Long memberId = signedInMember();
        if (memberId == null) {
            return reject(new ClubNotifyDefaultService.Rejected(401, "UNAUTHORIZED", "请先登录"), null, false);
        }
        if (!notifyDefaultService.enabled()) {
            return reject(new ClubNotifyDefaultService.Rejected(403, "FEATURE_DISABLED", "功能未开放"), null, false);
        }
        Long id = ClubNotifyDefaultService.parseClubId(clubId);
        if (id == null) {
            return reject(new ClubNotifyDefaultService.Rejected(400, "INVALID_INPUT", "请求参数不合法"), null, false);
        }
        try {
            return success(notifyDefaultService.read(memberId, id));
        } catch (ClubNotifyDefaultService.Rejected e) {
            return reject(e, null, false);
        }
    }

    @Operation(summary = "修改俱乐部默认通知级别(仅主理人,版本号 CAS,request_id 幂等)")
    @PostMapping(value = "/notify-level", consumes = "application/json")
    public AjaxResult save(@RequestBody(required = false) Map<String, Object> body) {
        Object rid = body == null ? null : body.get("request_id");
        String requestId = rid instanceof String ? (String) rid : null;
        Long memberId = signedInMember();
        if (memberId == null) {
            return reject(new ClubNotifyDefaultService.Rejected(401, "UNAUTHORIZED", "请先登录"), requestId, true);
        }
        if (!notifyDefaultService.enabled()) {
            return reject(new ClubNotifyDefaultService.Rejected(403, "FEATURE_DISABLED", "功能未开放"), requestId, true);
        }
        try {
            return success(notifyDefaultService.save(memberId, ClubNotifyDefaultService.parse(body)));
        } catch (ClubNotifyDefaultService.Rejected e) {
            return reject(e, requestId, true);
        } catch (RuntimeException e) {
            // 事务结果不确定:明确告诉客户端 outcome 未知,由它用同一 request_id 重试。
            logger.error("保存俱乐部默认通知级别异常", e);
            AjaxResult r = AjaxResult.error("保存失败，请稍后重试");
            r.put("errorCode", "UNAVAILABLE");
            r.put("outcome_known", false);
            if (requestId != null) r.put("request_id", requestId);
            return r;
        }
    }

    private Long signedInMember() {
        try {
            Long id = getAppUserId();
            return id != null && id > 0 ? id : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** 拒绝都发生在写库之前:写接口带 outcome_known=true,告诉客户端什么都没改。 */
    private static AjaxResult reject(ClubNotifyDefaultService.Rejected e, String requestId, boolean write) {
        AjaxResult r = new AjaxResult(e.getCode(), e.getMessage());
        r.put("errorCode", e.getErrorCode());
        if (write) {
            r.put("outcome_known", true);
            if (requestId != null) r.put("request_id", requestId);
        }
        return r;
    }
}
