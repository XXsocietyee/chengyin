package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IPlayEncounterService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 玩法 Beat(Encounter)只读解析:这一拍演什么。
 *
 * <p>只读接口,不写任何表;答案类字段(题目答案、正确选项、answerReveal)绝不出现在响应里。
 * 与 {@code ApiPlayProgressController} 分开,避免两条产品线互相踩。
 */
@RestController
@RequestMapping("/api/play")
public class ApiPlayEncounterController extends BaseController {

    @Autowired
    private IPlayEncounterService playEncounterService;

    @Operation(summary = "玩法 Beat 只读解析")
    @GetMapping("/encounter")
    public AjaxResult encounter(Long topicId, Long activityId, Long nodeId, Integer social) {
        Long memberId = currentMemberId();
        if (memberId <= 0) return error("请先登录");
        if (topicId == null || topicId <= 0L || nodeId == null || nodeId <= 0L) return error("参数有误");
        try {
            // r17 L15:social=1 = 客户端会画组队社交层(一人多块互补线索 / 集合点);缺省走原形状
            return success(playEncounterService.resolve(memberId, topicId, activityId, nodeId,
                    social != null && social.intValue() == 1));
        } catch (ServiceException | IllegalArgumentException e) {
            return error(e.getMessage());
        }
    }

    /** 老调用形状(不带 social),等同 social 缺省。 */
    public AjaxResult encounter(Long topicId, Long activityId, Long nodeId) {
        return encounter(topicId, activityId, nodeId, null);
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
