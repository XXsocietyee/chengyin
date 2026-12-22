package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.PlayRunFeedbackService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.page.TableDataInfo;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** r17-L16 §7 完局问题反馈后台只读列表(play_run_feedback),按主题 / 内容修订过滤。 */
@RestController
@RequestMapping("/business/playFeedback")
public class PlayFeedbackAdminController extends BaseController {

    @Autowired
    private PlayRunFeedbackService playRunFeedbackService;

    @PreAuthorize("@ss.hasPermi('business:playFeedback:list')")
    @GetMapping("/list")
    public TableDataInfo list(@RequestParam(value = "topicId", required = false) Long topicId,
                              @RequestParam(value = "contentRevisionId", required = false) Long contentRevisionId,
                              @RequestParam(value = "category", required = false) String category) {
        startPage();
        List<Map<String, Object>> list = playRunFeedbackService.adminList(topicId, contentRevisionId, category);
        return getDataTable(list);
    }
}
