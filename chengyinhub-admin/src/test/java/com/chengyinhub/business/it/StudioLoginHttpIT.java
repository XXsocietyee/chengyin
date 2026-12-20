package com.chengyinhub.business.it;

import com.chengyinhub.RuoYiApplication;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Private loopback HTTP fixture. LocalInitializer validates the fresh MySQL schema, selects
 * the dedicated Redis instance and forbids off-host connections before the server starts.
 * The test receives outbound SMS in memory. Login, token issuance and storage use HTTP.
 */
@AutoConfigureTestRestTemplate
@SpringBootTest(classes = RuoYiApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"chengyin.studio.preview-enabled=true",
                "CHENGYIN_SMS_ACCESS_KEY_ID=offline-inbox", "CHENGYIN_SMS_ACCESS_KEY_SECRET=offline-inbox",
                "CHENGYIN_SMS_SIGN_NAME=offline-inbox", "CHENGYIN_SMS_TEMPLATE_CODE=offline-inbox"})
@ActiveProfiles({"druid", "studio-test"})
@ContextConfiguration(initializers = GenericGameplayHttpE2eIT.LocalInitializer.class)
@Import(StudioLoginHttpIT.OfflineCarrier.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class StudioLoginHttpIT {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final MediaType DOCUMENT = MediaType.parseMediaType("application/vnd.chein.studio+json");
    private static final String PREVIEW = "/api/studio/preview";
    private static final String VAULT = "/api/studio/vault/";

    @Autowired private TestRestTemplate http;
    @Autowired private Inbox inbox;

    @TestConfiguration(proxyBeanMethods = false)
    static class OfflineCarrier {
        @Bean @Primary Inbox studioInbox() { return new Inbox(); }
    }

    static final class Inbox implements SmsCodeSender {
        private final ConcurrentHashMap<String, String> received = new ConcurrentHashMap<>();

        @Override
        public boolean send(String key, String secret, String sign, String template, String phone, String code) {
            if (!"offline-inbox".equals(key) || !"offline-inbox".equals(secret)
                    || !"offline-inbox".equals(sign) || !"offline-inbox".equals(template)) return false;
            return received.putIfAbsent(phone, code) == null;
        }
    }

    @Test void anonymousRejectedAndPhoneLoginKeepsStudioVaultsPrivate() throws Exception {
        byte[] document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-platform.json")) {
            assertNotNull(stream);
            document = stream.readAllBytes();
        }
        request(HttpMethod.POST, PREVIEW, null, DOCUMENT, document, 401);
        request(HttpMethod.POST, VAULT + "open", null, null, null, 401);

        JsonNode first = login("10000000001");
        JsonNode second = login("10000000002");
        assertTrue(first.path("data").path("id").asLong() != second.path("data").path("id").asLong());
        String owner = first.path("token").asText();
        String other = second.path("token").asText();
        assertFalse(owner.equals(other));

        JsonNode report = request(HttpMethod.POST, PREVIEW, owner, DOCUMENT, document, 200).path("data");
        assertTrue(report.path("playable").asBoolean());
        assertEquals(2, report.path("paths").size());

        assertEquals(14, report.path("complexity").path("scenes").asInt());
        String publisher = "/api/studio/publisher/";
        request(HttpMethod.GET, publisher + "topics", null, null, null, 401);
        JsonNode page = request(HttpMethod.GET, publisher + "topics", owner, null, null, 200).path("data");
        assertTrue(page.path("topics").isArray());
        assertTrue(page.path("topics").isEmpty());
        assertFalse(page.path("hasMore").asBoolean(true));
        request(HttpMethod.GET, publisher + "metrics?topicId=9223372036854775807", owner, null, null, 404);

        UUID mine = openEmpty(owner);
        UUID theirs = openEmpty(other);
        assertFalse(mine.equals(theirs));
        UUID project = UUID.randomUUID();
        String key = "?vaultId=" + mine + "&projectId=" + project;
        String write = VAULT + "save" + key + "&expectedRevision=0&requestId=" + UUID.randomUUID();
        JsonNode saved = request(HttpMethod.POST, write, owner, DOCUMENT, document, 200).path("data");
        assertEquals(1, saved.path("revision").asInt());
        assertEquals(1, saved.path("currentVersion").asInt());
        assertTrue(project.toString().equalsIgnoreCase(saved.path("projectId").asText()));

        String read = VAULT + "read" + key + "&version=1";
        String delete = VAULT + "delete" + key + "&expectedRevision=1&requestId=" + UUID.randomUUID();
        request(HttpMethod.GET, read, other, null, null, 404);
        request(HttpMethod.POST, write, other, DOCUMENT, document, 404);
        request(HttpMethod.POST, delete, other, null, null, 404);
        assertTrue(theirs.equals(openEmpty(other)));

        JsonNode copy = request(HttpMethod.GET, read, owner, null, null, 200).path("data");
        assertEquals(1, copy.path("version").asInt());
        assertTrue(project.toString().equalsIgnoreCase(copy.path("projectId").asText()));
        assertTrue(new String(document, StandardCharsets.UTF_8).equals(copy.path("document").textValue()));
        String review = "/api/studio/submissions/";
        String status = review + "status" + key + "&version=1";
        request(HttpMethod.GET, status, owner, null, null, 404);
        byte[] submit = JSON.writeValueAsBytes(java.util.Map.of("vaultId", mine, "projectId", project,
                "version", 1, "requestId", UUID.randomUUID()));
        request(HttpMethod.POST, review + "submit", null, MediaType.APPLICATION_JSON, submit, 401);
        request(HttpMethod.POST, review + "submit", other, MediaType.APPLICATION_JSON, submit, 404);
        JsonNode pending = request(HttpMethod.POST, review + "submit", owner, MediaType.APPLICATION_JSON, submit, 200).path("data");
        UUID submission = UUID.fromString(pending.path("submissionId").asText());
        assertEquals("PENDING", pending.path("status").asText());
        assertEquals(java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(document)),
                pending.path("digest").asText());
        assertFalse(pending.has("document") || pending.has("ownerId"));
        assertEquals(pending, request(HttpMethod.POST, review + "submit", owner, MediaType.APPLICATION_JSON, submit, 200).path("data"));
        request(HttpMethod.GET, status, other, null, null, 404);
        byte[] withdraw = JSON.writeValueAsBytes(java.util.Map.of("submissionId", submission, "requestId", UUID.randomUUID()));
        request(HttpMethod.POST, review + "withdraw", other, MediaType.APPLICATION_JSON, withdraw, 404);
        assertEquals(pending, request(HttpMethod.GET, status, owner, null, null, 200).path("data"));
        JsonNode removed = request(HttpMethod.POST, delete, owner, null, null, 200).path("data");
        assertTrue(removed.path("deleted").asBoolean());
        assertEquals(2, removed.path("revision").asInt());
        request(HttpMethod.GET, read, owner, null, null, 404);
        assertTrue(mine.equals(openEmpty(owner)));
        // Removing the temporary vault draft does not silently cancel an active review.
        assertEquals(pending, request(HttpMethod.GET, status, owner, null, null, 200).path("data"));
        JsonNode history = request(HttpMethod.GET, review + "history", owner, null, null, 200).at("/data/items");
        assertEquals(1, history.size());
        assertEquals(submission.toString(), history.get(0).path("submissionId").asText());
        assertFalse(history.get(0).has("document") || history.get(0).has("ownerId"));
        assertTrue(request(HttpMethod.GET, review + "history", other, null, null, 200).at("/data/items").isEmpty());
        request(HttpMethod.GET, "/api/studio/releases/info?submissionId=" + submission, owner, null, null, 404);
        request(HttpMethod.POST, "/api/studio/releases/listing", owner, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(java.util.Map.of("submissionId", submission, "expectedRevision", 0, "listed", true)), 404);
        for (int n = 0; n < 2; n++) {
            JsonNode result = request(HttpMethod.POST, review + "withdraw", owner,
                    MediaType.APPLICATION_JSON, withdraw, 200).path("data");
            assertEquals("WITHDRAWN", result.path("status").asText());
        }
        assertEquals("WITHDRAWN", request(HttpMethod.GET, status, owner, null, null, 200).at("/data/status").asText());
    }

    private UUID openEmpty(String token) throws IOException {
        JsonNode index = request(HttpMethod.POST, VAULT + "open", token, null, null, 200).path("data");
        assertTrue(index.path("projects").isArray() && index.path("projects").isEmpty());
        return UUID.fromString(index.path("vaultId").asText());
    }

    private JsonNode login(String phone) throws IOException {
        // Numeric form fields stay in the body. Never log or attach phone, OTP or authentication data.
        byte[] recipient = ("phone=" + phone).getBytes(StandardCharsets.US_ASCII);
        request(HttpMethod.POST, "/api/sms/send", null, MediaType.APPLICATION_FORM_URLENCODED, recipient, 200);
        String code = inbox.received.remove(phone);
        assertTrue(code != null && code.matches("[0-9]{6}"));
        byte[] fields = ("phone=" + phone + "&code=" + code).getBytes(StandardCharsets.US_ASCII);
        JsonNode login = request(HttpMethod.POST, "/api/login/phone", null,
                MediaType.APPLICATION_FORM_URLENCODED, fields, 200);
        assertTrue(login.path("data").path("id").asLong() > 0);
        assertTrue(login.path("token").isTextual() && !login.path("token").asText().isBlank());
        // A consumed code cannot establish another session.
        JsonNode replay = request(HttpMethod.POST, "/api/login/phone", null,
                MediaType.APPLICATION_FORM_URLENCODED, fields, 500);
        assertTrue("验证码错误或已过期".equals(replay.path("msg").asText()));
        assertFalse(replay.has("token"));
        return login;
    }

    private JsonNode request(HttpMethod method, String path, String token, MediaType type, byte[] body,
                             int expectedCode) throws IOException {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        if (type != null) headers.setContentType(type);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        var response = http.exchange(path, method, new HttpEntity<>(body, headers), byte[].class);
        String endpoint = method + " " + path.split("\\?", 2)[0];
        assertEquals(expectedCode == 401 ? 401 : 200, response.getStatusCode().value(), endpoint);
        assertNotNull(response.getBody(), endpoint);
        JsonNode envelope = JSON.readTree(response.getBody());
        assertEquals(expectedCode, envelope.path("code").asInt(-1), endpoint);
        if (expectedCode != 200) assertFalse(envelope.has("data"), endpoint);
        return envelope;
    }
}
