package com.chengyinhub.business.it;

import com.chengyinhub.RuoYiApplication;
import com.chengyinhub.business.service.support.CanonicalDigest;
import com.chengyinhub.business.service.support.StudioChannelService;
import com.chengyinhub.business.service.support.StudioStationCompilerTest;
import com.chengyinhub.framework.web.service.SmsCodeSender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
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
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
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

    @Test @Order(1) void anonymousRejectedAndPhoneLoginKeepsStudioVaultsPrivate() throws Exception {
        byte[] document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-platform.json")) {
            assertNotNull(stream);
            document = stream.readAllBytes();
        }
        request(HttpMethod.POST, PREVIEW, null, DOCUMENT, document, 401);
        request(HttpMethod.POST, VAULT + "open", null, null, null, 401);

        // Same synthetic prefix as StudioPublisherMapperMySqlIT, delivered only to OfflineCarrier.
        JsonNode first = login("13" + "0".repeat(8) + "1");
        JsonNode second = login("10000000002");
        assertTrue(first.path("data").path("id").asLong() != second.path("data").path("id").asLong());
        String owner = first.path("token").asText();
        String other = second.path("token").asText();
        assertFalse(owner.equals(other));
        verifySitePhotoScope(owner, other, first.path("data").path("id").asLong());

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

        String directory = "/api/studio/directory/";
        request(HttpMethod.GET, "/api/studio/catalog", null, null, null, 401);
        var catalog = request(HttpMethod.GET, "/api/studio/catalog", owner, null, null, 200).path("data");
        assertEquals(59, catalog.size());
        var keys = new java.util.HashSet<String>();
        for (var item : catalog) {
            assertTrue(keys.add(item.path("key").textValue()));
            assertEquals(1, item.path("version").asInt());
        }
        assertEquals(42, keys.stream().filter(k -> k.startsWith("kit.")).count());
        request(HttpMethod.GET, publisher + "status", null, null, null, 401);
        JsonNode grant = request(HttpMethod.GET, publisher + "status", owner, null, null, 200).path("data");
        assertEquals("NONE", grant.path("status").asText());
        assertFalse(grant.path("identityRegistered").asBoolean(true));
        byte[] apply = JSON.writeValueAsBytes(java.util.Map.of("requestId", UUID.randomUUID(),
                "accepted", true, "expectedGrantId", 0));
        request(HttpMethod.POST, publisher + "apply", owner, MediaType.APPLICATION_JSON, apply, 403);
        assertEquals(grant, request(HttpMethod.GET, publisher + "status", owner, null, null, 200).path("data"));
        registerAndWithdrawOwnPublisherApplication(publisher, owner, other, grant);
        request(HttpMethod.GET, directory + "my-clips", null, null, null, 401);
        request(HttpMethod.GET, directory + "clip?teamId=1&roomId=" + UUID.randomUUID()
                + "&revision=0&scene=1&offset=0", null, null, null, 401);
        request(HttpMethod.GET, directory + "signing", null, null, null, 401);
        var readiness = get(directory + "signing", owner);
        assertEquals(1, readiness.size());
        assertEquals("unsigned", readiness.path("proof").textValue());
        request(HttpMethod.GET, directory + "list?region=CN", null, null, null, 401);
        request(HttpMethod.GET, directory + "list?region=invalid", owner, null, null, 400);
        for (var sample : StudioStoryPlayProbe.manuscripts()) {
            var inspected = request(HttpMethod.POST, PREVIEW, owner, DOCUMENT, sample.getContentAsByteArray(), 200).path("data");
            assertTrue(inspected.path("playable").asBoolean(), sample.getFilename());
            assertEquals(4, inspected.path("paths").size());
            assertEquals(24, inspected.path("complexity").path("scenes").asInt());
            for (var route : inspected.path("paths")) assertEquals(20, route.path("scenes").size());
        }
        UUID mine = openEmpty(owner);
        UUID theirs = openEmpty(other);
        assertFalse(mine.equals(theirs));
        UUID project = UUID.randomUUID();
        String key = "?vaultId=" + mine + "&projectId=" + project;
        String write = VAULT + "save" + key + "&expectedRevision=0&requestId=" + UUID.randomUUID();
        JsonNode saved = request(HttpMethod.POST, write, owner, DOCUMENT, document, 200).path("data");
        long canWrite = System.nanoTime() + java.util.concurrent.TimeUnit.MILLISECONDS.toNanos(3100);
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
        assertTrue(project.toString().equalsIgnoreCase(copy.at("/adaptation/projectId").asText()));
        assertFalse(copy.path("adaptation").hasNonNull("source"));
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
        for (String actor : List.of(owner, other)) {
            request(HttpMethod.GET, directory + "status?submissionId=" + submission, actor, null, null, 404);
            request(HttpMethod.GET, directory + "history?submissionId=" + submission, actor, null, null, 404);
            request(HttpMethod.GET, "/api/studio/public-review/status?submissionId=" + submission, actor, null, null, 404);
        }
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
        String manuscript = review + "copy?submissionId=" + submission;
        request(HttpMethod.GET, manuscript, null, null, null, 401);
        request(HttpMethod.GET, manuscript, other, null, null, 404);
        var original = get(manuscript, owner);
        assertTrue(original.path("document").asText().equals(new String(document, StandardCharsets.UTF_8)));
        assertEquals(pending.path("digest"), original.path("digest"));
        assertFalse(original.has("reviewerId") || original.has("ownerId"));
        request(HttpMethod.GET, "/api/studio/trial/status?submissionId=" + submission, owner, null, null, 403);
        byte[] revision;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/wintergarden.json")) {
            assertNotNull(stream);
            revision = stream.readAllBytes();
        }
        UUID newProject = UUID.randomUUID();
        String save = VAULT + "save?vaultId=" + mine + "&projectId=" + newProject + "&expectedRevision=0&requestId=" + UUID.randomUUID();
        // Respect the actual vault cooldown. Do not change its clock or clear any counter.
        java.util.concurrent.TimeUnit.NANOSECONDS.sleep(Math.max(0, canWrite - System.nanoTime()));
        request(HttpMethod.POST, save, owner, DOCUMENT, revision, 200);
        String newDigest = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(revision));
        var next = Map.of("baseId", submission, "baseDigest", original.path("digest").asText(), "vaultId", mine,
                "projectId", newProject, "version", 1, "digest", newDigest, "requestId", UUID.randomUUID());
        post(review + "revise", other, next, 404);
        var updated = post(review + "revise", owner, next, 200);
        assertEquals("PENDING", updated.path("status").asText());
        assertEquals(2, updated.path("version").asInt());
        assertEquals(newDigest, updated.path("digest").asText());
        assertEquals(updated, post(review + "revise", owner, next, 200));
        assertEquals(updated, get(review + "status" + key + "&version=2", owner));
        assertEquals("WITHDRAWN", get(status, owner).path("status").asText());
        var stale = new java.util.HashMap<String, Object>(next);
        stale.put("requestId", UUID.randomUUID());
        post(review + "revise", owner, stale, 409);

        // A different manuscript and project: compare only the server's retained copies.
        byte[] otherStory;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/lowtide.json")) {
            assertNotNull(stream);
            otherStory = stream.readAllBytes();
        }
        UUID separate = UUID.randomUUID();
        java.util.concurrent.TimeUnit.MILLISECONDS.sleep(3100);
        JsonNode savedStory = request(HttpMethod.POST, VAULT + "save?vaultId=" + mine + "&projectId=" + separate
                + "&expectedRevision=0&requestId=" + UUID.randomUUID(), owner, DOCUMENT, otherStory, 200).path("data");
        assertEquals(separate.toString(), savedStory.path("projectId").asText());
        assertEquals(1, savedStory.path("currentVersion").asInt());
        var separateSubmission = post(review + "submit", owner, Map.of("vaultId", mine, "projectId", separate,
                "version", 1, "requestId", UUID.randomUUID()), 200);
        UUID reference = UUID.fromString(separateSubmission.path("submissionId").asText());
        UUID candidate = UUID.fromString(updated.path("submissionId").asText());
        assertFalse(reference.equals(candidate));
        String compare = review + "compare?referenceId=" + reference + "&candidateId=";
        request(HttpMethod.GET, compare + candidate, other, null, null, 404);
        var same = get(compare + candidate, owner);
        assertEquals(7, same.size());
        assertEquals(reference.toString(), same.path("referenceId").asText());
        assertEquals(candidate.toString(), same.path("candidateId").asText());
        assertEquals(24, same.path("referenceScenes").asInt());
        assertEquals(24, same.path("candidateScenes").asInt());
        assertTrue(same.path("sameLayout").asBoolean());
        assertFalse(same.path("sameDocument").asBoolean(true));
        assertTrue(same.path("changedScenes").isArray() && same.path("changedScenes").isEmpty());
        var changed = get(compare + submission, owner);
        assertEquals(14, changed.path("candidateScenes").asInt());
        assertFalse(changed.path("sameLayout").asBoolean(true));
        assertTrue(changed.path("changedScenes").isArray() && changed.path("changedScenes").size() >= 10);
    }

    private void registerAndWithdrawOwnPublisherApplication(String publisher, String owner, String other,
                                                             JsonNode original) throws Exception {
        // LocalInitializer has already checked the disposable MySQL schema, Redis and loopback fence.
        assertEquals("github-hosted", System.getenv("RUNNER_ENVIRONMENT"));
        String identity = "/api/publisher/identity";
        String status = publisher + "status";
        assertTrue(original.equals(get(status, other)));
        assertRegistration(identity, owner, false);
        assertRegistration(identity, other, false);

        var registration = JSON.createObjectNode().put("realName", "测试主理人").put("idCard", syntheticDocument(29))
                .put("source", "topic_publish").put("consent", false);
        // This older controller returns AjaxResult.error (business 500) for a missing consent.
        JsonNode denied = request(HttpMethod.POST, identity, owner, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(registration), 500);
        assertTrue(denied.path("msg").asText().contains("勾选同意"));
        assertRegistration(identity, owner, false);
        assertTrue(original.equals(get(status, owner)));
        JsonNode saved = post(identity, owner, registration.put("consent", true), 200);
        assertTrue(saved.size() == 1 && saved.path("registered").isBoolean() && saved.path("registered").booleanValue());
        assertRegistration(identity, owner, true);
        assertRegistration(identity, other, false);

        var registered = registeredStatus(status, owner);
        assertEquals("NONE", registered.path("status").asText());
        assertEquals(0, registered.path("grantId").asLong(-1));
        assertTrue(original.equals(get(status, other)));

        var application = JSON.createObjectNode().put("requestId", UUID.randomUUID().toString())
                .put("expectedGrantId", 0).put("accepted", false);
        post(publisher + "apply", owner, application, 400);
        assertTrue(registered.equals(get(status, owner)));
        application.put("accepted", true);
        JsonNode pending = post(publisher + "apply", owner, application, 200);
        long grantId = pending.path("grantId").asLong();
        assertTrue(grantId > 0 && pending.path("identityRegistered").asBoolean());
        assertEquals("PENDING", pending.path("status").asText());
        assertTrue(pending.path("appliedAt").asLong() > 0 && !pending.hasNonNull("expiresAt"));
        assertTrue(pending.equals(get(status, owner)));
        assertTrue(pending.equals(post(publisher + "apply", owner, application, 200)));

        var withdraw = Map.of("requestId", UUID.randomUUID(), "grantId", grantId, "expectedStatus", "PENDING");
        post(publisher + "withdraw", other, withdraw, 404);
        assertTrue(original.equals(get(status, other)));
        assertTrue(pending.equals(get(status, owner)));
        JsonNode withdrawn = post(publisher + "withdraw", owner, withdraw, 200);
        assertEquals("WITHDRAWN", withdrawn.path("status").asText());
        assertEquals(grantId, withdrawn.path("grantId").asLong());
        assertTrue(withdrawn.path("identityRegistered").asBoolean() && !withdrawn.hasNonNull("expiresAt"));
        assertTrue(withdrawn.equals(get(status, owner)));
        assertTrue(withdrawn.equals(post(publisher + "withdraw", owner, withdraw, 200)));
        // A delayed replay of the accepted application must not create another pending application.
        assertTrue(withdrawn.equals(post(publisher + "apply", owner, application, 200)));
        assertTrue(withdrawn.equals(get(status, owner)));
        assertTrue(original.equals(get(status, other)));

        // An offline SMS login alone need not meet the stricter publisher phone rule.
        post(identity, other, registration.put("idCard", syntheticDocument(28)), 200);
        assertRegistration(identity, other, true);
        var ineligible = registeredStatus(status, other);
        post(publisher + "apply", other, application.put("requestId", UUID.randomUUID().toString()), 403);
        assertTrue(ineligible.equals(get(status, other)));
    }

    private JsonNode registeredStatus(String status, String member) throws Exception {
        // consent_time is DATETIME(0). The status query rejects even a fractional second in the future.
        JsonNode registered = get(status, member);
        for (int retry = 0; retry < 6 && !registered.path("identityRegistered").asBoolean(); retry++) {
            Thread.sleep(150);
            registered = get(status, member);
        }
        assertTrue(registered.path("identityRegistered").asBoolean());
        return registered;
    }

    private static String syntheticDocument(int day) {
        // Follow the existing synthetic registration fixture without an assignable region or sequence.
        // Only format and explicit consent are tested. No external identity verification or approval.
        String stem = "0".repeat(6) + java.time.LocalDate.of(2000, 2, day)
                .format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE) + "0".repeat(3);
        return "0123456789X".chars().mapToObj(c -> stem + (char) c)
                .filter(com.chengyinhub.common.utils.IdCardUtils::isValid).findFirst().orElseThrow();
    }

    private void assertRegistration(String identity, String member, boolean expected) throws IOException {
        JsonNode result = request(HttpMethod.POST, identity + "/status", member, null, null, 200).path("data");
        assertTrue(result.size() == 1 && result.path("registered").isBoolean());
        assertEquals(expected, result.path("registered").booleanValue());
    }

    @Autowired private org.springframework.context.ApplicationContext projectionContext;

    @Test @Order(2) void approvedInputComponentCreatesPrivateCmsProjectionAndRollsBack() throws IOException {
        JsonNode author = login("10000000009");
        byte[] document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-platform.json")) {
            assertNotNull(stream);
            document = stream.readAllBytes();
        }
        JsonNode report = request(HttpMethod.POST, PREVIEW, author.path("token").asText(),
                DOCUMENT, document, 200).path("data");
        assertTrue(report.path("playable").asBoolean());
        StudioCmsProjectionProbe.verify(projectionContext, author.path("data").path("id").asLong(), document);
    }

    private UUID openEmpty(String token) throws IOException {
        JsonNode index = request(HttpMethod.POST, VAULT + "open", token, null, null, 200).path("data");
        assertTrue(index.path("projects").isArray() && index.path("projects").isEmpty());
        return UUID.fromString(index.path("vaultId").asText());
    }

    @Test @Order(3) void twoAccountsJoinFreeTrialCooperateAndLoseAccessOnExit() throws Exception {
        String crew = "/api/studio/crew/";
        String channel = "/api/studio/channel/";
        String captain = login("10000000003").path("token").asText();
        String partner = login("10000000004").path("token").asText();
        var creation = Map.of("requestId", UUID.randomUUID());
        post(crew + "create", null, creation, 401);
        JsonNode issued = post(crew + "create", captain, creation, 200);
        long team = issued.path("teamId").asLong(), conversation = issued.path("conversationId").asLong();
        assertTrue(team > 0 && conversation > 0 && issued.path("leader").asBoolean());
        assertEquals(team, post(crew + "create", captain, creation, 200).path("teamId").asLong());
        assertEquals(team, get(crew + "status?teamId=0", captain).path("teamId").asLong());
        String status = crew + "status?teamId=" + team;
        request(HttpMethod.GET, status, partner, null, null, 404);
        var invite = Map.of("code", issued.path("code").asText());
        assertTrue(invite.get("code").matches("[2-9A-HJ-NP-Z]{10}"));
        var joined = post(crew + "join", partner, invite, 200);
        assertEquals(team, joined.path("teamId").asLong());
        assertEquals(conversation, joined.path("conversationId").asLong());
        assertFalse(joined.path("leader").asBoolean(true));
        assertFalse(joined.hasNonNull("code"));
        assertEquals(2, get(status, captain).path("count").asInt());
        assertEquals(2, post(crew + "join", partner, invite, 200).path("count").asInt());
        String im = "/api/im/";
        var summary = get(im + "ingame/summary?scope=team&team_id=" + team, partner);
        assertEquals(conversation, summary.path("conversationId").asLong());
        assertEquals("team_" + team, summary.path("bizKey").asText());
        var resolved = form(im + "ingame/resolve", partner, "scope=team&team_id=" + team, 200);
        assertEquals(conversation, resolved.path("conversationId").asLong());
        String target = "conversation_id=" + conversation;
        String note = target + "&msg_type=1&content=blue+bridge&client_message_id=" + UUID.randomUUID();
        // An SMS-only account has no WeChat moderation identity. Never publish unchecked text.
        JsonNode held = request(HttpMethod.POST, im + "send", captain,
                MediaType.APPLICATION_FORM_URLENCODED, note.getBytes(StandardCharsets.UTF_8), 500);
        assertEquals(com.chengyinhub.business.service.IWxContentSecurityService.MSG_UNAVAILABLE,
                held.path("msg").asText());
        var initial = form(im + "messages", partner, target, 200).path("list");
        assertTrue(initial.isArray());
        assertFalse(initial.findValuesAsText("content").contains("blue bridge"));

        String phrases = crew + "phrases";
        request(HttpMethod.GET, phrases, null, null, null, 401);
        var catalog = get(phrases, captain).path("items");
        var compare = catalog.get(0);
        assertEquals("BUILTIN", compare.path("status").asText());
        assertEquals("compare-clues", compare.path("id").asText());
        var suggestion = Map.of("text", "先从岸边的小桥开始吧。", "requestId", UUID.randomUUID());
        var pendingItems = post(phrases + "/suggest", captain, suggestion, 200).path("items");
        assertEquals(pendingItems, post(phrases + "/suggest", captain, suggestion, 200).path("items"));
        assertEquals(catalog.size() + 1, pendingItems.size());
        var pendingPhrase = pendingItems.get(catalog.size());
        assertEquals("PENDING", pendingPhrase.path("status").asText());
        assertEquals(suggestion.get("text"), pendingPhrase.path("text").asText());
        assertEquals(catalog, get(phrases, partner).path("items"));
        var rejected = Map.of("teamId", team, "conversationId", conversation, "requestId", UUID.randomUUID(),
                "phraseId", pendingPhrase.path("id").asText());
        post(phrases + "/send", captain, rejected, 404);
        post(phrases + "/send", partner, rejected, 404);
        var say = Map.of("teamId", team, "conversationId", conversation, "requestId", UUID.randomUUID(),
                "phraseId", compare.path("id").asText());
        var changed = new java.util.HashMap<String, Object>(say);
        changed.put("text", "unreviewed");
        post(phrases + "/send", captain, changed, 400);
        long messageId = post(phrases + "/send", captain, say, 200).path("messageId").asLong();
        assertTrue(messageId > 0);
        assertEquals(messageId, post(phrases + "/send", captain, say, 200).path("messageId").asLong());
        changed.remove("text");
        changed.put("phraseId", catalog.get(1).path("id").asText());
        post(phrases + "/send", captain, changed, 409);
        var history = form(im + "messages", partner, target, 200).path("list");
        int receivedMessages = 0;
        for (var row : history) {
            assertNotEquals(suggestion.get("text"), row.path("content").asText());
            if (row.path("id").asLong() == messageId) {
                assertEquals(conversation, row.path("conversationId").asLong());
                assertEquals(compare.path("text").asText(), row.path("content").asText());
                receivedMessages++;
            }
        }
        assertEquals(1, receivedMessages);

        // Short rehearsal using two original scenes from the same import users receive.
        JsonNode source;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/lowtide.json")) {
            assertNotNull(stream);
            source = JSON.readTree(stream);
        }
        var story = (com.fasterxml.jackson.databind.node.ObjectNode) source.path("story");
        var kit = story.path("scenes").get(0);
        var puzzle = story.path("scenes").get(5);
        story.putArray("scenes").add(kit).add(puzzle);
        String start = channel + "start?teamId=" + team + "&requestId=" + UUID.randomUUID();
        String state = channel + "state?teamId=" + team;
        byte[] document = JSON.writeValueAsBytes(source);
        request(HttpMethod.POST, start, partner, DOCUMENT, document, 404);
        var opened = request(HttpMethod.POST, start, captain, DOCUMENT, document, 200).path("data");
        var room = UUID.fromString(opened.path("roomId").asText());
        var leaderView = get(state, captain);
        var peerView = get(state, partner);
        assertEquals(room.toString(), peerView.path("roomId").asText());
        assertEquals("paper", peerView.path("style").asText());
        assertEquals(leaderView.path("style"), peerView.path("style"));
        int a = leaderView.path("mySlot").asInt(), b = peerView.path("mySlot").asInt();
        assertTrue(a > 0 && b > 0 && a != b);
        assertEquals(b, leaderView.path("peers").get(0).path("slot").asInt());
        assertEquals("trueFalse", leaderView.path("kit").path("kind").asText());
        assertFalse(leaderView.path("kit").has("clueB"));
        int revision = leaderView.path("revision").asInt(-1);
        assertEquals(0, revision);
        var challenge = UUID.fromString(leaderView.path("kit").path("challengeId").asText());
        String correct = kit.path("clueB").asText();
        int choice = leaderView.path("kit").path("cards").get(0).asText().equals(correct) ? 0 : 1;
        String answer = "kit1:" + JSON.writeValueAsString(Map.of("challengeId", challenge,
                "values", List.of(Integer.toString(choice))));
        String wrong = "kit1:" + JSON.writeValueAsString(Map.of("challengeId", challenge,
                "values", List.of(Integer.toString(1 - choice))));
        post(channel + "answer", captain, Map.of("teamId", team, "roomId", room, "revision", revision,
                "requestId", UUID.randomUUID(), "answer", wrong), 422);
        assertEquals(revision, get(state, captain).path("revision").asInt(-1));
        UUID sent = UUID.randomUUID();
        var move = Map.of("teamId", team, "roomId", room, "revision", revision, "requestId", sent, "answer", answer);
        post(channel + "answer", captain, move, 200);
        assertEquals(sent.toString(), post(channel + "answer", captain, move, 200).path("lastAnswerRequestId").asText());
        leaderView = get(state, captain);
        peerView = get(state, partner);
        assertEquals("partners", leaderView.path("game").asText());
        assertEquals(puzzle.path("clueA").asText(), leaderView.path("clue").asText());
        assertEquals(puzzle.path("clueB").asText(), peerView.path("clue").asText());
        assertFalse(leaderView.toString().contains(puzzle.path("clueB").asText()));
        assertFalse(peerView.toString().contains(puzzle.path("clueA").asText()));
        revision = leaderView.path("revision").asInt();
        var greeting = Map.of("teamId", team, "roomId", room, "revision", revision, "requestId", UUID.randomUUID(),
                "kind", "thanks", "toSlot", b);
        post(channel + "signal", captain, greeting, 200);
        post(channel + "signal", captain, greeting, 200);
        var received = get(state, partner);
        assertEquals(revision, received.path("revision").asInt());
        assertEquals(1, received.path("signals").size());
        assertEquals("thanks", received.path("signals").get(0).path("kind").asText());

        // Discuss a public candidate, never serialize the other seat's private evidence or advance the answer.
        assertTrue(leaderView.path("discussionEnabled").asBoolean());
        assertTrue(peerView.path("discussionEnabled").asBoolean());
        assertEquals(leaderView.path("options"), peerView.path("options"));
        assertTrue(leaderView.path("options").size() >= 2);
        UUID discussionId = UUID.randomUUID();
        var optionCheck = Map.of("teamId", team, "roomId", room, "revision", revision, "requestId", discussionId,
                "kind", "hint", "toSlot", b, "option", 1);
        var sentNote = post(channel + "signal", captain, optionCheck, 200);
        assertEquals(revision, sentNote.path("revision").asInt(-1));
        assertEquals(sentNote.path("signals"), post(channel + "signal", captain, optionCheck, 200).path("signals"));
        post(channel + "signal", captain, Map.of("teamId", team, "roomId", room, "revision", revision, "requestId", discussionId,
                "kind", "hint", "toSlot", b, "option", 2), 409);
        var compared = get(state, partner);
        assertEquals(2, compared.path("signals").size());
        assertEquals(1, compared.at("/signals/1/option").intValue());
        assertEquals("hint", compared.at("/signals/1/kind").textValue());
        assertEquals(sentNote.at("/signals/1/id"), compared.at("/signals/1/id"));
        assertFalse(compared.toString().contains(puzzle.path("clueA").asText()));
        var partnerChoice = Map.of("teamId", team, "roomId", room, "revision", revision, "requestId", UUID.randomUUID(),
                "kind", "ready", "toSlot", a, "option", 2);
        assertEquals(revision, post(channel + "signal", partner, partnerChoice, 200).path("revision").asInt(-1));

        String pair = "/api/studio/companion/state?teamId=" + team + "&roomId=" + room + "&slot=";
        var pairing = get(pair + b, captain);
        var act = "/api/studio/companion/act";
        var offer = Map.of("teamId", team, "roomId", room, "slot", b, "scope", pairing.path("scope").asText(),
                "expectedRevision", pairing.path("revision").asInt(), "feature", "ROLE", "action", "OFFER");
        post(act, captain, offer, 200);
        var pending = get(pair + a, partner);
        assertEquals("RECEIVED", pending.path("role").asText());
        post(act, partner, Map.of("teamId", team, "roomId", room, "slot", a, "scope", pending.path("scope").asText(),
                "expectedRevision", pending.path("revision").asInt(), "feature", "ROLE", "action", "ACCEPT"), 200);
        assertEquals("MUTUAL", get(pair + b, captain).path("role").asText());
        post(act, captain, offer, 409);

        String solution = puzzle.path("items").asText().lines().findFirst().orElseThrow();
        var first = Map.of("teamId", team, "roomId", room, "revision", revision,
                "requestId", UUID.randomUUID(), "answer", solution);
        post(channel + "answer", captain, first, 200);
        var waiting = get(state, captain);
        assertTrue(waiting.path("waiting").asBoolean());
        assertFalse(waiting.path("finished").asBoolean(true));
        assertEquals(3, waiting.path("signals").size());
        assertEquals(2, waiting.at("/signals/2/option").intValue());
        assertEquals("ready", waiting.at("/signals/2/kind").textValue());
        assertFalse(waiting.toString().contains(puzzle.path("clueB").asText()));
        int secondRevision = waiting.path("revision").asInt();
        var second = Map.of("teamId", team, "roomId", room, "revision", secondRevision,
                "requestId", UUID.randomUUID(), "answer", solution);
        post(channel + "answer", captain, second, 409);
        post(channel + "answer", partner, second, 200);
        assertTrue(get(state, captain).path("finished").asBoolean());
        var finishedRoom = get(state, partner);
        assertTrue(finishedRoom.path("finished").asBoolean());
        assertEquals(1, finishedRoom.path("signals").size());
        assertEquals("thanks", finishedRoom.at("/signals/0/kind").textValue());
        assertEquals(finishedRoom.path("signals"), post(channel + "signal", partner, partnerChoice, 200).path("signals"));
        var version = verifyMemoryIsolation(captain, partner, team, room, finishedRoom.path("revision").asInt());
        new StudioStoryPlayProbe(this::request, team, captain, partner).exercise(room);
        assertTrue(post(crew + "leave", partner, Map.of("teamId", team), 200).path("left").asBoolean());
        String memory = "/api/studio/memory/";
        var deletion = Map.of("expectedVersion", version);
        var cleared = post(memory + "clear", partner, deletion, 200);
        assertNotEquals(version, UUID.fromString(cleared.path("version").asText()));
        assertEquals(cleared, post(memory + "read", partner, Map.of(), 200));
        post(memory + "clear", partner, deletion, 409);
        request(HttpMethod.GET, state, partner, null, null, 404);
        request(HttpMethod.GET, pair + a, partner, null, null, 404);
        assertFalse(get(im + "ingame/summary?scope=team&team_id=" + team, partner).path("exists").asBoolean(true));
        form(im + "ingame/resolve", partner, "scope=team&team_id=" + team, 404);
        form(im + "send", partner, target + "&msg_type=1&content=left&client_message_id=" + UUID.randomUUID(), 403);
        post(phrases + "/send", partner, say, 404);
        post(crew + "join", partner, invite, 404);
        assertEquals(1, get(status, captain).path("count").asInt());
        post(crew + "leave", captain, Map.of("teamId", team), 200);
        request(HttpMethod.GET, state, captain, null, null, 404);
        request(HttpMethod.GET, status, captain, null, null, 404);
    }

    private void verifySitePhotoScope(String owner, String other, long ownerId) throws IOException {
        String path = "/api/studio/sites/photos";
        request(HttpMethod.GET, path, null, null, null, 401);
        for (String member : List.of(owner, other)) {
            var page = get(path, member);
            assertTrue(page.path("items").isArray() && page.path("items").isEmpty());
            assertFalse(page.hasNonNull("nextBeforeId"));
            assertEquals(page, get(path + "?beforeId=1", member));
            for (int before : List.of(0, -1))
                request(HttpMethod.GET, path + "?beforeId=" + before, member, null, null, 400);
        }
        // Both accounts are empty. Extra query parameters cannot substitute the authenticated member.
        assertEquals(get(path, other), get(path + "?owner=" + ownerId + "&memberId=" + ownerId, other));
    }

    // The unsigned controls above must run before configuring the ephemeral TEST signer.
    @Test @Order(4) void independentReviewPublishesSignedStoryAndRevocationBlocksNewRooms() throws Exception {
        var auditors = StudioReviewerFixture.login(projectionContext, this::request);
        assertEquals(2, auditors.size());
        // Only after StudioReviewerFixture's hosted job, loopback and fresh database checks.
        // Synthetic catalog metadata only. No arrival, photograph, review, gameplay or award records.
        var catalog = projectionContext.getBean(org.springframework.jdbc.core.JdbcTemplate.class);
        assertEquals(1, catalog.update("""
                insert into roam_poi(name,type,status,city_code,address,lat,lng,radius_m,tags,xp)
                values (?,1,1,'SH',?,31.200000,121.400000,80,'["roam:seed:v1:studio-it-week"]',0)
                """, StudioPublishingHttpProbe.PAVILION, StudioPublishingHttpProbe.ADDRESS));
        String reviewer = auditors.getFirst(), appealReviewer = auditors.getLast();
        var channel = projectionContext.getBean(StudioChannelService.class);
        var pin = StudioStationCompilerTest.configureTestSigner(channel);
        String owner = login("13" + "0".repeat(8) + "5").path("token").asText();
        // Reporter and creator must each satisfy the operator independence check.
        String captain = login("13" + "0".repeat(8) + "6").path("token").asText();
        String partner = login("13" + "0".repeat(8) + "7").path("token").asText();
        assertEquals(5, new java.util.HashSet<>(List.of(owner, captain, partner, reviewer, appealReviewer)).size());
        String identity = "/api/publisher/identity";
        assertRegistration(identity, owner, false);
        JsonNode accepted = post(identity, owner, Map.of("realName", "测试创作者", "idCard", syntheticDocument(27),
                "source", "topic_publish", "consent", true), 200);
        assertTrue(accepted.path("registered").asBoolean());
        assertRegistration(identity, owner, true);
        assertEquals("NONE", registeredStatus("/api/studio/publisher/status", owner).path("status").asText());

        checkAuthorSchemas(owner);
        var first = new StudioPublishingHttpProbe(this::request, owner, captain, reviewer);
        var firstTeam = new StudioPublishedTeamProbe(this::request, captain, partner, pin);
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/lowtide.json")) {
            assertNotNull(stream);
            var original = stream.readAllBytes();
            firstTeam.play(first.publish(original, null), original, null);
        }
        verifyReviewedTeamPhrase(captain, partner, reviewer);
        var firstCard = verifyCard(captain, partner, firstTeam.finishContext());
        var adopted = verifyAdaptation(first, owner, captain, partner);
        first.checkJourney();
        var roomReport = first.report(partner, captain, firstTeam.reportRoom(), "BROKEN");
        // Separate real per-member request windows and the vault's cross-project cooldown.
        java.util.concurrent.TimeUnit.SECONDS.sleep(61);
        byte[] document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio24/shadowstage.json")) {
            assertNotNull(stream);
            document = stream.readAllBytes();
        }
        var publishing = new StudioPublishingHttpProbe(this::request, owner, captain, reviewer);
        publishing.publish(document, first);
        var oldReport = publishing.report(captain, partner, Map.of(), "RIGHTS");
        publishing.relist();
        // A new distribution of the same approved bytes has the same review ID.
        // A decision for the old batch must not revoke that approval.
        oldReport.decide("STALE");
        var card = publishing.checkVisible();
        var team = new StudioPublishedTeamProbe(this::request, captain, partner, pin);
        team.play(card, document, firstTeam);
        // The first room has been replaced, while the first card belongs to the member.
        assertTrue(firstCard.equals(post("/api/studio/memory/cards", captain,
                Map.of("cardId", firstCard.path("cardId").asText()), 200).at("/items/0")));
        checkCardErasure(captain, team.finishContext(), firstCard);
        publishing.checkJourney();
        first.checkJourney();
        team.rejectPriorRoomEvidence();
        var currentReport = publishing.report(partner, captain, team.reportRoom(), "PRIVACY");
        currentReport.decide("DISMISSED");
        oldReport.checkStatus("STALE");
        first.checkVisible();
        publishing.checkVisible();
        roomReport.decide("REVOKED");
        first.checkRevoked("REVOKED");
        assertTrue(adopted.origin().equals(post("/api/studio/adaptation/origin", captain,
                Map.of("projectId", adopted.origin().path("projectId").asText()), 200)));
        // The original release is now revoked. The same pending submission must still carry its credit.
        first.checkDerivedReview(adopted.submissionId(), adopted.digest(), adopted.origin());
        publishing.checkVisible();
        team.afterVersionBlock();
        var reinstated = first.appeal(appealReviewer);
        roomReport.checkStatus("REVOKED");
        assertTrue(card.equals(publishing.checkVisible()));
        // A separate pair keeps the two archived manuscripts and their live room unchanged.
        team.awaitLaunchWindow();
        // The final two suffixes in this test prefix belong to StudioReviewerFixture, not players.
        String reader = login("13" + "0".repeat(8) + "2").path("token").asText();
        String peer = login("13" + "0".repeat(8) + "3").path("token").asText();
        assertEquals(7, new java.util.HashSet<>(List.of(owner, captain, partner, reviewer, appealReviewer,
                reader, peer)).size());
        var site = new StudioPublishingHttpProbe(this::request, owner, reader, reviewer);
        var challenge = new StudioPublishedTeamProbe(this::request, reader, peer, pin);
        var weekly = site.publishSite(first, publishing);
        challenge.playWeekly(weekly, appealReviewer);
        site.closeSite(weekly);
        challenge.checkWeeklyClosure(weekly);
        // Respect the real launch limit (six per captain per minute) and the vault write cooldown.
        java.util.concurrent.TimeUnit.SECONDS.sleep(61);
        var dawn = new StudioPublishingHttpProbe(this::request, owner, reader, reviewer);
        var nextRun = new StudioPublishedTeamProbe(this::request, reader, peer, pin);
        try (var fixture = getClass().getResourceAsStream("/fixtures/studio24/dawn.json")) {
            assertNotNull(fixture);
            byte[] next = fixture.readAllBytes();
            var nextCard = dawn.publishDawn(next, site);
            nextRun.playDawn(nextCard, next, challenge);
        }
        site.checkJourney(2);
        dawn.checkJourney();
        publishing.revoke(first);
        dawn.checkRevoked("INVALIDATED");
        site.checkRevoked("INVALIDATED", dawn);
        nextRun.afterDawnRevocation();
        challenge.checkWeeklyHistoryAfterExit();
        team.afterRevocation(reinstated);
        roomReport.checkStatus("REVOKED");
        currentReport.checkStatus("DISMISSED");
        currentReport.history(roomReport);
        oldReport.history();
    }

    private void verifyReviewedTeamPhrase(String captain, String partner, String reviewer) throws IOException {
        String api = "/api/studio/crew/phrases";
        String admin = "/business/studio/crew-phrases/";
        var team = get("/api/studio/crew/status?teamId=0", captain);
        long id = team.required("teamId").asLong(), conversation = team.required("conversationId").asLong();
        assertTrue(id > 0 && conversation > 0);
        assertEquals(conversation, get("/api/studio/crew/status?teamId=" + id, partner).required("conversationId").asLong());
        String text = "我们先按顺序说说各自的发现吧。";
        var pending = post(api + "/suggest", captain, Map.of("text", text, "requestId", UUID.randomUUID()), 200);
        var personal = pending.required("items").findParents("id").stream()
                .filter(x -> text.equals(x.path("text").asText())).toList();
        assertEquals(1, personal.size());
        assertEquals("PENDING", personal.getFirst().required("status").asText());
        String phrase = personal.getFirst().required("id").asText();
        var queue = get(admin + "queue?status=PENDING", reviewer).required("items");
        var exact = queue.findParents("phraseId").stream().filter(x -> phrase.equals(x.path("phraseId").asText())).toList();
        assertEquals(1, exact.size());
        var ticket = exact.getFirst();
        assertEquals(text, ticket.required("text").asText());
        assertEquals(CanonicalDigest.sha256Hex(text), ticket.required("digest").asText());
        var approval = Map.of("phraseId", phrase, "digest", ticket.get("digest"), "status", "APPROVED",
                "reason", "已核对测试队伍的协作短句", "requestId", UUID.randomUUID());
        var accepted = post(admin + "decide", reviewer, approval, 200);
        assertEquals("APPROVED", accepted.required("status").asText());
        assertEquals(accepted, post(admin + "decide", reviewer, approval, 200));
        assertTrue(get(api, captain).findParents("id").stream().anyMatch(item ->
                phrase.equals(item.path("id").asText()) && "APPROVED".equals(item.path("status").asText())));
        assertFalse(get(api, partner).findValuesAsText("id").contains(phrase));
        var send = Map.of("teamId", id, "conversationId", conversation, "requestId", UUID.randomUUID(), "phraseId", phrase);
        post(api + "/send", partner, send, 404);
        var message = post(api + "/send", captain, send, 200);
        long messageId = message.required("messageId").asLong();
        assertTrue(messageId > 0);
        assertEquals(message, post(api + "/send", captain, send, 200));
        var history = form("/api/im/messages", partner, "conversation_id=" + conversation, 200).required("list");
        assertEquals(1, history.findParents("id").stream().filter(row -> row.path("id").asLong() == messageId
                && row.path("conversationId").asLong() == conversation && text.equals(row.path("content").asText())).count());
        var withdraw = Map.of("phraseId", phrase, "digest", ticket.get("digest"), "status", "REJECTED",
                "reason", "该试局短句已停止使用", "requestId", UUID.randomUUID());
        assertEquals("REJECTED", post(admin + "decide", reviewer, withdraw, 200).required("status").asText());
        post(api + "/send", captain, Map.of("teamId", id, "conversationId", conversation,
                "requestId", UUID.randomUUID(), "phraseId", phrase), 404);
    }

    private record AdoptionReceipt(JsonNode origin, UUID submissionId, String digest) {}

    private AdoptionReceipt verifyAdaptation(StudioPublishingHttpProbe author, String owner, String player, String peer)
            throws IOException {
        String path = "/api/studio/adaptation/";
        var allow = author.permission(true, 0);
        var query = Map.of("workId", allow.get("workId"), "revision", allow.get("revision"), "region", "CN");
        post(path + "status", null, query, 401);
        var closed = post(path + "status", player, query, 200);
        assertFalse(closed.path("enabled").asBoolean(true));
        assertFalse(closed.path("mayAdopt").asBoolean(true));
        assertFalse(closed.has("digest") || closed.has("owner") || closed.has("submissionId"));
        post(path + "change", peer, allow, 404);
        var permit = post(path + "change", owner, allow, 200);
        assertTrue(permit.path("enabled").asBoolean() && !permit.path("mayAdopt").asBoolean(true));
        assertTrue(permit.equals(post(path + "change", owner, allow, 200)));
        var open = post(path + "status", player, query, 200);
        assertTrue(open.path("mayAdopt").asBoolean());
        int revision = open.path("licenseRevision").asInt();
        assertEquals(1, revision);
        var take = new java.util.HashMap<String, Object>(query);
        take.put("licenseRevision", revision);
        take.put("requestId", UUID.randomUUID());
        var template = post(path + "adopt", player, take, 200);
        assertTrue(template.equals(post(path + "adopt", player, take, 200)));
        assertEquals(5, template.size());
        assertEquals(24, template.path("layout").size());
        for (var item : template.path("layout"))
            assertTrue(item.asText().matches("(both|first|second)/[A-Za-z0-9.]+(/echo@[0-9]+)?"));
        assertTrue(template.path("source").equals(open.path("credit")));
        UUID project = UUID.fromString(template.path("projectId").asText());
        var lookup = Map.of("projectId", project);
        post(path + "origin", peer, lookup, 404);
        var origin = post(path + "origin", player, lookup, 200);
        assertTrue(origin.path("source").equals(template.path("source")));
        var stop = post(path + "change", owner, author.permission(false, revision), 200);
        assertFalse(stop.path("enabled").asBoolean(true));
        assertTrue(template.equals(post(path + "adopt", player, take, 200)));
        take.put("requestId", UUID.randomUUID());
        post(path + "adopt", peer, take, 409);
        // Supply a separately authored document. The adoption endpoint delivers only the skeleton.
        byte[] document;
        try (var resource = getClass().getResourceAsStream("/fixtures/studio24/wintergarden.json")) {
            assertNotNull(resource);
            document = resource.readAllBytes();
        }
        UUID vault = openEmpty(player);
        String key = "?vaultId=" + vault + "&projectId=" + project;
        String save = VAULT + "save" + key + "&expectedRevision=0&requestId=" + UUID.randomUUID();
        request(HttpMethod.POST, save, player, DOCUMENT, document, 409);
        request(HttpMethod.POST, save + "&adoptedProjectId=" + project, player, DOCUMENT, document, 200);
        var stored = get(VAULT + "read" + key + "&version=1", player);
        assertTrue(stored.path("adaptation").equals(origin));
        var submission = post("/api/studio/submissions/submit", player, Map.of("vaultId", vault,
                "projectId", project, "version", 1, "requestId", UUID.randomUUID()), 200);
        UUID child = UUID.fromString(submission.required("submissionId").asText());
        String digest = CanonicalDigest.sha256Hex(new String(document, StandardCharsets.UTF_8));
        assertTrue(project.toString().equals(submission.required("projectId").asText()));
        assertEquals("PENDING", submission.required("status").asText());
        assertTrue(digest.equals(submission.required("digest").asText()));
        String copy = "/api/studio/submissions/copy?submissionId=" + child;
        request(HttpMethod.GET, copy, peer, null, null, 404);
        request(HttpMethod.GET, copy, owner, null, null, 404); // source author has no right to the adopted manuscript
        var manuscript = get(copy, player);
        assertTrue(manuscript.path("adaptation").equals(origin));
        assertTrue(digest.equals(manuscript.required("digest").asText()));
        assertTrue(new String(document, StandardCharsets.UTF_8).equals(manuscript.required("document").textValue()));
        // The admin challenge uses ServletUtils.renderString (HTTP 200 + Ajax 401), unlike /api/.
        var headers = new HttpHeaders();
        headers.setBearerAuth(peer);
        var denied = http.exchange("/business/studio/submission-review/detail?submissionId=" + child,
                HttpMethod.GET, new HttpEntity<>(headers), byte[].class);
        assertEquals(200, denied.getStatusCode().value());
        assertNotNull(denied.getBody());
        var challenge = JSON.readTree(denied.getBody());
        assertEquals(401, challenge.required("code").asInt());
        assertFalse(challenge.has("data") || challenge.has("document") || challenge.has("source"));
        author.checkDerivedReview(child, digest, origin);
        return new AdoptionReceipt(origin, child, digest);
    }

    private void checkAuthorSchemas(String author) throws IOException {
        String path = PREVIEW + "/schema?version=";
        request(HttpMethod.GET, path + "2", null, null, null, 401);
        request(HttpMethod.GET, path + "3", author, null, null, 400);
        for (int version : List.of(1, 2)) {
            var schema = get(path + version, author);
            assertEquals("https://json-schema.org/draft/2020-12/schema", schema.path("$schema").asText());
            assertEquals("chein.studio/" + version, schema.at("/properties/format/const").asText());
            assertEquals(59, schema.path("x-chein-capabilities").size());
            assertEquals(42, schema.at("/$defs/kit/enum").size());
            assertEquals(version == 2, schema.at("/$defs/scene/properties").has("echo"));
        }
    }

    private static final String MEMORY = "/api/studio/memory/";

    private JsonNode verifyCard(String captain, String partner, Map<String, Object> context) throws IOException {
        for (String action : List.of("cards", "save-card", "share-card", "revoke-card", "remove-card", "preview"))
            post(MEMORY + action, null, Map.of(), 401);
        request(HttpMethod.GET, MEMORY + "preview/extra", null, null, null, 401);
        var html = http.getForEntity(MEMORY + "preview", String.class);
        assertEquals(200, html.getStatusCode().value());
        assertTrue(html.getBody().contains("location.hash") && html.getBody().contains("X-Studio-Preview"));
        assertTrue(html.getHeaders().getFirst("Content-Security-Policy").contains("frame-ancestors 'none'"));
        assertTrue(html.getHeaders().getCacheControl().contains("no-store"));
        var status = post("/api/studio/season/status", captain, context, 200);
        assertTrue(status.path("sites").isArray() && status.path("sites").isEmpty());
        assertEquals(604800000L, status.path("expiresAt").asLong() - status.path("seasonStart").asLong());
        assertTrue(post("/api/studio/season/history", captain, Map.of(), 200).path("items").isEmpty());
        var claim = new java.util.HashMap<>(context);
        claim.put("sceneId", UUID.randomUUID());
        claim.put("bindingRevision", 1);
        claim.put("seasonStart", status.path("seasonStart").asLong());
        claim.put("requestId", UUID.randomUUID());
        post("/api/studio/season/claim", captain, claim, 409);
        post("/api/studio/season/receipt", captain, Map.of("requestId", claim.get("requestId")), 404);

        var save = new java.util.HashMap<>(context);
        post(MEMORY + "save-card", captain, save, 400);
        save.put("consent", true);
        save.put("stages", 1);
        post(MEMORY + "save-card", captain, save, 400);
        save.remove("stages");
        var card = post(MEMORY + "save-card", captain, save, 200).at("/items/0");
        assertEquals(20, card.path("stages").asInt());
        assertEquals(2, card.path("partners").asInt());
        assertEquals(2, card.path("decisions").asInt());
        assertTrue(card.path("savedAt").asLong() > 0 && !card.hasNonNull("shareExpiresAt"));
        assertTrue(card.equals(post(MEMORY + "save-card", captain, save, 200).at("/items/0")));
        assertTrue(card.equals(post(MEMORY + "cards", captain, Map.of(), 200).at("/items/0")));
        var id = UUID.fromString(card.path("cardId").asText());
        var read = Map.of("cardId", id);
        assertNotEquals(context.get("roomId"), id);
        post(MEMORY + "cards", partner, read, 404);
        post(MEMORY + "remove-card", partner, read, 404);
        var issue = Map.of("cardId", id, "expectedVersion", card.path("shareVersion").asText());
        post(MEMORY + "share-card", partner, issue, 404);
        var first = post(MEMORY + "share-card", captain, issue, 200);
        assertTrue(first.at("/items/0/shareExpiresAt").asLong() > card.path("savedAt").asLong());
        String original = first.path("token").asText();
        verifyAnonymousCounts(original, 200);
        post(MEMORY + "share-card", captain, issue, 409);
        var rotate = Map.of("cardId", id, "expectedVersion", first.at("/items/0/shareVersion").asText());
        var replacement = post(MEMORY + "share-card", captain, rotate, 200);
        verifyAnonymousCounts(original, 404);
        String active = replacement.path("token").asText();
        verifyAnonymousCounts(active, 200);
        var listed = post(MEMORY + "cards", captain, read, 200);
        assertFalse(listed.hasNonNull("token") || listed.toString().contains(active));
        assertTrue(listed.at("/items/0").equals(replacement.at("/items/0")));
        var revoke = Map.of("cardId", id, "expectedVersion", replacement.at("/items/0/shareVersion").asText());
        post(MEMORY + "revoke-card", partner, revoke, 404);
        var revoked = post(MEMORY + "revoke-card", captain, revoke, 200);
        assertFalse(revoked.hasNonNull("token") || revoked.at("/items/0").hasNonNull("shareExpiresAt"));
        verifyAnonymousCounts(active, 404);
        post(MEMORY + "share-card", captain, revoke, 409);
        return revoked.at("/items/0");
    }

    private void verifyAnonymousCounts(String token, int expected) throws IOException {
        assertTrue(token.matches("[A-Za-z0-9_-]{43}"));
        var headers = new HttpHeaders();
        headers.set("X-Studio-Preview", token);
        var response = http.exchange(MEMORY + "preview", HttpMethod.GET, new HttpEntity<>(headers), byte[].class);
        assertEquals(expected, response.getStatusCode().value());
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
        if (expected != 200) return;
        var body = JSON.readTree(response.getBody());
        assertEquals(200, body.path("code").asInt());
        assertEquals(3, body.path("data").size());
        assertEquals(20, body.at("/data/stages").asInt());
        assertEquals(2, body.at("/data/partners").asInt());
        assertEquals(2, body.at("/data/decisions").asInt());
    }

    private void checkCardErasure(String member, Map<String, Object> context, JsonNode prior) throws IOException {
        var input = new java.util.HashMap<>(context);
        input.put("consent", true);
        var card = post(MEMORY + "save-card", member, input, 200).at("/items/0");
        String id = card.path("cardId").asText();
        assertTrue(prior.equals(post(MEMORY + "cards", member, Map.of("beforeCardId", id), 200).at("/items/0")));
        var link = post(MEMORY + "share-card", member, Map.of("cardId", id,
                "expectedVersion", card.path("shareVersion").asText()), 200);
        var target = Map.of("cardId", id);
        var removed = post(MEMORY + "remove-card", member, target, 200);
        assertTrue(id.equals(removed.path("removed").asText()));
        assertTrue(removed.equals(post(MEMORY + "remove-card", member, target, 200)));
        verifyAnonymousCounts(link.path("token").asText(), 404);
        post(MEMORY + "cards", member, target, 404);
        post(MEMORY + "save-card", member, input, 409);
    }

    private UUID verifyMemoryIsolation(String captain, String partner, long team, UUID room, int revision) throws IOException {
        String memory = "/api/studio/memory/";
        for (String action : List.of("read", "remember", "clear")) {
            post(memory + action, null, Map.of(), 401);
            post(memory + action, partner, Map.of("memberId", 1), 400);
        }
        var state = post(memory + "read", partner, Map.of(), 200);
        var version = UUID.fromString(state.path("version").asText());
        for (String key : List.of("facts", "available", "effects")) {
            assertTrue(state.path(key).isArray() && state.path(key).isEmpty());
        }
        assertTrue(state.path("expiresAt").isMissingNode() || state.path("expiresAt").isNull());
        assertNotEquals(version, UUID.fromString(post(memory + "read", captain, Map.of(), 200).path("version").asText()));
        post(memory + "clear", captain, Map.of("expectedVersion", version), 409);
        var origin = Map.of("teamId", team, "roomId", room, "revision", revision);
        // An actual completed private rehearsal must never become a public-work memory.
        post(memory + "read", partner, origin, 409);
        var save = new java.util.HashMap<String, Object>(origin);
        save.put("expectedVersion", version);
        for (var malformed : List.of("true", 1, false)) {
            save.put("consent", malformed);
            post(memory + "remember", partner, save, 400);
        }
        save.put("consent", true);
        post(memory + "remember", partner, save, 409);
        assertEquals(state, post(memory + "read", partner, Map.of(), 200));
        return version;
    }

    private JsonNode form(String path, String token, String fields, int code) throws IOException {
        return request(HttpMethod.POST, path, token, MediaType.APPLICATION_FORM_URLENCODED,
                fields.getBytes(StandardCharsets.UTF_8), code).path("data");
    }

    private JsonNode get(String path, String token) throws IOException {
        return request(HttpMethod.GET, path, token, null, null, 200).path("data");
    }

    private JsonNode post(String path, String token, Object body, int code) throws IOException {
        return request(HttpMethod.POST, path, token, MediaType.APPLICATION_JSON, JSON.writeValueAsBytes(body), code).path("data");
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
