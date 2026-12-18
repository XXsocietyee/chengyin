package com.chengyinhub.business.service.passport;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Locale;

/**
 * 护照用到的码,全部无状态可重算。
 *
 * <ul>
 *   <li>站牌码:库里只存 SHA-256(UPPER(TRIM(码))),比对用常量时间。</li>
 *   <li>彩色版到店码:{@code CYP1-<站>-<会员>-<过期分钟>-<签名>},各段 base32,签名 = HMAC-SHA256(既有核销密钥,
 *       "passport-colour1|站|会员|过期分钟") 前 50 位。码里带会员 id 是为了让店员扫一次就能解锁,
 *       伪造需要猜中 50 位签名,且 10 分钟过期。</li>
 *   <li>取件码:6 位数字,唯一性靠 uk_passport_claim_active_code,冲突由调用方重试。</li>
 * </ul>
 */
public final class PassportCodes {
    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final String PREFIX = "CYP1";
    private static final String DOMAIN = "passport-colour1|";
    private static final int SIG_CHARS = 10;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PassportCodes() { }

    /** 解析出的彩色版到店码。 */
    public record ColourCode(long stationId, long memberId, long expiresEpochMinute) {
        public boolean expired(long nowEpochSecond) {
            return nowEpochSecond >= expiresEpochMinute * 60L;
        }
    }

    public static String normalizePlate(String plate) {
        return plate == null ? "" : plate.trim().toUpperCase(Locale.ROOT);
    }

    public static String sha256Hex(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder(64);
            for (byte b : digest) out.append(String.format("%02x", b));
            return out.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 站牌码比对:空码恒不通过。 */
    public static boolean plateMatches(String plate, String storedSha256) {
        String normalized = normalizePlate(plate);
        if (normalized.isEmpty() || storedSha256 == null) return false;
        return MessageDigest.isEqual(sha256Hex(normalized).getBytes(StandardCharsets.US_ASCII),
                storedSha256.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
    }

    public static String colourCode(long stationId, long memberId, long expiresEpochMinute, String secret) {
        if (stationId <= 0 || memberId <= 0 || expiresEpochMinute <= 0) throw new IllegalArgumentException("码身份不完整");
        return PREFIX + "-" + encode(stationId) + "-" + encode(memberId) + "-" + encode(expiresEpochMinute) + "-"
                + signature(stationId, memberId, expiresEpochMinute, secret);
    }

    /** 签名或格式不对返回 null;过期与否由调用方用 {@link ColourCode#expired} 判。 */
    public static ColourCode parseColourCode(String code, String secret) {
        if (code == null) return null;
        String[] parts = code.trim().toUpperCase(Locale.ROOT).split("-");
        if (parts.length != 5 || !PREFIX.equals(parts[0])) return null;
        Long station = decode(parts[1]);
        Long member = decode(parts[2]);
        Long expires = decode(parts[3]);
        if (station == null || member == null || expires == null) return null;
        String expected = signature(station, member, expires, secret);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                parts[4].getBytes(StandardCharsets.US_ASCII))) {
            return null;
        }
        return new ColourCode(station, member, expires);
    }

    public static String randomPickupCode() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    /** 取件码归一:去空格,必须正好 6 位数字,否则 null。 */
    public static String normalizePickupCode(String raw) {
        if (raw == null) return null;
        String digits = raw.replace(" ", "").replace("-", "").trim();
        return digits.matches("[0-9]{6}") ? digits : null;
    }

    static String encode(long value) {
        if (value <= 0) throw new IllegalArgumentException("只编码正数");
        StringBuilder out = new StringBuilder();
        long v = value;
        while (v > 0) {
            out.append(ALPHABET.charAt((int) (v % 32)));
            v /= 32;
        }
        return out.reverse().toString();
    }

    static Long decode(String text) {
        if (text == null || text.isEmpty() || text.length() > 12) return null;
        long v = 0;
        for (int i = 0; i < text.length(); i++) {
            int idx = ALPHABET.indexOf(text.charAt(i));
            if (idx < 0) return null;
            v = v * 32 + idx;
        }
        return v > 0 ? v : null;
    }

    private static String signature(long stationId, long memberId, long expiresEpochMinute, String secret) {
        if (secret == null || secret.isEmpty()) throw new IllegalStateException("核销签名密钥未配置");
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] h = mac.doFinal((DOMAIN + stationId + "|" + memberId + "|" + expiresEpochMinute)
                    .getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder(SIG_CHARS);
            int bits = 0;
            int buffer = 0;
            for (int i = 0; i < h.length && out.length() < SIG_CHARS; i++) {
                buffer = (buffer << 8) | (h[i] & 0xff);
                bits += 8;
                while (bits >= 5 && out.length() < SIG_CHARS) {
                    out.append(ALPHABET.charAt((buffer >> (bits - 5)) & 31));
                    bits -= 5;
                }
            }
            return out.toString();
        } catch (Exception e) {
            throw new IllegalStateException("签名失败", e);
        }
    }
}
