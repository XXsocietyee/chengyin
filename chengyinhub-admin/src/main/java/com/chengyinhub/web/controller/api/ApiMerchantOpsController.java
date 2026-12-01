package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.IMerchantPrerequisiteService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 2026-12-01 F2 P1:原匿名 GET /public-detail 会把门店手机号、外链网址明文返回给任何人(可按 merchantId 遍历),
 * 且小程序 / 后台 / App 均无调用方,已删除。对外的商家公开资料只走 /api/merchant/public-home(已去手机号)。
 */
@RestController
@RequestMapping("/api/merchant/ops")
public class ApiMerchantOpsController extends BaseController {
    private final IMerchantPrerequisiteService prerequisiteService;

    public ApiMerchantOpsController(IMerchantPrerequisiteService prerequisiteService) {
        this.prerequisiteService = prerequisiteService;
    }

    @GetMapping("/prerequisites")
    public AjaxResult prerequisites() {
        try {
            return success(prerequisiteService.calculate(getAppUserId()));
        } catch (ServiceException e) {
            return new AjaxResult(e.getCode() == null ? 500 : e.getCode(), e.getMessage());
        }
    }
}
