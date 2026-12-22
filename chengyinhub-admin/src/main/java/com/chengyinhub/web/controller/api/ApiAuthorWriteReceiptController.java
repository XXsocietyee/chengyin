package com.chengyinhub.web.controller.api;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;

@RestController
@RequestMapping("/api")
public class ApiAuthorWriteReceiptController extends BaseController {
    private static final String BLACKLIST_OPERATION = "IM_BLACKLIST_UNBLOCK";
    private final AuthorWriteReceiptService receipts;
    private final IImService imService;

    public ApiAuthorWriteReceiptController(AuthorWriteReceiptService receipts, IImService imService) {
        this.receipts = receipts;
        this.imService = imService;
    }

    @GetMapping("/author-write/receipt")
    public AjaxResult receipt(@RequestParam String operation, @RequestParam String requestId) {
        return success(receipts.receipt(getAppUserId(), operation, requestId));
    }

    @GetMapping("/native/blacklist/list")
    public AjaxResult blacklistPage(@RequestParam long cursor) {
        return success(imService.blacklistPage(getAppUserId(), cursor));
    }

    @GetMapping("/native/blacklist/current")
    public AjaxResult blacklistCurrent(@RequestParam("peer_id") long peer) {
        return success(imService.blacklistCurrent(getAppUserId(), peer));
    }

    @GetMapping("/native/blacklist/receipt")
    public AjaxResult blacklistReceipt(@RequestParam("peer_id") long peer, @RequestParam("expected_block_id") long expected,
                              @RequestParam("request_id") String requestId) {
        return success(blacklistReceipt(getAppUserId(), peer, expected, requestId));
    }

    @PostMapping(value = "/native/blacklist/unblock", consumes = "application/json")
    public AjaxResult unblockVersion(@RequestBody Map<String, Object> command,
                              @RequestHeader("X-Audit-Log-Reason") String reason) {
        return resolveUnblock(getAppUserId(), command, reason, false);
    }

    @PostMapping(value = "/native/blacklist/settle", consumes = "application/json")
    public AjaxResult settleUnblock(@RequestBody Map<String, Object> command,
                             @RequestHeader("X-Audit-Log-Reason") String reason) {
        return resolveUnblock(getAppUserId(), command, reason, true);
    }

    private Object blacklistReceipt(Long actor, long peer, long expected, String requestId) {
        String hash = unblockFingerprint(actor, peer, expected, requestId);
        Map<String, Object> result = receipts.receipt(actor, BLACKLIST_OPERATION, requestId);
        if ("UNKNOWN".equals(result.get("state"))) {
            return unblockResult(actor, peer, expected, requestId, hash, null);
        }
        if (!(result.get("response") instanceof AjaxResult response)
                || !(response.get("data") instanceof Map<?, ?> data) || !hash.equals(data.get("payload_hash"))) {
            throw new ServiceException("原请求号对应的内容不一致", 409);
        }
        return data;
    }

    // 原请求和结算竞争同一事务回执。先结算时只封存拒绝结果，不重试删除。
    private AjaxResult resolveUnblock(Long actor, Map<String, Object> body, String reason, boolean settle) {
        requireBlockViewer(actor);
        if (!(settle ? "SELF_CONFIRMED_SETTLE" : "SELF_CONFIRMED_UNBLOCK").equals(reason)
                || !body.keySet().equals(Set.of("peer_id", "expected_block_id", "request_id"))
                || !(body.get("request_id") instanceof String requestId)) throw invalidBlockCommand();
        long peer = blockInteger(body.get("peer_id"));
        long expected = blockInteger(body.get("expected_block_id"));
        String hash = unblockFingerprint(actor, peer, expected, requestId);
        return receipts.execute(actor, BLACKLIST_OPERATION, requestId, hash, () -> {
            String result = settle ? "FINALIZED_WITHOUT_CHANGE" : imService.unblockVersion(actor, peer, expected);
            return AjaxResult.success(unblockResult(actor, peer, expected, requestId, hash, result));
        });
    }

    private static Map<String, Object> unblockResult(long actor, long peer, long expected, String requestId,
                                                String hash, String reason) {
        Map<String, Object> result = new HashMap<>();
        result.put("viewer_id", actor);
        result.put("peer_id", peer);
        result.put("expected_block_id", expected);
        result.put("request_id", requestId);
        result.put("action", "UNBLOCK");
        result.put("payload_hash", hash);
        result.put("outcome", reason == null ? "UNKNOWN" : "UNBLOCKED".equals(reason) ? "APPLIED" : "REJECTED");
        if (reason != null) result.put("reason", reason);
        return result;
    }

    private static String unblockFingerprint(Long actor, long peer, long expected, String requestId) {
        requireBlockPeer(actor, peer);
        if (expected <= 0 || requestId == null
                || !requestId.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")) throw invalidBlockCommand();
        String text = "native-blacklist-v1\n" + peer + "\n" + expected;
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static long blockInteger(Object value) {
        if (!(value instanceof Integer || value instanceof Long)) throw invalidBlockCommand();
        return ((Number) value).longValue();
    }

    private static void requireBlockViewer(Long actor) {
        if (actor == null || actor <= 0) throw new ServiceException("请先登录", 401);
    }

    private static void requireBlockPeer(Long actor, long peer) {
        requireBlockViewer(actor);
        if (peer <= 0 || peer == actor) throw invalidBlockCommand();
    }

    private static ServiceException invalidBlockCommand() {
        return new ServiceException("黑名单请求参数无效", 400);
    }
}
