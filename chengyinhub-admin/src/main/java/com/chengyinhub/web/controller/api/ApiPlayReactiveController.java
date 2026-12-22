package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.IReactiveLineService;
import com.chengyinhub.business.service.support.reactive.ReactiveLineRequest;
import com.chengyinhub.business.service.support.reactive.ReactiveVocabulary;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * L13 反应式内容系统(#17)的客户端出口:只开放非判定类触发点(ARRIVE / NAV_PROGRESS / IDLE / RUN_END /
 * RETURN_HOME / SHARE)。KIT_PASS / KIT_FAIL / HINT_REQUEST 只能由服务端判定 / 提示结算后在同一次 CAS 里取,这里一律拒。
 *
 * <p>事实全部由服务端从本人当前局取;客户端只说触发点、出口与节点。写:只写本人本局 state 的 memory.*(CAS,
 * 归属 = member_id 条件),没命中返回 {@code reactiveLine: null},客户端保持原文案。
 */
@RestController
@RequestMapping("/api/play/reactive")
public class ApiPlayReactiveController extends BaseController {

    @Autowired
    private IReactiveLineService reactiveLineService;
    @Autowired
    private ICmsActivityService cmsActivityService;

    @Operation(summary = "反应式台词:按本局事实选一句")
    @RateLimiter(time = 10, count = 60, limitType = LimitType.MEMBER)
    @PostMapping("/line")
    public AjaxResult line(Long activityId, Long topicId, Long nodeId, String concept, String channel) {
        Long memberId = currentMemberId();
        if (memberId <= 0) return error("请先登录");
        if (concept == null || !ReactiveVocabulary.CLIENT_CONCEPTS.contains(concept)) return error("不支持的触发点");
        if (channel == null || !ReactiveVocabulary.CHANNELS.contains(channel)) return error("不支持的出口");
        Long scopedActivity = 0L;
        Long scopedTopic = topicId;
        if (activityId != null && activityId > 0L) {
            CmsActivity activity = cmsActivityService.selectCmsActivityById(activityId);
            if (activity == null || activity.getTopicId() == null) return error("活动或主题不存在");
            if (topicId != null && topicId > 0L && !topicId.equals(activity.getTopicId())) return error("参数有误");
            scopedActivity = activityId;
            scopedTopic = activity.getTopicId();
        }
        if (scopedTopic == null || scopedTopic <= 0L) return error("参数有误");
        if (nodeId != null && nodeId <= 0L) return error("参数有误");
        Map<String, Object> data = new LinkedHashMap<String, Object>();
        data.put("reactiveLine", reactiveLineService.query(
                ReactiveLineRequest.of(memberId, scopedActivity, scopedTopic, concept, channel).node(nodeId)));
        return success(data);
    }

    private Long currentMemberId() {
        try {
            Long id = getAppUserId();
            return id == null ? 0L : id;
        } catch (Exception e) {
            return 0L;
        }
    }
}
