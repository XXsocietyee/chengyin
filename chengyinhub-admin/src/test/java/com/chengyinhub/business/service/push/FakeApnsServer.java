package com.chengyinhub.business.service.push;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.catalina.Context;
import org.apache.catalina.connector.Connector;
import org.apache.catalina.startup.Tomcat;
import org.apache.coyote.http2.Http2Protocol;
import org.apache.tomcat.util.net.SSLHostConfig;
import org.apache.tomcat.util.net.SSLHostConfigCertificate;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManagerFactory;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.Certificate;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 本机假 APNs:Tomcat + TLS + HTTP/2(ALPN h2),证书在测试运行时用 JDK keytool 现生成。
 * 按设备令牌的前缀决定回答:
 * <pre>
 *   a… 200        b… 410 Unregistered(带 timestamp)   c… 400 BadDeviceToken   d… 400 DeviceTokenNotForTopic
 *   e… 429        f… 500                               9… 慢于客户端超时         8… 400 PayloadTooLarge
 *   7… 第一次 403 ExpiredProviderToken,之后 200
 *   6… 一直不回答(挂起,直到 close() 或 releaseHung())
 * </pre>
 * answerDelayMillis:所有回答前先等这么久(模拟苹果的应答时间);maxInFlight 记录同时在处理的请求数峰值。
 * 每个请求都记录协议、头、正文,并用测试公钥验 provider token 的 ES256 签名。
 */
public final class FakeApnsServer implements AutoCloseable
{
    public record Seen(String protocol, String path, String token, Map<String, String> headers, String body, boolean jwtValid) { }

    static final long GONE_TIMESTAMP_MS = 1_766_000_000_000L;

    public final List<Seen> seen = new CopyOnWriteArrayList<>();
    public volatile long answerDelayMillis;
    public final AtomicInteger inFlight = new AtomicInteger();
    public final AtomicInteger maxInFlight = new AtomicInteger();
    private volatile java.util.concurrent.CountDownLatch hung = new java.util.concurrent.CountDownLatch(1);
    private final Map<String, AtomicInteger> perToken = new ConcurrentHashMap<>();
    private final Tomcat tomcat;
    private final Path dir;
    private final PublicKey jwtKey;
    final int port;

    public FakeApnsServer(PublicKey jwtKey) throws Exception
    {
        this.jwtKey = jwtKey;
        dir = Files.createTempDirectory("fake-apns");
        Path keystore = dir.resolve("server.p12");
        String password = "test-" + Long.toHexString(System.nanoTime());
        Process keytool = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "keytool").toString(),
                "-genkeypair", "-alias", "apns", "-keyalg", "EC", "-groupname", "secp256r1", "-dname", "CN=localhost",
                "-ext", "SAN=dns:localhost,ip:127.0.0.1", "-validity", "2", "-storetype", "PKCS12",
                "-keystore", keystore.toString(), "-storepass", password, "-keypass", password)
                .redirectErrorStream(true).start();
        keytool.getInputStream().readAllBytes();
        if (!keytool.waitFor(60, TimeUnit.SECONDS) || keytool.exitValue() != 0)
            throw new IllegalStateException("keytool failed");
        this.keystorePath = keystore;
        this.keystorePassword = password;

        tomcat = new Tomcat();
        tomcat.setBaseDir(dir.toString());
        Connector connector = new Connector("org.apache.coyote.http11.Http11NioProtocol");
        connector.setPort(0);
        connector.setProperty("address", "127.0.0.1");
        connector.setSecure(true);
        connector.setScheme("https");
        connector.setProperty("SSLEnabled", "true");
        SSLHostConfig host = new SSLHostConfig();
        SSLHostConfigCertificate cert = new SSLHostConfigCertificate(host, SSLHostConfigCertificate.Type.UNDEFINED);
        cert.setCertificateKeystoreFile(keystore.toString());
        cert.setCertificateKeystorePassword(password);
        cert.setCertificateKeystoreType("PKCS12");
        host.addCertificate(cert);
        connector.addSslHostConfig(host);
        connector.addUpgradeProtocol(new Http2Protocol());
        tomcat.getService().addConnector(connector);
        tomcat.setConnector(connector);
        Context ctx = tomcat.addContext("", dir.toString());
        Tomcat.addServlet(ctx, "apns", new HttpServlet()
        {
            @Override
            protected void service(HttpServletRequest req, HttpServletResponse resp) throws IOException
            {
                handle(req, resp);
            }
        });
        ctx.addServletMappingDecoded("/*", "apns");
        tomcat.start();
        port = connector.getLocalPort();
    }

    private final Path keystorePath;
    private final String keystorePassword;

    public String baseUrl()
    {
        return "https://localhost:" + port;
    }

    /** 放开所有挂起的 6… 请求(之后新的 6… 请求照样挂起)。 */
    public void releaseHung()
    {
        java.util.concurrent.CountDownLatch old = hung;
        hung = new java.util.concurrent.CountDownLatch(1);
        old.countDown();
    }

    /** 只信任本假服务自签证书的客户端;不走任何代理。 */
    public HttpClient trustingClient() throws Exception
    {
        KeyStore server = KeyStore.getInstance("PKCS12");
        try (InputStream in = new FileInputStream(keystorePath.toFile()))
        {
            server.load(in, keystorePassword.toCharArray());
        }
        Certificate certificate = server.getCertificate("apns");
        KeyStore trust = KeyStore.getInstance("PKCS12");
        trust.load(null, null);
        trust.setCertificateEntry("fake-apns", certificate);
        TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tmf.init(trust);
        SSLContext ssl = SSLContext.getInstance("TLS");
        ssl.init(null, tmf.getTrustManagers(), null);
        return HttpClient.newBuilder().version(HttpClient.Version.HTTP_2).sslContext(ssl)
                .proxy(HttpClient.Builder.NO_PROXY).connectTimeout(java.time.Duration.ofSeconds(5)).build();
    }

    private void handle(HttpServletRequest req, HttpServletResponse resp) throws IOException
    {
        String path = req.getRequestURI();
        int at = path.indexOf("/3/device/");
        String token = at < 0 ? "" : path.substring(at + "/3/device/".length());
        Map<String, String> headers = new ConcurrentHashMap<>();
        for (String name : List.of("authorization", "apns-topic", "apns-push-type", "apns-priority",
                "apns-expiration", "apns-collapse-id", "content-type"))
        {
            String v = req.getHeader(name);
            if (v != null) headers.put(name, v);
        }
        String body = new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        seen.add(new Seen(req.getProtocol(), path, token, headers, body, jwtValid(headers.get("authorization"))));
        int n = perToken.computeIfAbsent(token, k -> new AtomicInteger()).incrementAndGet();
        char kind = token.isEmpty() ? '?' : token.charAt(0);
        int now = inFlight.incrementAndGet();
        maxInFlight.accumulateAndGet(now, Math::max);
        try
        {
            if (answerDelayMillis > 0) Thread.sleep(answerDelayMillis);
            if (kind == '6') hung.await(120, TimeUnit.SECONDS);
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
        }
        finally
        {
            inFlight.decrementAndGet();
        }
        switch (kind)
        {
            case '6': reply(resp, 200, null, null); break;
            case 'a': reply(resp, 200, null, null); break;
            case 'b': reply(resp, 410, "Unregistered", GONE_TIMESTAMP_MS); break;
            case 'c': reply(resp, 400, "BadDeviceToken", null); break;
            case 'd': reply(resp, 400, "DeviceTokenNotForTopic", null); break;
            case 'e': reply(resp, 429, "TooManyRequests", null); break;
            case 'f': reply(resp, 500, "InternalServerError", null); break;
            case '8': reply(resp, 400, "PayloadTooLarge", null); break;
            case '7':
                if (n == 1) reply(resp, 403, "ExpiredProviderToken", null);
                else reply(resp, 200, null, null);
                break;
            case '9':
                try { Thread.sleep(3000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                reply(resp, 200, null, null);
                break;
            default: reply(resp, 400, "BadPath", null);
        }
    }

    private static void reply(HttpServletResponse resp, int status, String reason, Long timestamp) throws IOException
    {
        resp.setStatus(status);
        resp.setHeader("apns-id", java.util.UUID.randomUUID().toString());
        if (reason == null) return;
        JSONObject json = new JSONObject();
        json.put("reason", reason);
        if (timestamp != null) json.put("timestamp", timestamp);
        resp.setContentType("application/json");
        resp.getOutputStream().write(json.toJSONString().getBytes(StandardCharsets.UTF_8));
    }

    private boolean jwtValid(String authorization)
    {
        try
        {
            if (authorization == null || !authorization.startsWith("bearer ")) return false;
            String[] parts = authorization.substring(7).split("\\.");
            if (parts.length != 3) return false;
            Base64.Decoder d = Base64.getUrlDecoder();
            JSONObject header = JSON.parseObject(new String(d.decode(parts[0]), StandardCharsets.UTF_8));
            JSONObject claims = JSON.parseObject(new String(d.decode(parts[1]), StandardCharsets.UTF_8));
            if (!"ES256".equals(header.getString("alg")) || header.getString("kid") == null
                    || claims.getString("iss") == null || claims.getLong("iat") == null) return false;
            Signature es256 = Signature.getInstance("SHA256withECDSAinP1363Format");
            es256.initVerify(jwtKey);
            es256.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
            return es256.verify(d.decode(parts[2]));
        }
        catch (Exception e)
        {
            return false;
        }
    }

    @Override
    public void close() throws Exception
    {
        hung.countDown();
        tomcat.stop();
        tomcat.destroy();
    }

    /** 接受连接后立刻关闭:模拟连接中断。 */
    static final class DroppingServer implements AutoCloseable
    {
        private final ServerSocket socket;
        private final Thread loop;

        DroppingServer() throws IOException
        {
            socket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            loop = new Thread(() -> {
                while (!socket.isClosed())
                {
                    try (Socket s = socket.accept())
                    {
                        s.setSoLinger(true, 0);
                    }
                    catch (IOException ignored)
                    {
                        // closed
                    }
                }
            }, "fake-apns-dropper");
            loop.setDaemon(true);
            loop.start();
        }

        String baseUrl()
        {
            return "https://localhost:" + socket.getLocalPort();
        }

        @Override
        public void close() throws IOException
        {
            socket.close();
        }
    }
}
