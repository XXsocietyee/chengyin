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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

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
    /** iOS SupportTicketReadReader 认这个 409 文案为「读取能力已收回」。 */
    static final String CAPABILITY_OFF = "CS_CAPABILITY_NOT_ENABLED";
    private static final Pattern TICKET_NO = Pattern.compile("^[A-Za-z0-9_-]{3,32}$");

    @Operation(summary = "我的工单列表(只读,本人)")
    @PostMapping(value = "/tickets/list", consumes = "application/json")
    public AjaxResult myTickets(@RequestBody(required = false) Map<String, Object> body) {
        Long memberId = signedInMember();
        if (memberId == null) {
            return AjaxResult.error(401, "请先登录");
        }
        if (!supportTicketService.ticketReadEnabled()) {
            return AjaxResult.error(409, CAPABILITY_OFF);
        }
        Long cursor = nonNegative(body, "cursor");
        if (cursor == null) {
            return AjaxResult.error(400, "分页游标不合法");
        }
        return success(supportTicketService.listOwnTickets(memberId, cursor));
    }

    @Operation(summary = "我的工单详情与时间线(只读,本人)")
    @PostMapping(value = "/tickets/detail", consumes = "application/json")
    public AjaxResult myTicketDetail(@RequestBody(required = false) Map<String, Object> body) {
        Long memberId = signedInMember();
        if (memberId == null) {
            return AjaxResult.error(401, "请先登录");
        }
        if (!supportTicketService.ticketReadEnabled()) {
            return AjaxResult.error(409, CAPABILITY_OFF);
        }
        Object no = body == null ? null : body.get("ticket_no");
        Long cursor = nonNegative(body, "cursor");
        Long eventCursor = body != null && body.containsKey("event_cursor") ? nonNegative(body, "event_cursor") : null;
        if (!(no instanceof String) || !TICKET_NO.matcher((String) no).matches() || cursor == null
                || (body.containsKey("event_cursor") && (eventCursor == null || cursor != 0))) {
            return AjaxResult.error(400, "请求参数不合法");
        }
        Map<String, Object> detail = supportTicketService.ownTicketDetail(memberId, (String) no, cursor, eventCursor);
        if (detail == null) {
            return AjaxResult.error(404, "工单不存在");
        }
        return success(detail);
    }

    private Long signedInMember() {
        try {
            Long uid = getAppUserId();
            return uid != null && uid > 0 ? uid : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** JSON 整数(不接受小数、布尔、字符串);缺省或非法为 null。 */
    static Long nonNegative(Map<String, Object> body, String key) {
        Object v = body == null ? null : body.get(key);
        if (v instanceof Integer || v instanceof Long) {
            long n = ((Number) v).longValue();
            return n >= 0 ? n : null;
        }
        return null;
    }
}
