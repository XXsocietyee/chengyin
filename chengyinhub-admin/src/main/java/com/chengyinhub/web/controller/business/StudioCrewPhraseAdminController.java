package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.service.support.StudioCrewPhraseService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.BusinessType;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletResponse;
import java.util.function.Function;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/business/studio/crew-phrases")
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioCrewPhraseAdminController extends BaseController {
    private static final String READ = "principal instanceof T(com.chengyinhub.common.core.domain.model.LoginUser)"
            + " and @ss.hasPermi('business:audit:list')";
    private static final String WRITE = READ + " and @ss.hasPermi('business:audit:review')";
    private final StudioCrewPhraseService phrases;

    public StudioCrewPhraseAdminController(StudioCrewPhraseService phrases) { this.phrases = phrases; }

    @PreAuthorize(READ)
    @GetMapping("/queue")
    public AjaxResult queue(@RequestParam(value = "status", defaultValue = "PENDING") String status,
                            @RequestParam(value = "beforeId", required = false) Long beforeId,
                            HttpServletResponse response) {
        return call(response, reviewer -> phrases.queue(reviewer, status, beforeId));
    }

    @PreAuthorize(WRITE)
    @Log(title = "试玩队短句复核", businessType = BusinessType.UPDATE, isSaveRequestData = false, isSaveResponseData = false)
    @PostMapping(path = "/decide", consumes = "application/json")
    public AjaxResult decide(@RequestBody StudioCrewPhraseService.Decision decision, HttpServletResponse response) {
        return call(response, reviewer -> phrases.decide(reviewer, decision));
    }

    private AjaxResult call(HttpServletResponse response, Function<Long,?> action) {
        response.setHeader("Cache-Control", "private, no-store");
        try {
            return success(action.apply(getUserId()));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
