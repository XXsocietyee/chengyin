package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 俱乐部徽章原请求的来源摘要,逐条照 App 的 ClubBadgeManagementRoute.sourceHash:
 * ["CLUB_BADGE_V1", 操作, 俱乐部号] + CREATE:[sha(徽章名), sha(说明,缺省按空串)] / GRANT:[成员号, sha(徽章码)],
 * 用 U+001F 连接后再取 SHA-256(小写十六进制)。
 *
 * <p>App 的「去首尾空白」是 Swift 的 whitespacesAndNewlines(Zs/Zl/Zp、U+0009–U+000D、U+0085),
 * 「控制字符」是 Cc 与 Cf;这里按同一字符类判断,不用 Java 的 isWhitespace/strip。
 */
public final class ClubBadgeSourceHash {
    public static final String REQUEST_HEADER = "X-Club-Badge-Request-Id";
    public static final String SOURCE_HEADER = "X-Club-Badge-Source-SHA256";
    public static final String CREATE = "CREATE";
    public static final String GRANT = "GRANT";

    private static final Pattern REQUEST_ID = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Pattern HASH = Pattern.compile("[0-9a-f]{64}");
    private static final String SEPARATOR = "\u001f";
    private static final Set<String> RECEIPT_KEYS = Set.of("clubId", "requestId", "operation", "sourceSHA256");

    private ClubBadgeSourceHash() { }

    /** 一次原请求的身份。CREATE 带名与说明,GRANT 带成员与徽章码;其余为 null。 */
    public record Request(String requestId, String sourceSha256, String operation, Long clubId,
                          String badgeName, String badgeDesc, Long memberId, String badgeCode) { }

    /** 两个头都没有 = 旧客户端,返回 false;只有一个、或值不合格,拒绝。 */
    public static boolean present(String requestId, String sourceSha256) {
        if (requestId == null && sourceSha256 == null) return false;
        if (requestId == null || sourceSha256 == null) throw invalid("请求编号与来源摘要须同时提供");
        if (!REQUEST_ID.matcher(requestId).matches()) throw invalid("请求编号格式无效");
        if (!HASH.matcher(sourceSha256).matches()) throw invalid("来源摘要格式无效");
        return true;
    }

    /** 带头的 create/grant:请求体只能含摘要覆盖的字段,且重算的摘要必须与头一致。 */
    public static Request write(String operation, String requestId, String sourceSha256, Map<String, Object> body) {
        if (!present(requestId, sourceSha256)) throw invalid("缺少请求编号");
        Request request = parse(operation, body, requestId, sourceSha256);
        if (!sourceSha256.equals(hash(request))) throw invalid("来源摘要与请求内容不一致");
        return request;
    }

    /** 回读请求体:clubId、requestId、operation、sourceSHA256 四项,缺一或多一都拒绝。 */
    public static Request receipt(Map<String, Object> body) {
        if (body == null || !RECEIPT_KEYS.equals(body.keySet())) throw invalid("回读参数须恰为 clubId、requestId、operation、sourceSHA256");
        Long clubId = positive(body.get("clubId"));
        Object requestId = body.get("requestId"), operation = body.get("operation"), hash = body.get("sourceSHA256");
        if (clubId == null || !(requestId instanceof String) || !(operation instanceof String) || !(hash instanceof String)
                || !(CREATE.equals(operation) || GRANT.equals(operation))) {
            throw invalid("回读参数无效");
        }
        present((String) requestId, (String) hash);
        return new Request((String) requestId, (String) hash, (String) operation, clubId, null, null, null, null);
    }

    /** 与 App sourceHash 同一规则;字段不合格时拒绝,不会猜一个摘要。 */
    public static String hash(Request request) {
        StringBuilder pieces = new StringBuilder("CLUB_BADGE_V1").append(SEPARATOR).append(request.operation())
                .append(SEPARATOR).append(request.clubId());
        if (CREATE.equals(request.operation())) {
            pieces.append(SEPARATOR).append(digest(request.badgeName()))
                    .append(SEPARATOR).append(digest(request.badgeDesc() == null ? "" : request.badgeDesc()));
        } else {
            pieces.append(SEPARATOR).append(request.memberId()).append(SEPARATOR).append(digest(request.badgeCode()));
        }
        return digest(pieces.toString());
    }

    public static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Request parse(String operation, Map<String, Object> body, String requestId, String sourceSha256) {
        if (body == null) throw invalid("请求内容无效");
        Long clubId = positive(body.get("clubId"));
        if (clubId == null) throw invalid("俱乐部编号无效");
        if (CREATE.equals(operation)) {
            Set<String> keys = body.containsKey("badgeDesc") ? Set.of("clubId", "badgeName", "badgeDesc") : Set.of("clubId", "badgeName");
            if (!keys.equals(body.keySet())) throw invalid("带请求编号时只接受 clubId、badgeName、badgeDesc");
            Object name = body.get("badgeName"), desc = body.get("badgeDesc");
            if (!(name instanceof String) || ((String) name).isEmpty() || ((String) name).length() > 120 || !trimmed((String) name)
                    || !wellFormed((String) name)) {
                throw invalid("徽章名无效");
            }
            if (body.containsKey("badgeDesc") && (!(desc instanceof String) || ((String) desc).length() > 255
                    || !trimmed((String) desc) || !wellFormed((String) desc))) {
                throw invalid("徽章说明无效");
            }
            return new Request(requestId, sourceSha256, CREATE, clubId, (String) name, (String) desc, null, null);
        }
        if (GRANT.equals(operation)) {
            if (!Set.of("clubId", "memberId", "badgeCode").equals(body.keySet())) throw invalid("带请求编号时只接受 clubId、memberId、badgeCode");
            Long memberId = positive(body.get("memberId"));
            Object code = body.get("badgeCode");
            if (memberId == null) throw invalid("成员编号无效");
            if (!(code instanceof String) || !validCode((String) code)) throw invalid("徽章码无效");
            return new Request(requestId, sourceSha256, GRANT, clubId, null, null, memberId, (String) code);
        }
        throw invalid("操作无效");
    }

    /** JSON 整数(不是布尔、小数或字符串)且大于 0。 */
    static Long positive(Object value) {
        if (value instanceof Integer || value instanceof Long || value instanceof Short || value instanceof Byte) {
            long n = ((Number) value).longValue();
            return n > 0 ? n : null;
        }
        if (value instanceof BigInteger) {
            BigInteger n = (BigInteger) value;
            return n.signum() > 0 && n.bitLength() < 64 ? n.longValue() : null;
        }
        return null;
    }

    static boolean validCode(String value) {
        if (value.isEmpty() || value.getBytes(StandardCharsets.UTF_8).length > 255 || !trimmed(value) || !wellFormed(value)) return false;
        return value.codePoints().noneMatch(c -> {
            int type = Character.getType(c);
            return type == Character.CONTROL || type == Character.FORMAT;
        });
    }

    static boolean trimmed(String value) {
        return value.isEmpty() || (!space(value.codePointAt(0)) && !space(value.codePointBefore(value.length())));
    }

    private static boolean space(int c) {
        int type = Character.getType(c);
        return (c >= 0x09 && c <= 0x0D) || c == 0x85 || type == Character.SPACE_SEPARATOR
                || type == Character.LINE_SEPARATOR || type == Character.PARAGRAPH_SEPARATOR;
    }

    /** 落单的代理项在 Swift 里不可能出现,UTF-8 编码时又会被悄悄换成 '?',摘要就对不上:直接拒。 */
    private static boolean wellFormed(String value) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isHighSurrogate(c)) {
                if (i + 1 >= value.length() || !Character.isLowSurrogate(value.charAt(i + 1))) return false;
                i++;
            } else if (Character.isLowSurrogate(c)) {
                return false;
            }
        }
        return true;
    }

    private static ServiceException invalid(String message) {
        return new ServiceException(message, 400);
    }
}
