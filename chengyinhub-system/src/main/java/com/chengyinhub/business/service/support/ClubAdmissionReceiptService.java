package com.chengyinhub.business.service.support;

import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;

/**
 * 俱乐部入会/申请/退出的原请求回执(App 原生端)。
 *
 * <p>只有请求同时带齐三个头 {@link #HEADER_REQUEST_ID}/{@link #HEADER_ACTION}/{@link #HEADER_PAYLOAD_SHA256}
 * 时才启用;小程序不带头,原 join/quit 行为与返回完全不变。启用后复用
 * {@link AuthorWriteReceiptService}:原写入与回执同事务,同人同号同内容只执行一次,
 * 回读走 {@code POST /api/club/admission/receipt}。</p>
 */
@Service
public class ClubAdmissionReceiptService {
    public static final String HEADER_REQUEST_ID = "X-Club-Admission-Request-Id";
    public static final String HEADER_ACTION = "X-Club-Admission-Action";
    public static final String HEADER_PAYLOAD_SHA256 = "X-Club-Admission-Payload-SHA256";

    public static final String JOIN = "join";
    public static final String APPLY = "apply";
    public static final String LEAVE = "leave";

    private final AuthorWriteReceiptService receipts;

    public ClubAdmissionReceiptService(AuthorWriteReceiptService receipts) { this.receipts = receipts; }

    /** App 原请求身份。三个头都缺 = 旧调用(返回 null);缺一部分或格式不对 = 400。 */
    public record Original(String requestId, String action, String payloadSha256) { }

    public static Original parse(String requestId, String action, String payloadSha256) {
        if (requestId == null && action == null && payloadSha256 == null) return null;
        if (requestId == null || action == null || payloadSha256 == null
                || !requestId.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
                || !(JOIN.equals(action) || APPLY.equals(action) || LEAVE.equals(action))
                || !payloadSha256.matches("[0-9a-f]{64}")) {
            throw new ServiceException("入会原请求参数无效", 400);
        }
        return new Original(requestId, action, payloadSha256);
    }

    /** 与 App 同口径:sha256(action + "\n" + 去首尾空白后的留言),join/leave 留言为空串。 */
    public static String payloadSha256(String action, String message) {
        String text = action + "\n" + (message == null ? "" : message.trim());
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    public static String membershipState(String action) {
        return LEAVE.equals(action) ? "left" : APPLY.equals(action) ? "pending" : "joined";
    }

    /**
     * 在原请求回执事务里执行原写入。write 返回非 200 时整笔回滚(含回执行),
     * 返回 200 时把 data 换成可回读的原请求事实。
     */
    public AjaxResult execute(Long actor, Long clubId, Original original, String message, Supplier<AjaxResult> write) {
        requireActor(actor);
        if (clubId == null || clubId <= 0) throw new ServiceException("缺少俱乐部ID", 400);
        if (!original.payloadSha256().equals(payloadSha256(original.action(), APPLY.equals(original.action()) ? message : ""))) {
            throw new ServiceException("入会原请求摘要与内容不一致", 400);
        }
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("clubId", clubId);
        input.put("action", original.action());
        input.put("payloadSHA256", original.payloadSha256());
        return receipts.execute(actor, operation(original.action()), original.requestId(), input, () -> {
            AjaxResult result = write.get();
            if (result == null || !Integer.valueOf(200).equals(result.get(AjaxResult.CODE_TAG))) return result;
            result.put(AjaxResult.DATA_TAG, fact(actor, clubId, original.requestId(), original.action(),
                    original.payloadSha256(), "APPLIED", membershipState(original.action())));
            return result;
        });
    }

    public Map<String, Object> receipt(Long actor, Long clubId, String requestId, String action, String payloadSha256) {
        requireActor(actor);
        Original original = parse(requestId, action, payloadSha256);
        if (original == null || clubId == null || clubId <= 0) throw new ServiceException("入会回读参数无效", 400);
        Map<String, Object> found = receipts.receipt(actor, operation(action), requestId);
        if (!"FOUND".equals(found.get("state"))) {
            return fact(actor, clubId, requestId, action, payloadSha256, "UNKNOWN", null);
        }
        Object response = found.get("response");
        Object data = response instanceof Map<?, ?> map ? map.get(AjaxResult.DATA_TAG) : null;
        if (!(data instanceof Map<?, ?> stored)
                || !String.valueOf(clubId).equals(String.valueOf(stored.get("clubId")))
                || !payloadSha256.equals(stored.get("payloadSHA256"))) {
            throw new ServiceException("原请求号对应的内容不一致", 409);
        }
        return fact(actor, clubId, requestId, action, payloadSha256, "APPLIED", membershipState(action));
    }

    static String operation(String action) {
        return switch (action) {
            case JOIN -> "CLUB_ADMISSION_JOIN";
            case APPLY -> "CLUB_ADMISSION_APPLY";
            case LEAVE -> "CLUB_ADMISSION_LEAVE";
            default -> throw new ServiceException("入会原请求参数无效", 400);
        };
    }

    private static Map<String, Object> fact(Long actor, Long clubId, String requestId, String action,
                                            String payloadSha256, String state, String membership) {
        Map<String, Object> fact = new LinkedHashMap<>();
        fact.put("actorMemberId", actor);
        fact.put("clubId", clubId);
        fact.put("requestId", requestId);
        fact.put("action", action);
        fact.put("state", state);
        fact.put("membershipState", membership);
        fact.put("payloadSHA256", payloadSha256);
        return fact;
    }

    private static void requireActor(Long actor) {
        if (actor == null || actor <= 0) throw new ServiceException("请先登录", 401);
    }
}
