package com.chengyinhub.web.service.verify;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * 圣诞寻树收尾卡的领取码(2026-12-07)。无状态、可重算:同一局永远得到同一个码,所以「重发」天然幂等,
 * 也不需要新表。
 *
 * <p>码 = base32(路线局 id) + 8 位签名,按 4 位一组用「-」隔开,例如 {@code 9QJ-HM3X-9PZA}。
 * 字母表与小程序卡面一致(去掉易混的 0/O/1/I)。签名 = HMAC-SHA256(既有核销签名密钥,
 * "xmascard1|局id|玩家id|主题id") 的前 40 位;局 id 是公开序号,伪造得猜中 40 位签名。
 * 解析时忽略大小写、空格与连字符:最后 8 位是签名,前面是局 id。
 */
public final class XmasCardClaimCode {
    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final String DOMAIN = "xmascard1|";
    /** 上海 5 棵树千元礼品码:同一局与圣诞卡码签名域不同,两种码互不通用。 */
    private static final String TREE_DOMAIN = "xmastree1|";
    private static final int SIG_CHARS = 8;
    /** 局 id 最多 12 位 base32(60 位,远超自增主键);再长就不是我们发的码,也不会溢出 long */
    private static final int MAX_ID_CHARS = 12;

    private XmasCardClaimCode() { }

    /** 签发:同一组 (局, 玩家, 主题) 恒得同一个码。 */
    public static String issue(long routeSessionId, long memberId, long topicId, String secret) {
        return issue(DOMAIN, routeSessionId, memberId, topicId, secret);
    }

    /** 签发千元礼品码(只在 5 棵树全部核验后调用)。 */
    public static String issueTreeGift(long routeSessionId, long memberId, long topicId, String secret) {
        return issue(TREE_DOMAIN, routeSessionId, memberId, topicId, secret);
    }

    private static String issue(String domain, long routeSessionId, long memberId, long topicId, String secret) {
        if (routeSessionId <= 0 || memberId <= 0 || topicId <= 0) throw new IllegalArgumentException("领取码身份不完整");
        return group(encode(routeSessionId) + signature(domain, routeSessionId, memberId, topicId, secret));
    }

    /** 只解出局 id(签名要等读到局行之后用 {@link #matches} 核);格式不对返回 null。 */
    public static Long sessionIdOf(String code) {
        String raw = normalize(code);
        if (raw == null) return null;
        String idPart = raw.substring(0, raw.length() - SIG_CHARS);
        long id = 0;
        for (int i = 0; i < idPart.length(); i++) id = id * 32 + ALPHABET.indexOf(idPart.charAt(i));
        return id > 0 ? id : null;
    }

    /** 核签名:码必须正好是这一局、这一位玩家、这一个主题签出来的。 */
    public static boolean matches(String code, long routeSessionId, long memberId, long topicId, String secret) {
        return matches(DOMAIN, code, routeSessionId, memberId, topicId, secret);
    }

    /** 核千元礼品码签名;圣诞卡码在这里永远不通过。 */
    public static boolean matchesTreeGift(String code, long routeSessionId, long memberId, long topicId, String secret) {
        return matches(TREE_DOMAIN, code, routeSessionId, memberId, topicId, secret);
    }

    private static boolean matches(String domain, String code, long routeSessionId, long memberId, long topicId, String secret) {
        String raw = normalize(code);
        if (raw == null || routeSessionId <= 0 || memberId <= 0 || topicId <= 0) return false;
        return constEquals(raw, encode(routeSessionId) + signature(domain, routeSessionId, memberId, topicId, secret));
    }

    /** 展示格式:4 位一组(从右往左分,签名正好两组)。 */
    public static String display(String code) {
        String raw = normalize(code);
        return raw == null ? null : group(raw);
    }

    static String normalize(String code) {
        if (code == null) return null;
        StringBuilder out = new StringBuilder();
        for (char c : code.trim().toUpperCase(Locale.ROOT).toCharArray()) {
            if (c == '-' || c == ' ') continue;
            if (ALPHABET.indexOf(c) < 0) return null;
            out.append(c);
        }
        int idChars = out.length() - SIG_CHARS;
        if (idChars < 1 || idChars > MAX_ID_CHARS) return null;
        if (out.charAt(0) == ALPHABET.charAt(0) && idChars > 1) return null;   // 前导「零」:不是我们发的码
        return out.toString();
    }

    private static String encode(long value) {
        StringBuilder out = new StringBuilder();
        long v = value;
        do {
            out.append(ALPHABET.charAt((int) (v & 31)));
            v >>>= 5;
        } while (v > 0);
        return out.reverse().toString();
    }

    private static String signature(String domain, long routeSessionId, long memberId, long topicId, String secret) {
        if (secret == null || secret.isEmpty()) throw new IllegalStateException("领取码签名密钥未配置");
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal((domain + routeSessionId + "|" + memberId + "|" + topicId).getBytes(StandardCharsets.UTF_8));
            long bits = 0;
            for (int i = 0; i < 5; i++) bits = (bits << 8) | (raw[i] & 0xFF);   // 前 40 位
            StringBuilder out = new StringBuilder();
            for (int i = SIG_CHARS - 1; i >= 0; i--) out.append(ALPHABET.charAt((int) ((bits >>> (i * 5)) & 31)));
            return out.toString();
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("领取码签名失败", e);
        }
    }

    private static String group(String raw) {
        StringBuilder out = new StringBuilder();
        int lead = raw.length() % 4;
        if (lead > 0) out.append(raw, 0, lead);
        for (int i = lead; i < raw.length(); i += 4) {
            if (out.length() > 0) out.append('-');
            out.append(raw, i, i + 4);
        }
        return out.toString();
    }

    private static boolean constEquals(String a, String b) {
        if (a.length() != b.length()) return false;
        int r = 0;
        for (int i = 0; i < a.length(); i++) r |= a.charAt(i) ^ b.charAt(i);
        return r == 0;
    }
}
