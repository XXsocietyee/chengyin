package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.utils.ip.TrustedProxyIpResolver;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@Tag(name = "官网客服与投诉举报")
@RestController
@RequestMapping("/api/support")
public class ApiSupportController extends BaseController {

    @Autowired
    private ICmsSupportTicketService supportTicketService;

    @Operation(summary = "提交客服/投诉/举报工单")
    // r17-L22:游玩页「遇到问题 → 联系客服」接上这个接口后多了一个调用方;匿名也能写,按 IP 限流。
    @RateLimiter(time = 60, count = 10, limitType = LimitType.IP)
    @PostMapping("/ticket")
    public AjaxResult submitTicket(String type, String contact, String orderId, String content,
                                   HttpServletRequest request) {
        Long memberId = 0L;
        try {
            Long uid = getAppUserId();
            if (uid != null && uid > 0) {
                memberId = uid;
            }
        } catch (Exception ignored) {
            // 匿名访客允许提交投诉/举报工单
        }
        try {
            String ip = TrustedProxyIpResolver.resolve(request);
            CmsSupportTicket saved = supportTicketService.createTicket(memberId, type, contact, orderId, content, ip);
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("ticketNo", saved.getTicketNo());
            return AjaxResult.success("工单提交成功", data);
        } catch (IllegalArgumentException e) {
            return error(e.getMessage());
        }
    }
}
