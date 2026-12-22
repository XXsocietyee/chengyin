package com.chengyinhub.business.service.push;

import com.alibaba.fastjson2.JSON;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

/** 真 HTTP/2 + TLS 的本机假 APNs:每种苹果回答各一条,外加超时与断连。不连任何外部服务器。 */
class ApnsClientFakeServerTest
{
    static KeyPair keys;
    static FakeApnsServer server;
    static ApnsClient client;

    static String token(char kind)
    {
        return String.valueOf(kind).repeat(1) + "0".repeat(63);
    }

    @BeforeAll
    static void start() throws Exception
    {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        keys = g.generateKeyPair();
        server = new FakeApnsServer(keys.getPublic());
        client = new ApnsClient(server.trustingClient(), Duration.ofSeconds(1));
    }

    @AfterAll
    static void stop() throws Exception
    {
        server.close();
    }

    private String jwt()
    {
        return new ApnsProviderToken(keys.getPrivate(), "KEYID00001", "TEAMID0001", Clock.systemUTC()).current();
    }

    private ApnsClient.Result send(char kind)
    {
        return client.send(server.baseUrl(), token(kind), "com.example.app", jwt(), "{\"aps\":{}}", 1_900_000_000L, "im-1");
    }

    @Test
    void successGoesOverHttp2WithSignedProviderTokenAndApnsHeaders()
    {
        server.seen.clear();
        ApnsClient.Result r = send('a');
        assertEquals(ApnsClient.Outcome.SENT, r.outcome());
        FakeApnsServer.Seen seen = server.seen.get(0);
        assertEquals("HTTP/2.0", seen.protocol(), "必须是 HTTP/2");
        assertEquals("/3/device/" + token('a'), seen.path());
        assertTrue(seen.jwtValid(), "ES256 签名须能被公钥验证");
        assertEquals("com.example.app", seen.headers().get("apns-topic"));
        assertEquals("alert", seen.headers().get("apns-push-type"));
        assertEquals("10", seen.headers().get("apns-priority"));
        assertEquals("1900000000", seen.headers().get("apns-expiration"));
        assertEquals("im-1", seen.headers().get("apns-collapse-id"));
        assertEquals("{\"aps\":{}}", seen.body());
    }

    @Test
    void goneCarriesApplesTimestamp()
    {
        ApnsClient.Result r = send('b');
        assertEquals(ApnsClient.Outcome.TOKEN_GONE, r.outcome());
        assertEquals(410, r.status());
        assertEquals("Unregistered", r.reason());
        assertEquals(FakeApnsServer.GONE_TIMESTAMP_MS, r.timestampMillis());
    }

    @Test
    void badDeviceTokenAndWrongTopicMeanTheTokenIsDead()
    {
        assertEquals(ApnsClient.Outcome.TOKEN_GONE, send('c').outcome());
        assertEquals("BadDeviceToken", send('c').reason());
        assertEquals(ApnsClient.Outcome.TOKEN_GONE, send('d').outcome());
        assertEquals("DeviceTokenNotForTopic", send('d').reason());
    }

    @Test
    void otherBadRequestIsPermanent()
    {
        ApnsClient.Result r = send('8');
        assertEquals(ApnsClient.Outcome.PERMANENT, r.outcome());
        assertEquals("PayloadTooLarge", r.reason());
    }

    @Test
    void throttlingAndServerErrorsAreRetried()
    {
        ApnsClient.Result throttled = send('e');
        assertEquals(ApnsClient.Outcome.RETRY, throttled.outcome());
        assertEquals(429, throttled.status());
        ApnsClient.Result error = send('f');
        assertEquals(ApnsClient.Outcome.RETRY, error.outcome());
        assertEquals(500, error.status());
    }

    @Test
    void timeoutIsRetried()
    {
        ApnsClient.Result r = send('9');
        assertEquals(ApnsClient.Outcome.RETRY, r.outcome());
        assertEquals("TIMEOUT", r.reason());
    }

    @Test
    void connectionLossIsRetried() throws Exception
    {
        try (FakeApnsServer.DroppingServer dropping = new FakeApnsServer.DroppingServer())
        {
            ApnsClient.Result r = client.send(dropping.baseUrl(), token('a'), "com.example.app", jwt(), "{}", 1L, null);
            assertEquals(ApnsClient.Outcome.RETRY, r.outcome());
            assertEquals("CONNECTION", r.reason());
        }
    }

    @Test
    void expiredProviderTokenIsReportedSeparately()
    {
        ApnsClient.Result r = client.send(server.baseUrl(), "7" + "1".repeat(63), "com.example.app", jwt(), "{}", 1L, null);
        assertEquals(ApnsClient.Outcome.PROVIDER_TOKEN_REJECTED, r.outcome());
    }

    @Test
    void providerTokenIsReusedForFiftyMinutesThenRenewed()
    {
        AtomicLong now = new AtomicLong(Instant.parse("2026-12-22T00:00:00Z").toEpochMilli());
        Clock clock = new Clock()
        {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return Instant.ofEpochMilli(now.get()); }
        };
        ApnsProviderToken provider = new ApnsProviderToken(keys.getPrivate(), "KEYID00001", "TEAMID0001", clock);
        String first = provider.current();
        now.addAndGet(Duration.ofMinutes(49).toMillis());
        assertSame(first, provider.current(), "49 分钟内复用同一个");
        now.addAndGet(Duration.ofMinutes(1).toMillis());
        String renewed = provider.current();
        assertNotEquals(first, renewed, "满 50 分钟重签");
        String claims = new String(Base64.getUrlDecoder().decode(renewed.split("\\.")[1]), StandardCharsets.UTF_8);
        assertEquals("TEAMID0001", JSON.parseObject(claims).getString("iss"));
        assertEquals(now.get() / 1000, JSON.parseObject(claims).getLongValue("iat"));
        provider.invalidate();
        assertNotSame(renewed, provider.current());
    }

    @Test
    void keyFileWithoutOrWithWrapperLinesIsRead() throws Exception
    {
        String body = Base64.getMimeEncoder().encodeToString(keys.getPrivate().getEncoded());
        Path bare = Files.createTempFile("apns", ".p8");
        Files.writeString(bare, body + "\n", StandardCharsets.US_ASCII);
        assertEquals(keys.getPrivate(), ApnsProviderToken.readKey(bare));
        Path wrapped = Files.createTempFile("apns", ".p8");
        Files.writeString(wrapped, "-----X-----\n" + body + "\n-----Y-----\n", StandardCharsets.US_ASCII);
        assertEquals(keys.getPrivate(), ApnsProviderToken.readKey(wrapped));
    }
}
