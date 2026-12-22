package com.chengyinhub.business.platformpass;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import org.bouncycastle.asn1.ASN1ObjectIdentifier;
import org.bouncycastle.asn1.DERNull;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.asn1.x509.BasicConstraints;
import org.bouncycastle.asn1.x509.Extension;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

import java.io.IOException;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 现场生成一条与 Apple 同形状的证书链（根 → 中间 → 叶子，带 Apple 要求的扩展），用它签交易和消息。
 * 官方库照常验签、验链，只是信任根换成测试根。不含任何真实证书或密钥。
 */
public final class AppleTestSigner {
    public static final String BUNDLE = "com.example.pass";
    public static final long APP_ID = 1234567890L;
    public static final String MONTH = "test.pass.month", YEAR = "test.pass.year";

    private final Path root;
    private final ECPrivateKey key;
    private final List<String> chain;

    public AppleTestSigner() {
        try {
            KeyPair rootKey = keyPair(), middleKey = keyPair(), leafKey = keyPair();
            byte[] rootCert = certificate("CN=Test Root", rootKey, "CN=Test Root", rootKey, true, null);
            byte[] middleCert = certificate("CN=Test Root", rootKey, "CN=Test Middle", middleKey, true, "1.2.840.113635.100.6.2.1");
            byte[] leafCert = certificate("CN=Test Middle", middleKey, "CN=Test Leaf", leafKey, false, "1.2.840.113635.100.6.11.1");
            root = Files.createTempFile("apple-test-root", ".der");
            root.toFile().deleteOnExit();
            Files.write(root, rootCert);
            key = (ECPrivateKey) leafKey.getPrivate();
            chain = List.of(b64(leafCert), b64(middleCert), b64(rootCert));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** 开关、商品、证书都配好的一份设置。 */
    public PlatformPassProperties configure(PlatformPassProperties properties) {
        PlatformPassProperties.Apple apple = properties.getApple();
        apple.setEnabled(true);
        apple.setOpen(true);
        apple.setBundleId(BUNDLE);
        apple.setAppAppleId(APP_ID);
        apple.setRootCertificatePaths(List.of(root.toString()));
        Map<String, String> products = new LinkedHashMap<>();
        products.put("MONTH", MONTH);
        products.put("YEAR", YEAR);
        apple.setProducts(products);
        return properties;
    }

    public ApplePassSignedData verifier(PlatformPassProperties properties) {
        return new ApplePassSignedData(properties, false);
    }

    /** 一笔正常的正式环境购买；用例按需改字段。 */
    public static Map<String, Object> purchase(String transactionId, String productId, Object accountCode, long purchasedAt) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("transactionId", transactionId);
        t.put("originalTransactionId", transactionId);
        t.put("bundleId", BUNDLE);
        t.put("productId", productId);
        t.put("purchaseDate", purchasedAt);
        t.put("originalPurchaseDate", purchasedAt);
        t.put("signedDate", purchasedAt + 1000);
        t.put("quantity", 1);
        t.put("type", "Non-Renewing Subscription");
        t.put("inAppOwnershipType", "PURCHASED");
        t.put("environment", "Production");
        t.put("storefront", "USA");
        t.put("price", 1990L);
        t.put("currency", "USD");
        if (accountCode != null) t.put("appAccountToken", accountCode.toString());
        return t;
    }

    public String notification(String type, String uuid, Map<String, Object> transaction) {
        String environment = transaction == null ? "Production" : (String) transaction.get("environment");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("bundleId", BUNDLE);
        data.put("environment", environment);
        if ("Production".equals(environment)) data.put("appAppleId", APP_ID); // 沙箱消息不带
        if (transaction != null) data.put("signedTransactionInfo", sign(transaction));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("notificationType", type);
        payload.put("notificationUUID", uuid);
        payload.put("version", "2.0");
        payload.put("signedDate", System.currentTimeMillis());
        payload.put("data", data);
        return sign(payload);
    }

    public String sign(Map<String, Object> payload) {
        return JWT.create().withHeader(Map.of("x5c", chain)).withPayload(payload).sign(Algorithm.ECDSA256(null, key));
    }

    private static KeyPair keyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }

    private static byte[] certificate(String issuer, KeyPair issuerKey, String subject, KeyPair subjectKey,
                                      boolean authority, String appleExtension) throws Exception {
        long now = System.currentTimeMillis(), day = 86_400_000L;
        var builder = new JcaX509v3CertificateBuilder(new X500Name(issuer), BigInteger.valueOf(System.nanoTime()),
                new Date(now - 4000 * day), new Date(now + 4000 * day), new X500Name(subject), (ECPublicKey) subjectKey.getPublic());
        builder.addExtension(Extension.basicConstraints, true, new BasicConstraints(authority));
        if (appleExtension != null) builder.addExtension(new ASN1ObjectIdentifier(appleExtension), false, DERNull.INSTANCE);
        return encoded(builder.build(new JcaContentSignerBuilder("SHA256withECDSA").build(issuerKey.getPrivate())));
    }

    private static byte[] encoded(org.bouncycastle.cert.X509CertificateHolder holder) throws IOException { return holder.getEncoded(); }
    private static String b64(byte[] value) { return Base64.getEncoder().encodeToString(value); }
}
