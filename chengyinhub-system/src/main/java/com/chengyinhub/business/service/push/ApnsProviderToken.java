package com.chengyinhub.business.service.push;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;

/**
 * APNs 令牌鉴权(provider token):ES256 签名的 JWT,只用 JDK。同一个 token 复用约 50 分钟
 * (苹果要求 20–60 分钟之间刷新,过于频繁会被 429 TooManyProviderTokenUpdates)。
 *
 * <p>私钥文件是 PKCS#8 的 .p8:读文件时跳过以 "-----" 开头的封装行,其余按 Base64 解码。私钥与 token 都不进日志。
 */
public final class ApnsProviderToken
{
    static final Duration REUSE = Duration.ofMinutes(50);

    private final PrivateKey key;
    private final String keyId;
    private final String teamId;
    private final Clock clock;
    private String cached;
    private long issuedAtMillis;

    public ApnsProviderToken(PrivateKey key, String keyId, String teamId, Clock clock)
    {
        this.key = key;
        this.keyId = keyId;
        this.teamId = teamId;
        this.clock = clock;
    }

    public static PrivateKey readKey(Path file) throws IOException, GeneralSecurityException
    {
        StringBuilder body = new StringBuilder();
        for (String line : Files.readAllLines(file, StandardCharsets.US_ASCII))
        {
            String t = line.trim();
            if (t.isEmpty() || t.startsWith("-----")) continue;
            body.append(t);
        }
        byte[] der = Base64.getMimeDecoder().decode(body.toString());
        return KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(der));
    }

    public synchronized String current()
    {
        long now = clock.millis();
        if (cached == null || now - issuedAtMillis >= REUSE.toMillis() || now < issuedAtMillis)
        {
            cached = sign(now / 1000);
            issuedAtMillis = now;
        }
        return cached;
    }

    /** 苹果回 403 ExpiredProviderToken / InvalidProviderToken 时丢弃缓存,下次重签。 */
    public synchronized void invalidate()
    {
        cached = null;
    }

    private String sign(long issuedAtSeconds)
    {
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        String header = b64.encodeToString(("{\"alg\":\"ES256\",\"kid\":\"" + keyId + "\"}").getBytes(StandardCharsets.UTF_8));
        String claims = b64.encodeToString(("{\"iss\":\"" + teamId + "\",\"iat\":" + issuedAtSeconds + "}")
                .getBytes(StandardCharsets.UTF_8));
        String input = header + "." + claims;
        try
        {
            Signature es256 = Signature.getInstance("SHA256withECDSAinP1363Format");
            es256.initSign(key);
            es256.update(input.getBytes(StandardCharsets.US_ASCII));
            return input + "." + b64.encodeToString(es256.sign());
        }
        catch (GeneralSecurityException e)
        {
            throw new IllegalStateException("APNs provider token signing failed: " + e.getClass().getSimpleName());
        }
    }
}
