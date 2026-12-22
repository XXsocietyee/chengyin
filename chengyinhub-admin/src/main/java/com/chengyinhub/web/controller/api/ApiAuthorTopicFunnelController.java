package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.author.AuthorTopicFunnelService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** r17-L16 §5 作者节点漏斗:只有路线作者本人;只出聚合计数,不出玩家身份。 */
@RestController
@Tag(name = "作者:节点漏斗")
@RequestMapping("/api/author/topic")
public class ApiAuthorTopicFunnelController extends BaseController {

    private final AuthorTopicFunnelService funnels;

    public ApiAuthorTopicFunnelController(AuthorTopicFunnelService funnels) {
        this.funnels = funnels;
    }

    @Operation(summary = "我的路线节点漏斗(到达/通过/提示/流失)")
    @GetMapping("/{topicId}/funnel")
    public AjaxResult funnel(@PathVariable("topicId") Long topicId) {
        Long memberId;
        try {
            memberId = getAppUserId();
        } catch (Exception anonymous) {
            memberId = null;
        }
        if (memberId == null || memberId <= 0) return AjaxResult.error(401, "请先登录");
        try {
            return AjaxResult.success(funnels.funnel(memberId, topicId));
        } catch (ServiceException refused) {
            if (AuthorTopicFunnelService.NOT_AUTHOR.equals(refused.getMessage())) {
                return AjaxResult.error(AuthorTopicFunnelService.NOT_AUTHOR);
            }
            return AjaxResult.error(refused.getCode() == null ? 400 : refused.getCode(), refused.getMessage());
        }
    }
}
