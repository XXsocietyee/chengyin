package com.chengyinhub.business.service.support.externalgame;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 审核通过包的服务端 Ed25519 签名。App 用 {@code GET /api/external-game/signing-key} 拿 32 字节公钥,
 * 对 manifest 规范串 {@code v1|id|name|version|entry|perms|rating|domains|sha256} 验签
 * (与 App {@code ExternalGameValidator.canonicalSigningPayload} 同口径)。
 *
 * <p>密钥只从配置读(base64 的 PKCS#8 私钥 + X.509 公钥),仓库里不放任何密钥。
 * 未配置时 {@link #configured()} 为 false:目录照常返回,但包内 signature 为空串,App 会拒绝安装 ——
 * 宁可不能装,也不发未签名的包。</p>
 */
@Component
public class ExternalGameSigner {
    private final PrivateKey privateKey;
    private final byte[] publicKeyRaw;
    private final String keyId;

    public ExternalGameSigner(@Value("${external-game.signing.private-key:}") String privateKeyBase64,
                              @Value("${external-game.signing.public-key:}") String publicKeyBase64,
                              @Value("${external-game.signing.key-id:extgame-ed25519-1}") String keyId) {
        PrivateKey priv = null;
        byte[] pubRaw = null;
        if (privateKeyBase64 != null && !privateKeyBase64.isBlank() && publicKeyBase64 != null && !publicKeyBase64.isBlank()) {
            try {
                KeyFactory factory = KeyFactory.getInstance("Ed25519");
                priv = factory.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(privateKeyBase64.trim())));
                PublicKey pub = factory.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(publicKeyBase64.trim())));
                byte[] encoded = pub.getEncoded();
                pubRaw = Arrays.copyOfRange(encoded, encoded.length - 32, encoded.length);
            } catch (Exception invalid) {
                throw new IllegalStateException("external-game.signing 密钥配置无效", invalid);
            }
        }
        this.privateKey = priv;
        this.publicKeyRaw = pubRaw;
        this.keyId = keyId;
    }

    public boolean configured() { return privateKey != null && publicKeyRaw != null; }
    public String keyId() { return keyId; }
    public byte[] publicKeyRaw() { return publicKeyRaw == null ? null : publicKeyRaw.clone(); }

    public static String canonical(String id, String name, String version, String entry, List<String> permissions,
                                   String rating, List<String> domains, String sha256) {
        return String.join("|", "v1", id, name, version, entry, String.join(",", permissions), rating,
                domains.stream().map(d -> d.toLowerCase(Locale.ROOT)).collect(Collectors.joining(",")),
                sha256.toLowerCase(Locale.ROOT));
    }

    /** 返回 128 位小写十六进制签名;未配置返回空串。 */
    public String sign(String canonical) {
        if (!configured()) return "";
        try {
            Signature signature = Signature.getInstance("Ed25519");
            signature.initSign(privateKey);
            signature.update(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(signature.sign());
        } catch (Exception e) {
            throw new IllegalStateException("外部游戏包签名失败", e);
        }
    }
}
