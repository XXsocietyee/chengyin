package com.chengyinhub.business.service.impl;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * personRef:观看者 + 被看的人 + 名单 + 10 分钟窗口 的 HMAC。不可逆、不存储、两个观看者之间对不上。
 *
 * <p>密钥不新增:从已有的 {@code token.secret} 按用途派生(HMAC(token.secret, 用途标签)),只用于这一件事;
 * 派生后的密钥与 JWT 签名密钥不同,泄露 personRef 也推不出 JWT 密钥。
 *
 * <p>同一把派生密钥还给出「组内稳定排序」用的键(不带时间窗口),让两次心跳之间名单顺序不跳。
 */
@Component
public class PlayPresenceRefCodec
{
    static final String PURPOSE = "chengyin/play-presence/person-ref/v1";
    static final String ORDER_PURPOSE = "chengyin/play-presence/order/v1";
    public static final long WINDOW_MS = 600_000L;
    private static final String PREFIX = "pr1.";

    private final byte[] refKey;
    private final byte[] orderKey;

    public PlayPresenceRefCodec(@Value("${token.secret}") String secret)
    {
        if (secret == null || secret.trim().isEmpty())
        {
            throw new IllegalArgumentException("play presence ref secret missing");
        }
        byte[] root = secret.getBytes(StandardCharsets.UTF_8);
        this.refKey = hmac(root, PURPOSE);
        this.orderKey = hmac(root, ORDER_PURPOSE);
    }

    public static long window(long nowMs)
    {
        return Math.floorDiv(nowMs, WINDOW_MS);
    }

    public String ref(long viewerId, long personId, String scopeListKey, long window)
    {
        byte[] mac = hmac(refKey, viewerId + "|" + personId + "|" + scopeListKey + "|" + window);
        byte[] cut = new byte[16];
        System.arraycopy(mac, 0, cut, 0, cut.length);
        return PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(cut);
    }

    /** 与 {@link #ref} 定长比较,避免按字节提前返回。 */
    public boolean matches(String candidateRef, long viewerId, long personId, String scopeListKey, long window)
    {
        if (candidateRef == null)
        {
            return false;
        }
        return java.security.MessageDigest.isEqual(
                ref(viewerId, personId, scopeListKey, window).getBytes(StandardCharsets.US_ASCII),
                candidateRef.getBytes(StandardCharsets.US_ASCII));
    }

    /** 组内排序键:同一观看者、同一游戏下稳定,不随时间变;不同观看者看到的顺序互不相同,也不按注册先后。 */
    public String orderKey(long viewerId, long personId, String gameKey)
    {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(hmac(orderKey, viewerId + "|" + personId + "|" + gameKey));
    }

    private static byte[] hmac(byte[] key, String message)
    {
        try
        {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        }
        catch (Exception impossible)
        {
            throw new IllegalStateException("HmacSHA256 unavailable", impossible);
        }
    }
}
