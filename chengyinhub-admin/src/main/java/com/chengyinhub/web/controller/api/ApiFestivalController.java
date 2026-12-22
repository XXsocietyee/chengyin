package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.support.festival.FestivalCalendarService;
import com.chengyinhub.common.annotation.Anonymous;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * r17-L16 §1 城市节日日历 / 节日覆盖层(只读,无需登录)。只回日历常量 / 运营配置与公开路线的城市匹配结果,
 * 不读任何玩家数据;路线只按公开口径查(未上架 / 已删 → active=null)。
 */
@Tag(name = "节日日历")
@Anonymous
@RestController
@RequestMapping("/api/festival")
public class ApiFestivalController extends BaseController {

    @Autowired
    private FestivalCalendarService festivalCalendarService;

    @Autowired
    private ICmsTopicService cmsTopicService;

    @Operation(summary = "城市节日日历:当前生效节日、即将到来的节日、圣诞是否退役")
    @RateLimiter(time = 60, count = 120, limitType = LimitType.IP)
    @GetMapping("/calendar")
    public AjaxResult calendar(@RequestParam(value = "city", required = false) String city) {
        return success(festivalCalendarService.calendarView(city));
    }

    @Operation(summary = "节日覆盖层:这条路线 / 城市当前叠加的节日与节日旁白条(不在覆盖范围 active=null)")
    @RateLimiter(time = 60, count = 120, limitType = LimitType.IP)
    @GetMapping("/overlay")
    public AjaxResult overlay(@RequestParam(value = "topicId", required = false) Long topicId,
                              @RequestParam(value = "city", required = false) String city) {
        CmsTopic topic = topicId == null || topicId <= 0 ? null : cmsTopicService.selectPublicCmsTopicById(topicId);
        return success(festivalCalendarService.overlayView(topicId, topic, city));
    }
}
