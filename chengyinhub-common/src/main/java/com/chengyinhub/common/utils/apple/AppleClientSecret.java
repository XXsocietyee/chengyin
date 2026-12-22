package com.chengyinhub.common.utils.apple;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;

import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;
import java.util.Date;

/**
 * Sign in with Apple REST API（/auth/token、/auth/revoke）用的 client_secret：
 * 由 Apple Developer 后台生成的 Sign in with Apple Key（.p8，EC P-256）以 ES256 签发的短期 JWT。
 *
 * 密钥材料只从配置/环境变量传入（见 AppleSignInClient），绝不进仓库。
 * 现有 jjwt 0.9.1 已支持 ES256（DER→JOSE 签名转码），不新增依赖。
 */
public final class AppleClientSecret {

    static final String AUDIENCE = "https://appleid.apple.com";
    /** Apple 允许最长 6 个月；这里只签 5 分钟，用完即弃。 */
    static final long LIFETIME_MS = 5L * 60 * 1000;

    private AppleClientSecret() {
    }

    /**
     * @param teamId     Apple Developer Team ID（iss）
     * @param keyId      Sign in with Apple Key ID（header.kid）
     * @param clientId   App bundleId / Service ID（sub），与 identityToken 的 aud 一致
     * @param privateKey .p8 内容：带或不带 PEM 头尾的 PKCS#8 Base64；环境变量里的字面 "\n" 也接受
     * @param nowMillis  签发时间
     */
    public static String create(String teamId, String keyId, String clientId, String privateKey, long nowMillis) {
        if (isBlank(teamId) || isBlank(keyId) || isBlank(clientId) || isBlank(privateKey)) {
            throw new IllegalStateException("Sign in with Apple client_secret 配置不完整");
        }
        PrivateKey key = parsePrivateKey(privateKey);
        return Jwts.builder()
                .setHeaderParam("kid", keyId.trim())
                .setIssuer(teamId.trim())
                .setIssuedAt(new Date(nowMillis))
                .setExpiration(new Date(nowMillis + LIFETIME_MS))
                .setAudience(AUDIENCE)
                .setSubject(clientId.trim())
                .signWith(SignatureAlgorithm.ES256, key)
                .compact();
    }

    static PrivateKey parsePrivateKey(String material) {
        // 去掉 PEM 头尾（任意 "-----...-----" 行）与空白；环境变量里的字面 "\n" 视作换行
        String body = material
                .replace("\\n", "\n")
                .replaceAll("-----[A-Z ]+-----", "")
                .replaceAll("\\s", "");
        try {
            byte[] der = Base64.getDecoder().decode(body);
            return KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(der));
        } catch (Exception e) {
            // 不回显任何密钥内容
            throw new IllegalStateException("Sign in with Apple 私钥无法解析（需 PKCS#8 EC .p8）");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
