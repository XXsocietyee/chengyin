package com.chengyinhub.business.it;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/** Isolated studio-test only. All state, including each independent review, passes through HTTP.
 * Only the three byte-checked archive files and the fixed weekly fixture below can enter this flow. */
final class StudioPublishingHttpProbe {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String API = "/api/studio/";
    private static final String REVIEW = "/business/studio/";
    private static final MediaType DOCUMENT = MediaType.parseMediaType("application/vnd.chein.studio+json");
    static final String PAVILION = "TEST 纸桥亭";
    static final String ADDRESS = "隔离演练目录甲区，仅供屏幕演练，请勿前往";
    static final String WEEKLY = """
            {"format":"chein.studio/1","story":{"title":"纸桥亭的缺页 · TEST 室内演练","style":"paper","scenes":[
              {"id":"26da0eda-8311-4d3e-ad7d-632c520001a1","game":"field","items":"site","route":"both",
               "prompt":"在家查阅亭廊图纸，帮馆员补上两侧合计的灯数。用一个汉字填写。无需到场。",
               "clueA":"TEST 纸桥亭","clueB":"图纸上每个圆点是一盏灯。东廊 ●●●，西廊 ●●●●。\\n答案：七",
               "hint":"把两边的圆点加起来。","payoff":"馆员找到了灯数相符的两份图纸。"},
              {"id":"651c3b45-2fd8-420d-a96a-0f9710192312","game":"quiz","items":"西廊\\n东廊","route":"both",
               "prompt":"馆员只保留较亮一侧的修缮图。两侧灯泡相同，东廊三盏，西廊四盏，选灯更多的一侧。",
               "clueA":"","clueB":"","hint":"对照两侧的数量。","payoff":"西廊图纸归档，末页终于补齐。"}
            ]}}
            """;
    record Weekly(JsonNode card, JsonNode binding) {}
    private final StudioStoryPlayProbe.Http http;
    private final String owner, other, reviewer;
    private UUID submission, vaultId, project;
    private int version = 1;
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

    JsonNode publish(byte[] document, StudioPublishingHttpProbe prior) throws Exception {
        assertTrue(submission == null, "use a fresh probe for each isolated publication");
        // Never approve whatever happens to be at the head of an operator's queue.
        String fixturePath = prior == null ? "/fixtures/studio24/lowtide.json" : "/fixtures/studio24/shadowstage.json";
        try (var fixture = getClass().getResourceAsStream(fixturePath)) {
            assertNotNull(fixture);
            assertTrue(Arrays.equals(fixture.readAllBytes(), document), "unexpected publication fixture");
        }
        String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(document));
        String text = new String(document, StandardCharsets.UTF_8);
        JsonNode story = JSON.readTree(document).path("story");
        assertEquals(24, story.path("scenes").size());
        JsonNode initial = get(API + "publisher/status", owner);
        if (prior == null) {
            assertEquals("NONE", initial.path("status").asText());
            assertEquals(0, initial.path("grantId").asLong(-1));
        } else {
            assertTrue(owner.equals(prior.owner) && prior.grantId > 0 && prior.pointer != null);
            assertEquals("ACTIVE", initial.path("status").asText());
            grantId = initial.path("grantId").asLong();
            assertEquals(prior.grantId, grantId);
        }
        assertTrue(initial.path("identityRegistered").asBoolean());
        assertFalse(get(API + "publisher/status", other).path("identityRegistered").asBoolean(true));

        submitAndReview(document, digest, text, prior);
        listForInvitations(digest, null);
        if (prior == null) grant();
        long reviewId = authorizeVersion(digest, text);
        String status = API + "directory/status" + query();
        JsonNode before = get(status, owner);
        assertEquals(0, before.path("revision").asInt(-1));
        assertFalse(before.path("visible").asBoolean(true));
        assertFalse(before.hasNonNull("rehearsal"));
        var change = Map.of("submissionId", submission, "digest", digest, "expectedRevision", 0,
                "reviewId", reviewId, "region", "CN", "rollout", 100, "requestId", UUID.randomUUID(),
                "reason", "测试样稿完成两轮审核，开放免费试局");
        JsonNode receipt = post(API + "directory/change", owner, change);
        pointer = get(status, owner);
        assertTrue(receipt.equals(pointer), "publication readback changed");
        assertTrue(pointer.path("visible").asBoolean());
        assertEquals(1, pointer.path("revision").asInt());
        assertEquals(100, pointer.path("rollout").asInt());
        checkRehearsal(pointer);
        assertTrue(pointer.equals(post(API + "directory/change", owner, change)), "publication replay changed");
        assertEquals("CN", pointer.path("region").asText());
        assertEquals(reviewId, pointer.path("reviewId").asLong());
        assertTrue(submission.toString().equals(pointer.path("submissionId").asText()));
        assertTrue(digest.equals(pointer.path("digest").asText()));
        assertTrue(pointer.path("topicId").asLong() > 0 && pointer.path("activityId").asLong() > 0);
        var history = get(API + "directory/history" + query(), owner).path("items");
        assertEquals(1, history.size());
        assertTrue(pointer.equals(history.get(0)));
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
        if (prior != null) compareWith(prior);
        return card;
    }

    Map<String, Object> permission(boolean allow, int expected) {
        return Map.of("workId", pointer.path("workId").asText(), "revision", pointer.path("revision").asInt(),
                "submissionId", submission, "digest", pointer.path("digest").asText(), "enabled", allow,
                "expectedRevision", expected, "requestId", UUID.randomUUID());
    }

    private static void checkRehearsal(JsonNode item) {
        checkRehearsal(item, 9);
    }

    private static void checkRehearsal(JsonNode item, int boardsPerPath) {
        int revision = item.required("revision").asInt();
        assertTrue(revision > 0);
        if (item.required("rollout").asInt() == 0) {
            assertFalse(item.hasNonNull("rehearsal"));
            return;
        }
        var expected = JSON.createObjectNode().put("revision", revision).put("scenes", 24).put("paths", 4)
                .put("visits", 4 * 20).put("turns", 4 * 22).put("cooperative", 4 * 2).put("kitBoards", 4 * boardsPerPath);
        assertTrue(expected.equals(item.path("rehearsal")), "unexpected rehearsal counts or extra fields");
    }

    private void compareWith(StudioPublishingHttpProbe prior) throws IOException {
        assertFalse(prior.submission.equals(submission));
        for (String key : List.of("workId", "topicId", "activityId", "reviewId", "digest")) {
            assertFalse(prior.pointer.path(key).equals(pointer.path(key)), key);
        }
        String path = API + "submissions/compare?referenceId=" + prior.submission + "&candidateId=" + submission;
        var comparison = get(path, owner);
        assertEquals(7, comparison.size());
        assertTrue(prior.submission.toString().equals(comparison.path("referenceId").asText()));
        assertTrue(submission.toString().equals(comparison.path("candidateId").asText()));
        assertEquals(24, comparison.path("referenceScenes").asInt());
        assertEquals(24, comparison.path("candidateScenes").asInt());
        assertTrue(comparison.path("sameLayout").asBoolean());
        assertFalse(comparison.path("sameDocument").asBoolean(true));
        assertTrue(JSON.createArrayNode().equals(comparison.path("changedScenes")));
        missing(path, other);
    }

    private void submitAndReview(byte[] document, String digest, String text, StudioPublishingHttpProbe prior) throws IOException {
        var vault = http.request(HttpMethod.POST, API + "vault/open", owner, null, null, 200).path("data");
        vaultId = UUID.fromString(vault.path("vaultId").asText());
        project = UUID.randomUUID();
        if (prior == null) {
            assertTrue(vault.path("projects").isArray() && vault.path("projects").isEmpty());
        } else {
            assertTrue(prior.vaultId.equals(vaultId));
            assertFalse(prior.project.equals(project));
            assertEquals(1, vault.path("projects").size());
            assertTrue(prior.project.toString().equals(vault.at("/projects/0/projectId").asText()));
            assertEquals(1, vault.at("/projects/0/currentVersion").asInt());
        }
        saveAndReview(document, digest, text);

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
        new StudioTrialHttpProbe(http, owner, other, reviewer).exercise(submission, digest, text);
    }

    private void saveAndReview(byte[] document, String digest, String text) throws IOException {
        String source = "?vaultId=" + vaultId + "&projectId=" + project;
        var saved = http.request(HttpMethod.POST, API + "vault/save" + source + "&expectedRevision=" + (version - 1) + "&requestId="
                + UUID.randomUUID(), owner, DOCUMENT, document, 200).path("data");
        assertEquals(version, saved.path("currentVersion").asInt());
        assertEquals(version, saved.path("revision").asInt());
        String versionPath = source + "&version=" + version;
        assertTrue(text.equals(get(API + "vault/read" + versionPath, owner).path("document").textValue()));
        missing(API + "vault/read" + versionPath, other);
        var pending = post(API + "submissions/submit", owner, Map.of("vaultId", vaultId, "projectId", project,
                "version", version, "requestId", UUID.randomUUID()));
        submission = UUID.fromString(pending.path("submissionId").asText());
        assertTrue(vaultId.toString().equals(pending.path("vaultId").asText()));
        assertTrue(project.toString().equals(pending.path("projectId").asText()));
        assertEquals(version, pending.path("version").asInt());
        assertEquals("PENDING", pending.path("status").asText());
        assertTrue(digest.equals(pending.path("digest").asText()));
        String status = API + "submissions/status" + versionPath;
        assertTrue(pending.equals(get(status, owner)));
        missing(status, other);
        missing(API + "releases/info" + query(), owner);
        String admin = REVIEW + "submission-review/";
        JsonNode ticket = ticket(admin, "submissionId", submission.toString());
        assertEquals(version, ticket.path("version").asInt());
        var original = get(admin + "detail" + query(), reviewer);
        checkDocument(original, digest, text);
        assertFalse(original.hasNonNull("source"));
        JsonNode result = post(admin + "decide", reviewer, Map.of("submissionId", submission, "digest", digest,
                "requestId", UUID.randomUUID(), "status", "APPROVED", "feedback", "核对测试原稿及版本一致"));
        assertEquals("APPROVED", result.path("status").asText());
        JsonNode approved = get(status, owner);
        assertEquals("APPROVED", approved.path("status").asText());
        assertTrue(digest.equals(approved.path("digest").asText()));
        assertFalse(approved.has("reviewerId") || approved.has("document"));
        checkDocument(get(API + "submissions/copy" + query(), owner), digest, text);
    }

    Weekly publishSite(StudioPublishingHttpProbe first, StudioPublishingHttpProbe second) throws Exception {
        assertNull(submission);
        assertTrue(owner.equals(first.owner) && owner.equals(second.owner));
        var vault = http.request(HttpMethod.POST, API + "vault/open", owner, null, null, 200).path("data");
        vaultId = UUID.fromString(vault.required("vaultId").asText());
        assertEquals(first.vaultId, vaultId);
        assertEquals(second.vaultId, vaultId);
        assertEquals(2, vault.required("projects").size());
        grantId = second.grantId;
        assertEquals(grantId, get(API + "publisher/status", owner).required("grantId").asLong());
        project = UUID.randomUUID();
        var document = WEEKLY.getBytes(StandardCharsets.UTF_8);
        String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(document));
        saveAndReview(document, digest, WEEKLY);
        var binding = bindSite(digest);
        listForInvitations(digest, null);
        long review = authorizeVersion(digest, WEEKLY);
        var listed = post(API + "directory/change", owner, Map.of("submissionId", submission, "digest", digest,
                "expectedRevision", 0, "reviewId", review, "region", "CN", "rollout", 100,
                "reason", "隔离测试虚拟周挑战，仅限屏幕内图纸演练", "requestId", UUID.randomUUID()));
        pointer = get(API + "directory/status" + query(), owner);
        assertEquals(listed, pointer);
        assertEquals(2, pointer.at("/rehearsal/scenes").asInt());
        assertEquals(1, pointer.at("/rehearsal/paths").asInt());
        var card = checkVisible();
        assertEquals(2, card.path("scenes").asInt());
        assertEquals(JSON.readTree(document).at("/story/title"), card.required("title"));
        return new Weekly(card, binding);
    }

    private JsonNode bindSite(String digest) throws IOException {
        var sites = get(API + "sites/landmarks" + query(), owner);
        assertEquals(digest, sites.required("digest").asText());
        assertEquals(1, sites.required("sites").size());
        String scene = sites.at("/sites/0/sceneId").asText();
        assertEquals(JSON.readTree(WEEKLY).at("/story/scenes/0/id").asText(), scene);
        String status = API + "sites/status" + query() + "&projectId=" + project + "&version=1&sceneId=" + scene;
        var original = get(status, owner);
        assertEquals("archiveOnly", original.required("mode").asText());
        assertFalse(original.required("canVisit").asBoolean(true));
        missing(status, other);
        var source = Map.of("submissionId", submission, "projectId", project, "version", 1, "sceneId", scene);
        var search = new java.util.HashMap<String, Object>(source);
        search.put("city", "SH");
        search.put("query", PAVILION);
        var catalog = post(API + "sites/search", owner, search);
        assertEquals(1, catalog.required("items").size());
        var place = catalog.at("/items/0");
        assertEquals(PAVILION, place.required("name").asText());
        assertEquals(ADDRESS, place.required("address").asText());
        assertEquals(3, place.size());
        var bind = new java.util.HashMap<String, Object>(source);
        var local = java.time.LocalTime.now(java.time.ZoneId.of("Asia/Shanghai")).withSecond(0).withNano(0);
        bind.putAll(Map.of("expectedRevision", original.required("bindingRevision").asInt(), "mode", "candidate",
                "requestId", UUID.randomUUID(), "placeId", place.required("placeId").asLong(),
                "observation", "仅在图纸中数出东西两廊的灯。", "accessibleAlternative", "可听读东侧三盏，西侧四盏。",
                "opensAt", local.minusHours(1).toString(), "closesAt", local.plusHours(1).toString()));
        http.request(HttpMethod.POST, API + "sites/bind", other, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(bind), 404);
        var candidate = post(API + "sites/bind", owner, bind);
        assertEquals("candidate", candidate.required("mode").asText());
        assertEquals(candidate, get(status, owner));
        assertEquals(candidate, post(API + "sites/bind", owner, bind));
        assertFalse(candidate.required("canVisit").asBoolean(true));
        var id = UUID.fromString(candidate.required("bindingId").asText());
        String admin = REVIEW + "site-binding/";
        assertEquals("candidate", ticket(admin, "bindingId", id.toString()).required("mode").asText());
        var copy = get(admin + "detail?bindingId=" + id, reviewer);
        assertEquals(candidate, copy.required("binding"));
        assertTrue(copy.required("matchesCatalog").asBoolean());
        assertEquals(PAVILION, copy.required("landmark").asText());
        assertEquals(PAVILION, copy.required("catalogName").asText());
        assertEquals(ADDRESS, copy.required("catalogAddress").asText());
        var review = Map.of("bindingId", id, "requestId", UUID.randomUUID(), "mode", "reviewed",
                "expectedRevision", candidate.required("bindingRevision").asInt(),
                "validUntil", System.currentTimeMillis() + 3600000L,
                "basis", "仅核对隔离库合成目录与本次图纸演练稿，不构成实地或照片核验");
        var verified = post(admin + "review", reviewer, review);
        assertEquals(verified, get(status, owner));
        assertEquals(verified, post(admin + "review", reviewer, review));
        assertEquals("reviewed", verified.required("mode").asText());
        assertEquals(2, verified.required("bindingRevision").asInt());
        assertTrue(verified.required("canVisit").asBoolean());
        assertEquals("NONE", verified.required("surveyState").asText());
        return verified;
    }

    void closeSite(Weekly weekly) throws IOException {
        var binding = weekly.binding();
        assertEquals(submission.toString(), binding.required("submissionId").asText());
        String scene = binding.required("sceneId").asText();
        var today = LocalDate.now(java.time.ZoneId.of("Asia/Shanghai"));
        var closure = Map.of("submissionId", submission, "projectId", project, "version", 1, "sceneId", scene,
                "expectedRevision", binding.required("bindingRevision").asInt(), "mode", "closures",
                "closedDates", List.of(today.toString(), today.plusDays(1).toString()), "requestId", UUID.randomUUID());
        var closed = post(API + "sites/bind", owner, closure);
        assertEquals(closed, get(API + "sites/status" + query() + "&projectId=" + project
                + "&version=1&sceneId=" + scene, owner));
        assertEquals(3, closed.required("bindingRevision").asInt());
        assertFalse(closed.required("canVisit").asBoolean(true));
        assertEquals(weekly.card(), checkVisible());
    }

    // All three vault slots are occupied. Append the allowlisted manuscript to the closed-site
    // project and exercise the real version switch, keeping its archived first edition intact.
    JsonNode publishDawn(byte[] document, StudioPublishingHttpProbe weekly) throws Exception {
        assertNull(submission);
        assertTrue(owner.equals(weekly.owner) && other.equals(weekly.other));
        String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(document));
        assertTrue("02d9bbbcd4f2dacafe74c1dbb565047391867427e43e03b71f9197f81b57884c".equals(digest),
                "unexpected dawn publication fixture");
        String text = new String(document, StandardCharsets.UTF_8);
        var doc = JSON.readTree(document);
        assertEquals("chein.studio/2", doc.required("format").asText());
        assertEquals(24, doc.at("/story/scenes").size());
        var oldCard = weekly.checkVisible();
        assertEquals(1, oldCard.required("revision").asInt());
        assertEquals(1, oldCard.required("version").asInt());
        grantId = weekly.grantId;
        vaultId = weekly.vaultId;
        project = weekly.project;
        version = 2;
        var vault = http.request(HttpMethod.POST, API + "vault/open", owner, null, null, 200).required("data");
        assertEquals(vaultId.toString(), vault.required("vaultId").asText());
        assertEquals(3, vault.required("projects").size());
        String original = API + "vault/read?vaultId=" + vaultId + "&projectId=" + project + "&version=1";
        assertTrue(WEEKLY.equals(get(original, owner).required("document").textValue()));
        saveAndReview(document, digest, text);
        assertTrue(WEEKLY.equals(get(original, owner).required("document").textValue()));
        String compare = API + "submissions/compare?referenceId=" + weekly.submission + "&candidateId=" + submission;
        var changes = get(compare, owner);
        assertEquals(2, changes.required("referenceScenes").asInt());
        assertEquals(24, changes.required("candidateScenes").asInt());
        assertFalse(changes.required("sameLayout").asBoolean(true));
        assertFalse(changes.required("sameDocument").asBoolean(true));
        assertEquals(24, changes.required("changedScenes").size());
        missing(compare, other);
        listForInvitations(digest, weekly.pointer);
        long review = authorizeVersion(digest, text);
        assertEquals(oldCard, weekly.checkVisible());
        var change = Map.of("submissionId", submission, "digest", digest, "expectedRevision", 1,
                "reviewId", review, "region", "CN", "rollout", 100, "requestId", UUID.randomUUID(),
                "reason", "隔离演练项目切换到独立复核的新稿");
        var listed = post(API + "directory/change", owner, change);
        pointer = get(API + "directory/status" + query(), owner);
        assertEquals(listed, pointer);
        assertEquals(pointer, post(API + "directory/change", owner, change));
        assertEquals(2, pointer.required("revision").asInt());
        assertEquals(2, pointer.required("version").asInt());
        assertEquals(100, pointer.required("rollout").asInt());
        assertEquals(review, pointer.required("reviewId").asLong());
        assertEquals(submission.toString(), pointer.required("submissionId").asText());
        assertTrue(digest.equals(pointer.required("digest").textValue()));
        assertEquals(weekly.pointer.required("workId"), pointer.required("workId"));
        for (String key : List.of("submissionId", "reviewId", "digest", "topicId", "activityId"))
            assertFalse(pointer.required(key).equals(weekly.pointer.required(key)), key);
        checkRehearsal(pointer, 7);
        weekly.checkReplacedBy(pointer);
        var card = checkVisible();
        assertEquals(card, cardFor(owner));
        assertEquals(24, card.required("scenes").asInt());
        assertTrue(doc.at("/story/title").equals(card.required("title")));
        for (String key : List.of("workId", "revision", "version", "region", "topicId", "activityId"))
            assertEquals(pointer.required(key), card.required(key), key);
        for (String path : List.of("directory/status", "directory/history", "public-review/status",
                "submissions/copy", "releases/info")) missing(API + path + query(), other);
        return card;
    }

    private void checkReplacedBy(JsonNode current) throws IOException {
        assertEquals(current, get(API + "directory/status" + query(), owner));
        var history = get(API + "directory/history" + query(), owner).required("items");
        assertEquals(2, history.size());
        assertEquals(current, history.get(0));
        ObjectNode historical = pointer.deepCopy();
        historical.put("visible", false);
        assertEquals(historical, history.get(1));
    }

    private void listForInvitations(String digest, JsonNode previous) throws IOException {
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
        var directory = get(API + "directory/status" + query(), owner);
        if (previous == null) assertFalse(directory.path("visible").asBoolean(true));
        else assertEquals(previous, directory);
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
        assertFalse(pending.hasNonNull("appealOf"));
        long review = pending.path("reviewId").asLong();
        assertTrue(review > 0);
        String admin = REVIEW + "public-review/";
        JsonNode entry = ticket(admin, "reviewId", Long.toString(review));
        assertTrue(submission.toString().equals(entry.path("submissionId").asText()));
        assertTrue(digest.equals(entry.path("digest").asText()));
        var detail = get(admin + "detail?reviewId=" + review, reviewer);
        assertFalse(detail.hasNonNull("appealOf") || detail.hasNonNull("priorReason"));
        assertFalse(detail.hasNonNull("source"));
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

    /** Reports are scoped to an approved submission, not its public CMS projection.
     * A live room is never an exact counter. Only four sealed weeks, all authored ordinals,
     * and at most a suppressed one-room cohort may be visible, even at a UTC roll-over. */
    void checkJourney() throws IOException {
        checkJourney(24);
    }

    void checkJourney(int sceneCount) throws IOException {
        String path = API + "releases/journey" + query();
        var metadata = get(API + "releases/info" + query(), owner);
        assertEquals(7, metadata.size());
        assertTrue(submission.toString().equals(metadata.path("submissionId").asText()));
        assertTrue(metadata.path("digest").equals(pointer.path("digest")));
        assertTrue(metadata.path("listed").asBoolean());
        assertEquals(version, metadata.path("version").asInt());
        var report = get(path, owner);
        assertEquals(3, report.size());
        assertTrue(metadata.path("submissionId").equals(report.path("submissionId")));
        assertTrue(metadata.path("digest").equals(report.path("digest")));
        assertTrue(report.path("weeks").isArray());
        assertEquals(4, report.path("weeks").size());
        LocalDate monday = LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        for (var week : report.path("weeks")) {
            monday = monday.minusWeeks(1);
            assertEquals(monday.toString(), week.path("weekStart").asText());
            assertEquals(4, week.size());
            String band = week.path("rooms").asText();
            assertTrue(List.of("NONE", "PENDING").contains(band));
            assertEquals(band, week.path("completion").asText());
            assertTrue(week.path("stages").isArray());
            assertEquals(sceneCount, week.path("stages").size());
            int ordinal = 0;
            for (var stage : week.path("stages")) {
                assertEquals(6, stage.size());
                assertEquals(++ordinal, stage.path("scene").asInt());
                for (String key : List.of("pass", "wrong", "slow", "reportedExit", "reportedDeepHint"))
                    assertEquals(band, stage.path(key).asText(), key);
            }
        }
        assertTrue(report.equals(get(path, owner)), "sealed weeks changed between consecutive reads");
        missing(path, other);
    }

    StudioReportHttpProbe report(String reporter, String peer, Map<String, Object> room, String reason)
            throws IOException {
        var card = checkVisible();
        assertTrue(card.equals(cardFor(reporter)));
        long review = pointer.path("reviewId").asLong();
        var report = new StudioReportHttpProbe(http, reporter, peer, reviewer, card, review);
        report.submit(room, reason);
        missing(API + "directory/report?workId=" + card.path("workId").asText()
                + "&revision=" + card.path("revision").asInt(), owner);
        var copy = get(API + "submissions/copy" + query(), owner);
        var detail = get(REVIEW + "public-review/detail?reviewId=" + review, reviewer);
        assertEquals(review, detail.path("reviewId").asLong());
        assertEquals(grantId, detail.path("grantId").asLong());
        checkDocument(detail, pointer.path("digest").asText(), copy.path("document").textValue());
        return report;
    }

    void relist() throws IOException {
        for (int rollout : List.of(0, 100)) {
            int revision = pointer.path("revision").asInt();
            var change = Map.of("submissionId", submission, "digest", pointer.path("digest").asText(),
                    "expectedRevision", revision, "reviewId", pointer.path("reviewId").asLong(),
                    "region", "CN", "rollout", rollout, "requestId", UUID.randomUUID(),
                    "reason", rollout == 0 ? "暂停本次测试发行" : "重新开放同稿测试发行");
            var receipt = post(API + "directory/change", owner, change);
            var next = get(API + "directory/status" + query(), owner);
            assertTrue(receipt.equals(next));
            assertEquals(revision + 1, next.path("revision").asInt());
            assertEquals(rollout, next.path("rollout").asInt(-1));
            assertEquals(rollout > 0, next.path("visible").booleanValue());
            checkRehearsal(next);
            for (String key : List.of("workId", "submissionId", "version", "digest", "reviewId"))
                assertTrue(pointer.path(key).equals(next.path(key)), key);
            pointer = next;
            if (rollout == 0) assertNull(cardFor(other));
        }
        var history = get(API + "directory/history" + query(), owner).path("items");
        assertEquals(3, history.size());
        assertTrue(pointer.equals(history.get(0)));
        for (int i = 0; i < 3; i++) {
            assertEquals(3 - i, history.get(i).path("revision").asInt());
            assertEquals(i == 1 ? 0 : 100, history.get(i).path("rollout").asInt(-1));
            checkRehearsal(history.get(i));
        }
    }

    JsonNode checkVisible() throws IOException {
        assertEquals("ACTIVE", get(API + "publisher/status", owner).path("status").asText());
        var approved = get(API + "public-review/status" + query(), owner);
        assertEquals("APPROVED", approved.path("status").asText());
        assertEquals(grantId, approved.path("grantId").asLong());
        assertTrue(pointer.path("reviewId").equals(approved.path("reviewId")));
        assertTrue(pointer.equals(get(API + "directory/status" + query(), owner)));
        assertTrue(pointer.path("visible").asBoolean());
        var card = cardFor(other);
        assertNotNull(card);
        assertTrue(pointer.path("revision").equals(card.path("revision")));
        return card;
    }

    /** Reuse only this test's exact withdrawn public version and its existing authorization. */
    JsonNode appeal(String independent) throws IOException {
        assertFalse(independent.isBlank() || independent.equals(reviewer));
        String api = API + "public-review/", admin = REVIEW + "public-review/";
        var original = get(api + "status" + query(), owner);
        long previous = pointer.required("reviewId").asLong();
        String digest = pointer.required("digest").asText();
        assertEquals("REVOKED", original.path("status").asText());
        assertEquals(previous, original.path("reviewId").asLong());
        assertEquals(grantId, original.path("grantId").asLong());
        assertFalse(original.path("reason").asText().isBlank());
        assertTrue(digest.equals(original.path("digest").asText()));

        String text;
        try (var fixture = getClass().getResourceAsStream("/fixtures/studio24/lowtide.json")) {
            assertNotNull(fixture);
            text = new String(fixture.readAllBytes(), StandardCharsets.UTF_8);
        }
        checkDocument(get(API + "submissions/copy" + query(), owner), digest, text);
        var apply = Map.of("submissionId", submission, "digest", digest, "grantId", grantId,
                "expectedReviewId", previous, "materialsAuthorized", true, "privacyAuthorized", true,
                "requestId", UUID.randomUUID());
        var pending = post(api + "apply", owner, apply);
        long appeal = pending.path("reviewId").asLong();
        assertTrue(appeal > previous);
        assertEquals("PENDING", pending.path("status").asText());
        assertEquals(previous, pending.path("appealOf").asLong());
        assertEquals(grantId, pending.path("grantId").asLong());
        assertTrue(submission.toString().equals(pending.path("submissionId").asText()));
        assertTrue(digest.equals(pending.path("digest").asText()));
        assertTrue(pending.equals(post(api + "apply", owner, apply)));
        assertTrue(pending.equals(get(api + "status" + query(), owner)));
        assertNull(cardFor(other));

        var excluded = get(admin + "queue", reviewer);
        assertTrue(excluded.path("items").isArray() && !excluded.path("hasMore").asBoolean(true));
        for (var item : excluded.path("items")) assertNotEquals(appeal, item.path("reviewId").asLong());
        String key = "?reviewId=" + appeal;
        http.request(HttpMethod.GET, admin + "detail" + key, reviewer, null, null, 403);
        var ticket = ticket(admin, "reviewId", Long.toString(appeal), independent);
        assertTrue(submission.toString().equals(ticket.path("submissionId").asText()));
        assertTrue(digest.equals(ticket.path("digest").asText()));
        var detail = get(admin + "detail" + key, independent);
        checkDocument(detail, digest, text);
        assertEquals(appeal, detail.path("reviewId").asLong());
        assertEquals(previous, detail.path("appealOf").asLong());
        assertTrue(original.path("reason").equals(detail.path("priorReason")));
        assertEquals(grantId, detail.path("grantId").asLong());
        assertTrue(detail.path("materialsAuthorized").asBoolean() && detail.path("privacyAuthorized").asBoolean());
        var decision = Map.of("reviewId", appeal, "grantId", grantId, "digest", digest,
                "status", "APPROVED", "requestId", UUID.randomUUID(), "reason", "独立核对原稿与公开授权后通过测试申诉");
        http.request(HttpMethod.POST, admin + "decide", reviewer, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(decision), 403);
        assertTrue(pending.equals(get(api + "status" + query(), owner)));
        var trail = get(admin + "audit" + key, independent);
        assertTrue(trail.isArray() && trail.size() == 1);
        assertEquals("APPEAL", trail.at("/0/operation").asText());
        var result = post(admin + "decide", independent, decision);
        assertEquals("APPROVED", result.path("status").asText());
        assertEquals(appeal, result.path("reviewId").asLong());
        var approved = get(api + "status" + query(), owner);
        assertEquals("APPROVED", approved.path("status").asText());
        assertEquals(appeal, approved.path("reviewId").asLong());
        assertEquals(previous, approved.path("appealOf").asLong());
        var updated = get(admin + "audit" + key, independent);
        assertEquals(2, updated.size());
        assertTrue(trail.get(0).equals(updated.get(0)));
        assertEquals("DECIDE", updated.at("/1/operation").asText());
        assertEquals("APPROVED", updated.at("/1/resultStatus").asText());
        return republish(appeal);
    }

    private JsonNode republish(long appeal) throws IOException {
        String status = API + "directory/status" + query(), change = API + "directory/change";
        var hidden = get(status, owner);
        assertFalse(hidden.path("visible").asBoolean(true));
        assertTrue(pointer.path("reviewId").equals(hidden.path("reviewId")));
        assertTrue(pointer.path("revision").equals(hidden.path("revision")));
        assertNull(cardFor(other));
        int revision = pointer.path("revision").asInt();
        var listing = JSON.createObjectNode().put("submissionId", submission.toString())
                .put("digest", pointer.path("digest").asText()).put("expectedRevision", revision)
                .put("reviewId", pointer.path("reviewId").asLong()).put("region", "CN").put("rollout", 100)
                .put("requestId", UUID.randomUUID().toString()).put("reason", "独立复核后重新开放本次测试发行");
        http.request(HttpMethod.POST, change, owner, MediaType.APPLICATION_JSON, JSON.writeValueAsBytes(listing), 409);
        assertTrue(hidden.equals(get(status, owner)));
        listing.put("reviewId", appeal).put("requestId", UUID.randomUUID().toString());
        var receipt = http.request(HttpMethod.POST, change, owner, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(listing), 200).path("data");
        var next = get(status, owner);
        assertTrue(receipt.equals(next));
        assertTrue(next.path("visible").asBoolean());
        assertEquals(appeal, next.path("reviewId").asLong());
        assertEquals(revision + 1, next.path("revision").asInt());
        for (String field : List.of("workId", "topicId", "activityId", "digest", "submissionId", "version"))
            assertTrue(pointer.required(field).equals(next.path(field)), field);
        var history = get(API + "directory/history" + query(), owner).path("items");
        assertEquals(2, history.size());
        assertTrue(next.equals(history.get(0)) && hidden.equals(history.get(1)));
        assertEquals(100, next.path("rollout").asInt());
        checkRehearsal(next);
        assertTrue(pointer.required("rehearsal").equals(hidden.path("rehearsal")));
        pointer = next;
        return checkVisible();
    }

    void revoke(StudioPublishingHttpProbe prior) throws Exception {
        assertNotNull(pointer);
        assertNotNull(cardFor(other));
        assertNotNull(prior.cardFor(other));
        JsonNode result = post(REVIEW + "publisher-review/revoke", reviewer, Map.of("grantId", grantId,
                "requestId", UUID.randomUUID(), "reason", "测试结束，撤销本次免费公开资格"));
        assertEquals("REVOKED", result.path("status").asText());
        JsonNode revoked = get(API + "publisher/status", owner);
        assertEquals("REVOKED", revoked.path("status").asText());
        assertEquals(grantId, revoked.path("grantId").asLong());
        checkRevoked("INVALIDATED");
        prior.checkRevoked("INVALIDATED");
    }

    void checkRevoked(String expectedStatus) throws IOException {
        checkRevoked(expectedStatus, null);
    }

    void checkRevoked(String expectedStatus, StudioPublishingHttpProbe replacement) throws IOException {
        var review = get(API + "public-review/status" + query(), owner);
        assertEquals(expectedStatus, review.path("status").asText());
        assertTrue(pointer.path("reviewId").equals(review.path("reviewId")));
        JsonNode after = get(API + "directory/status" + query(), owner);
        assertFalse(after.path("visible").asBoolean(true));
        assertTrue(pointer.path("workId").equals(after.path("workId")));
        if (replacement == null) {
            assertTrue(pointer.path("revision").equals(after.path("revision")));
            assertTrue(pointer.required("rehearsal").equals(after.path("rehearsal")));
        } else {
            assertEquals(replacement.pointer.required("submissionId"), after.required("submissionId"));
            checkReplacedBy(after);
        }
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
                assertEquals(8, item.size());
                assertFalse(item.has("rehearsal"));
                if (pointer.path("workId").equals(item.path("workId"))) return item;
            }
            if (!page.hasNonNull("nextBeforeId")) return null;
            long next = page.path("nextBeforeId").asLong();
            assertTrue(next > 0 && next < cursor);
            cursor = next;
        }
    }

    /** Inspect only the known pending adoption. Never decide or publish another author's submission. */
    void checkDerivedReview(UUID child, String digest, JsonNode origin) throws IOException {
        assertFalse(submission.equals(child));
        String admin = REVIEW + "submission-review/";
        var pending = ticket(admin, "submissionId", child.toString());
        assertEquals(1, pending.required("version").asInt());
        assertFalse(pending.hasNonNull("source"));
        var detail = get(admin + "detail?submissionId=" + child, reviewer);
        assertTrue(child.toString().equals(detail.required("submissionId").asText()));
        assertTrue(pending.required("version").equals(detail.required("version")));
        assertTrue(digest.equals(detail.required("digest").asText()));
        assertTrue(digest.equals(com.chengyinhub.business.service.support.CanonicalDigest.sha256Hex(
                detail.required("document").textValue())));
        var source = detail.required("source");
        assertTrue(source.isObject() && source.size() == 3 && source.equals(origin.required("source")));
        for (String key : List.of("workId", "revision", "version"))
            assertTrue(pointer.required(key).equals(source.required(key)), key);
        for (String key : List.of("owner", "ownerId", "memberId", "projectId", "vaultId", "reviewerId", "phone", "idCard"))
            assertFalse(detail.has(key), key);
    }

    private void checkDocument(JsonNode copy, String digest, String text) {
        assertTrue(submission.toString().equals(copy.path("submissionId").asText()));
        assertEquals(version, copy.path("version").asInt());
        assertTrue(digest.equals(copy.path("digest").asText()));
        assertTrue(text.equals(copy.path("document").textValue()), "review copy differs from submitted bytes");
    }

    private JsonNode ticket(String admin, String field, String id) throws IOException {
        return ticket(admin, field, id, reviewer);
    }

    private JsonNode ticket(String admin, String field, String id, String operator) throws IOException {
        JsonNode queue = get(admin + "queue", operator);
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
