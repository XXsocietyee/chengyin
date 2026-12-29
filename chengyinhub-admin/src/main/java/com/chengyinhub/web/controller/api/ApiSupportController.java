package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.common.annotation.RateLimiter;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.enums.LimitType;
import com.chengyinhub.common.utils.ip.TrustedProxyIpResolver;
import com.chengyinhub.framework.web.idempotency.IdempotencyStore;
import com.chengyinhub.framework.web.idempotency.RedisIdempotencyStore;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.data.redis.core.StringRedisTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@Tag(name = "官网客服与投诉举报")
@RestController
@RequestMapping("/api/support")
public class ApiSupportController extends BaseController {

    @Autowired
    private ICmsSupportTicketService supportTicketService;

    private IdempotencyStore ticketClaims;

    @Autowired
    void ticketStore(StringRedisTemplate redis) {
        ticketClaims = new RedisIdempotencyStore(redis);
    }

    // 匿名提交按来源和联系方式区分，会员换网络也认同一笔。键中不放联系方式、订单或正文原文。
    private static String ticketKey(Long member, String ip, String type, String contact, String order, String content) {
        try {
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            for (String field : new String[]{member.toString(), member == 0 ? ip : "",
                    type == null ? "" : type.toLowerCase(Locale.ROOT), contact, order, content}) {
                byte[] bytes = (field == null ? "" : field.trim()).getBytes(StandardCharsets.UTF_8);
                hash.update(java.nio.ByteBuffer.allocate(4).putInt(bytes.length).array());
                hash.update(bytes);
            }
            return "support:posting:" + HexFormat.of().formatHex(hash.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    @Operation(summary = "提交客服/投诉/举报工单")
    // r17-L22:游玩页「遇到问题 → 联系客服」接上这个接口后多了一个调用方;匿名也能写,按 IP 限流。
    @RateLimiter(time = 60, count = 5, limitType = LimitType.IP)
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
        String ip = TrustedProxyIpResolver.resolve(request);
        String key = ticketKey(memberId, ip, type, contact, orderId, content);
        String claim = UUID.randomUUID().toString();
        // 只挡正在提交的同一笔。正常退出立即释放，进程中断才靠租期回收。
        if (ticketClaims.putIfAbsent(key, claim, Duration.ofMinutes(2)) != null) {
            return AjaxResult.error(409, "该工单正在提交");
        }
        try {
            CmsSupportTicket saved = supportTicketService.createTicket(memberId, type, contact, orderId, content, ip);
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("ticketNo", saved.getTicketNo());
            return AjaxResult.success("工单提交成功", data);
        } catch (IllegalArgumentException e) {
            return error(e.getMessage());
        } finally {
            try {
                ticketClaims.removeIfEquals(key, claim);
            } catch (RuntimeException ex) {
                logger.warn("工单占位未能立即释放，等待自动过期");
            }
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
