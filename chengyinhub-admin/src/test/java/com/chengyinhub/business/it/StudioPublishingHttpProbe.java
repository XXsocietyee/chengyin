package com.chengyinhub.business.it;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/** Isolated studio-test only. All state, including each independent review, passes through HTTP.
 * This checks the publication protocol for one known fixture, not the quality of a human review. */
final class StudioPublishingHttpProbe {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String API = "/api/studio/";
    private static final String REVIEW = "/business/studio/";
    private static final MediaType DOCUMENT = MediaType.parseMediaType("application/vnd.chein.studio+json");
    private final StudioStoryPlayProbe.Http http;
    private final String owner, other, reviewer;
    private UUID submission;
    private long grantId;
    private JsonNode pointer;

    StudioPublishingHttpProbe(StudioStoryPlayProbe.Http http, String owner, String other, String reviewer) {
        this.http = http;
        this.owner = owner;
        this.other = other;
        this.reviewer = reviewer;
        assertTrue(List.of(owner, other, reviewer).stream().noneMatch(String::isBlank));
        assertFalse(owner.equals(other) || owner.equals(reviewer) || other.equals(reviewer));
    }

    JsonNode publish(byte[] document) throws Exception {
        assertTrue(submission == null, "use a fresh probe for each isolated publication");
        // Never approve whatever happens to be at the head of an operator's queue.
        try (var fixture = getClass().getResourceAsStream("/fixtures/studio24/shadowstage.json")) {
            assertNotNull(fixture);
            assertTrue(Arrays.equals(fixture.readAllBytes(), document), "unexpected publication fixture");
        }
        String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(document));
        String text = new String(document, StandardCharsets.UTF_8);
        JsonNode story = JSON.readTree(document).path("story");
        assertEquals(24, story.path("scenes").size());
        JsonNode initial = get(API + "publisher/status", owner);
        assertEquals("NONE", initial.path("status").asText());
        assertEquals(0, initial.path("grantId").asLong(-1));
        assertTrue(initial.path("identityRegistered").asBoolean());
        assertFalse(get(API + "publisher/status", other).path("identityRegistered").asBoolean(true));

        submitAndReview(document, digest, text);
        listForInvitations(digest);
        grant();
        long reviewId = authorizeVersion(digest, text);
        String status = API + "directory/status" + query();
        JsonNode before = get(status, owner);
        assertEquals(0, before.path("revision").asInt(-1));
        assertFalse(before.path("visible").asBoolean(true));
        var change = Map.of("submissionId", submission, "digest", digest, "expectedRevision", 0,
                "reviewId", reviewId, "region", "CN", "rollout", 100, "requestId", UUID.randomUUID(),
                "reason", "测试样稿完成两轮审核，开放免费试局");
        JsonNode receipt = post(API + "directory/change", owner, change);
        pointer = get(status, owner);
        assertTrue(receipt.equals(pointer), "publication readback changed");
        assertTrue(pointer.path("visible").asBoolean());
        assertEquals(1, pointer.path("revision").asInt());
        assertEquals(100, pointer.path("rollout").asInt());
        assertEquals("CN", pointer.path("region").asText());
        assertEquals(reviewId, pointer.path("reviewId").asLong());
        assertTrue(submission.toString().equals(pointer.path("submissionId").asText()));
        assertTrue(digest.equals(pointer.path("digest").asText()));
        assertTrue(pointer.path("topicId").asLong() > 0 && pointer.path("activityId").asLong() > 0);
        assertTrue(pointer.equals(get(API + "directory/history" + query(), owner).at("/items/0")));
        for (String path : List.of("directory/status", "directory/history", "public-review/status",
                "submissions/copy", "releases/info")) {
            missing(API + path + query(), other);
        }
        // The TEST projection is still a private CMS draft, even to its creator's published-topic reports.
        for (String actor : List.of(owner, other)) {
            missing(API + "publisher/metrics?topicId=" + pointer.path("topicId").asLong(), actor);
        }
        JsonNode card = cardFor(other);
        assertTrue(card != null && card.equals(cardFor(owner)), "directory differs between accounts");
        assertEquals(8, card.size());
        for (String key : List.of("workId", "revision", "version", "region", "topicId", "activityId")) {
            assertTrue(card.hasNonNull(key) && card.path(key).equals(pointer.path(key)), key);
        }
        assertEquals(1, card.path("version").asInt());
        assertEquals(24, card.path("scenes").asInt());
        assertTrue(story.path("title").equals(card.path("title")));
        assertFalse(submission.toString().equals(card.path("workId").asText()));
        UUID.fromString(card.path("workId").asText());
        return card;
    }

    private void submitAndReview(byte[] document, String digest, String text) throws IOException {
        var vault = http.request(HttpMethod.POST, API + "vault/open", owner, null, null, 200).path("data");
        assertTrue(vault.path("projects").isArray() && vault.path("projects").isEmpty());
        UUID vaultId = UUID.fromString(vault.path("vaultId").asText()), project = UUID.randomUUID();
        String source = "?vaultId=" + vaultId + "&projectId=" + project;
        var saved = http.request(HttpMethod.POST, API + "vault/save" + source + "&expectedRevision=0&requestId="
                + UUID.randomUUID(), owner, DOCUMENT, document, 200).path("data");
        assertEquals(1, saved.path("currentVersion").asInt());
        assertEquals(1, saved.path("revision").asInt());
        String version = source + "&version=1";
        assertTrue(text.equals(get(API + "vault/read" + version, owner).path("document").textValue()));
        missing(API + "vault/read" + version, other);
        var pending = post(API + "submissions/submit", owner, Map.of("vaultId", vaultId, "projectId", project,
                "version", 1, "requestId", UUID.randomUUID()));
        submission = UUID.fromString(pending.path("submissionId").asText());
        assertTrue(vaultId.toString().equals(pending.path("vaultId").asText()));
        assertTrue(project.toString().equals(pending.path("projectId").asText()));
        assertEquals(1, pending.path("version").asInt());
        assertEquals("PENDING", pending.path("status").asText());
        assertTrue(digest.equals(pending.path("digest").asText()));
        String status = API + "submissions/status" + version;
        assertTrue(pending.equals(get(status, owner)));
        missing(status, other);
        missing(API + "releases/info" + query(), owner);
        String admin = REVIEW + "submission-review/";
        JsonNode ticket = ticket(admin, "submissionId", submission.toString());
        assertEquals(1, ticket.path("version").asInt());
        checkDocument(get(admin + "detail" + query(), reviewer), digest, text);
        JsonNode result = post(admin + "decide", reviewer, Map.of("submissionId", submission, "digest", digest,
                "requestId", UUID.randomUUID(), "status", "APPROVED", "feedback", "核对测试原稿及版本一致"));
        assertEquals("APPROVED", result.path("status").asText());
        JsonNode approved = get(status, owner);
        assertEquals("APPROVED", approved.path("status").asText());
        assertTrue(digest.equals(approved.path("digest").asText()));
        assertFalse(approved.has("reviewerId") || approved.has("document"));
        checkDocument(get(API + "submissions/copy" + query(), owner), digest, text);

        var landmarks = get(API + "sites/landmarks" + query(), owner);
        assertEquals(2, landmarks.path("sites").size());
        for (var site : landmarks.path("sites")) {
            var search = JSON.writeValueAsBytes(Map.of("submissionId", submission, "projectId", project,
                    "version", 1, "sceneId", site.path("sceneId").asText(), "city", "SH", "query", "钟楼"));
            http.request(HttpMethod.POST, API + "sites/search", null, MediaType.APPLICATION_JSON, search, 401);
            http.request(HttpMethod.POST, API + "sites/search", other, MediaType.APPLICATION_JSON, search, 404);
            // The approved story is still archive-only. It cannot direct a team outdoors.
            http.request(HttpMethod.POST, API + "sites/search", owner, MediaType.APPLICATION_JSON, search, 422);
        }
    }

    private void listForInvitations(String digest) throws IOException {
        String status = API + "releases/info" + query();
        JsonNode prior = get(status, owner);
        assertTrue(digest.equals(prior.path("digest").asText()));
        assertFalse(prior.path("listed").asBoolean(true));
        int revision = prior.path("revision").asInt(-1);
        assertTrue(revision >= 0);
        JsonNode listing = post(API + "releases/listing", owner, Map.of("submissionId", submission,
                "expectedRevision", revision, "listed", true));
        assertTrue(listing.path("listed").asBoolean());
        assertEquals(revision + 1, listing.path("revision").asInt());
        assertTrue(listing.equals(get(status, owner)));
        assertTrue(listing.equals(get(API + "releases/mine", owner).at("/items/0")));
        assertFalse(get(API + "directory/status" + query(), owner).path("visible").asBoolean(true));
    }

    private void grant() throws IOException {
        var pending = post(API + "publisher/apply", owner, Map.of("accepted", true, "expectedGrantId", 0,
                "requestId", UUID.randomUUID()));
        grantId = pending.path("grantId").asLong();
        assertTrue(grantId > 0);
        assertEquals("PENDING", pending.path("status").asText());
        assertTrue(pending.equals(get(API + "publisher/status", owner)));
        String admin = REVIEW + "publisher-review/";
        var ticket = ticket(admin, "grantId", Long.toString(grantId));
        assertEquals("PENDING", ticket.path("status").asText());
        assertTrue(ticket.path("registered").asBoolean());
        JsonNode result = post(admin + "decide", reviewer, Map.of("grantId", grantId, "status", "ACTIVE",
                "requestId", UUID.randomUUID(), "reason", "测试账号已完成个人登记与授权"));
        assertEquals("ACTIVE", result.path("status").asText());
        var active = get(API + "publisher/status", owner);
        assertEquals("ACTIVE", active.path("status").asText());
        assertEquals(grantId, active.path("grantId").asLong());
        assertTrue(active.path("identityRegistered").asBoolean());
        assertTrue(active.path("expiresAt").asLong() > active.path("appliedAt").asLong());
        assertEquals("NONE", get(API + "publisher/status", other).path("status").asText());
    }

    private long authorizeVersion(String digest, String text) throws IOException {
        String status = API + "public-review/status" + query();
        assertEquals("NONE", get(status, owner).path("status").asText());
        var pending = post(API + "public-review/apply", owner, Map.of("submissionId", submission, "digest", digest,
                "grantId", grantId, "expectedReviewId", 0, "materialsAuthorized", true, "privacyAuthorized", true,
                "requestId", UUID.randomUUID()));
        assertTrue(pending.equals(get(status, owner)));
        assertEquals("PENDING", pending.path("status").asText());
        long review = pending.path("reviewId").asLong();
        assertTrue(review > 0);
        String admin = REVIEW + "public-review/";
        JsonNode entry = ticket(admin, "reviewId", Long.toString(review));
        assertTrue(submission.toString().equals(entry.path("submissionId").asText()));
        assertTrue(digest.equals(entry.path("digest").asText()));
        var detail = get(admin + "detail?reviewId=" + review, reviewer);
        checkDocument(detail, digest, text);
        assertEquals(review, detail.path("reviewId").asLong());
        assertEquals(grantId, detail.path("grantId").asLong());
        assertTrue(detail.path("materialsAuthorized").asBoolean() && detail.path("privacyAuthorized").asBoolean());
        JsonNode decision = post(admin + "decide", reviewer, Map.of("reviewId", review, "grantId", grantId,
                "digest", digest, "status", "APPROVED", "requestId", UUID.randomUUID(),
                "reason", "测试副本与授权记录相符"));
        assertEquals("APPROVED", decision.path("status").asText());
        var approved = get(status, owner);
        assertEquals("APPROVED", approved.path("status").asText());
        assertEquals(grantId, approved.path("grantId").asLong());
        assertEquals(review, approved.path("reviewId").asLong());
        return review;
    }

    void revoke() throws Exception {
        assertNotNull(pointer);
        assertNotNull(cardFor(other));
        JsonNode result = post(REVIEW + "publisher-review/revoke", reviewer, Map.of("grantId", grantId,
                "requestId", UUID.randomUUID(), "reason", "测试结束，撤销本次免费公开资格"));
        assertEquals("REVOKED", result.path("status").asText());
        JsonNode revoked = get(API + "publisher/status", owner);
        assertEquals("REVOKED", revoked.path("status").asText());
        assertEquals(grantId, revoked.path("grantId").asLong());
        assertEquals("INVALIDATED", get(API + "public-review/status" + query(), owner).path("status").asText());
        JsonNode after = get(API + "directory/status" + query(), owner);
        assertFalse(after.path("visible").asBoolean(true));
        assertTrue(pointer.path("workId").equals(after.path("workId")));
        assertTrue(pointer.path("revision").equals(after.path("revision")));
        assertTrue(after.equals(get(API + "directory/history" + query(), owner).at("/items/0")));
        for (String actor : List.of(owner, other)) assertTrue(cardFor(actor) == null, "revoked card still visible");
        // Revocation affects public distribution only, not the author's separate invitation listing.
        assertTrue(get(API + "releases/info" + query(), owner).path("listed").asBoolean());
    }

    private JsonNode cardFor(String actor) throws IOException {
        String path = API + "directory/list?region=CN";
        long cursor = Long.MAX_VALUE;
        while (true) {
            JsonNode page = get(path + (cursor == Long.MAX_VALUE ? "" : "&beforeId=" + cursor), actor);
            assertTrue(page.path("items").isArray());
            for (JsonNode item : page.path("items")) {
                if (pointer.path("workId").equals(item.path("workId"))) return item;
            }
            if (!page.hasNonNull("nextBeforeId")) return null;
            long next = page.path("nextBeforeId").asLong();
            assertTrue(next > 0 && next < cursor);
            cursor = next;
        }
    }

    private void checkDocument(JsonNode copy, String digest, String text) {
        assertTrue(submission.toString().equals(copy.path("submissionId").asText()));
        assertEquals(1, copy.path("version").asInt());
        assertTrue(digest.equals(copy.path("digest").asText()));
        assertTrue(text.equals(copy.path("document").textValue()), "review copy differs from submitted bytes");
    }

    private JsonNode ticket(String admin, String field, String id) throws IOException {
        JsonNode queue = get(admin + "queue", reviewer);
        for (var item : queue.path("items")) {
            if (id.equals(item.path(field).asText())) {
                for (String privateField : List.of("document", "ownerId", "memberId", "phone", "idCard")) {
                    assertFalse(item.has(privateField), privateField);
                }
                return item;
            }
        }
        return fail("test submission absent from independent review queue: " + admin);
    }

    private String query() { return "?submissionId=" + submission; }

    private JsonNode get(String path, String actor) throws IOException {
        return http.request(HttpMethod.GET, path, actor, null, null, 200).path("data");
    }

    private void missing(String path, String actor) throws IOException {
        http.request(HttpMethod.GET, path, actor, null, null, 404);
    }

    private JsonNode post(String path, String actor, Map<String, ?> body) throws IOException {
        return http.request(HttpMethod.POST, path, actor, MediaType.APPLICATION_JSON, JSON.writeValueAsBytes(body), 200)
                .path("data");
    }
}
