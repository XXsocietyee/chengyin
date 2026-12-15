package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.ImBlock;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class NativeBlacklistService {
    private static final String OPERATION = "IM_BLACKLIST_UNBLOCK";
    private static final int PAGE_SIZE = 50;
    private final ImBlockMapper blocks;
    private final AuthorWriteReceiptService receipts;

    public NativeBlacklistService(ImBlockMapper blocks, AuthorWriteReceiptService receipts) {
        this.blocks = blocks;
        this.receipts = receipts;
    }

    public Map<String, Object> list(Long actor, long cursor) {
        requireViewer(actor);
        if (cursor < 0) throw invalid();
        List<Map<String, Object>> rows = blocks.selectOwnedPage(actor, cursor, PAGE_SIZE + 1);
        boolean more = rows.size() > PAGE_SIZE;
        Map<String, Object> page = new HashMap<>();
        page.put("viewer_id", actor);
        page.put("items", more ? rows.subList(0, PAGE_SIZE) : rows);
        page.put("has_more", more);
        if (more) page.put("next_cursor", rows.get(PAGE_SIZE - 1).get("block_id"));
        page.put("write_enabled", true);
        return page;
    }

    public Map<String, Object> current(Long actor, long peer) {
        requirePeer(actor, peer);
        ImBlock row = blocks.selectOne(actor, peer);
        Map<String, Object> result = new HashMap<>();
        result.put("viewer_id", actor);
        result.put("peer_id", peer);
        result.put("blocked", row != null);
        if (row != null) result.put("block_id", row.getId());
        return result;
    }

    public Object receipt(Long actor, long peer, long expected, String requestId) {
        String hash = fingerprint(actor, peer, expected, requestId);
        Map<String, Object> result = receipts.receipt(actor, OPERATION, requestId);
        if ("UNKNOWN".equals(result.get("state"))) {
            return outcome(actor, peer, expected, requestId, hash, null);
        }
        if (!(result.get("response") instanceof AjaxResult response)
                || !(response.get("data") instanceof Map<?, ?> data) || !hash.equals(data.get("payload_hash"))) {
            throw new ServiceException("原请求号对应的内容不一致", 409);
        }
        return data;
    }

    // 原请求和结算竞争同一事务回执。先结算时只封存拒绝结果，不重试删除。
    public AjaxResult resolve(Long actor, Map<String, Object> body, String reason, boolean settle) {
        requireViewer(actor);
        if (!(settle ? "SELF_CONFIRMED_SETTLE" : "SELF_CONFIRMED_UNBLOCK").equals(reason)
                || !body.keySet().equals(Set.of("peer_id", "expected_block_id", "request_id"))
                || !(body.get("request_id") instanceof String requestId)) throw invalid();
        long peer = integer(body.get("peer_id"));
        long expected = integer(body.get("expected_block_id"));
        String hash = fingerprint(actor, peer, expected, requestId);
        return receipts.execute(actor, OPERATION, requestId, hash, () -> {
            String result;
            if (settle) result = "FINALIZED_WITHOUT_CHANGE";
            else if (blocks.deleteOwnedVersion(actor, peer, expected) == 1) result = "UNBLOCKED";
            else result = blocks.selectOne(actor, peer) == null ? "BLOCK_ABSENT" : "BLOCK_CHANGED";
            return AjaxResult.success(outcome(actor, peer, expected, requestId, hash, result));
        });
    }

    private static Map<String, Object> outcome(long actor, long peer, long expected, String requestId,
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

    private static String fingerprint(Long actor, long peer, long expected, String requestId) {
        requirePeer(actor, peer);
        if (expected <= 0 || requestId == null
                || !requestId.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")) throw invalid();
        String text = "native-blacklist-v1\n" + peer + "\n" + expected;
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static long integer(Object value) {
        if (!(value instanceof Integer || value instanceof Long)) throw invalid();
        return ((Number) value).longValue();
    }

    private static void requireViewer(Long actor) {
        if (actor == null || actor <= 0) throw new ServiceException("请先登录", 401);
    }

    private static void requirePeer(Long actor, long peer) {
        requireViewer(actor);
        if (peer <= 0 || peer == actor) throw invalid();
    }

    private static ServiceException invalid() {
        return new ServiceException("黑名单请求参数无效", 400);
    }
}
