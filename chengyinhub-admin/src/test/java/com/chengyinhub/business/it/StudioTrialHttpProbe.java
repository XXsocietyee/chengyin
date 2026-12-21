package com.chengyinhub.business.it;

import com.chengyinhub.business.service.support.CanonicalDigest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/** Isolated HTTP checks only. The roster is an unassigned blank form, not a sample or a field trial. */
final class StudioTrialHttpProbe {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String ADMIN = "/business/studio/trial/";
    private static final String TRIAL = "/api/studio/trial/status";
    private static final String RETEST = "/api/studio/retest/";
    private static final String APP = "72ff49907c84345d5dc8d048281b93fa5cf41c68";
    private final StudioStoryPlayProbe.Http http;
    private final String owner, other, reviewer;

    StudioTrialHttpProbe(StudioStoryPlayProbe.Http http, String owner, String other, String reviewer) {
        this.http = http;
        this.owner = owner;
        this.other = other;
        this.reviewer = reviewer;
    }

    void exercise(UUID submission, String digest, String document) throws IOException {
        assertTrue(digest.equals(CanonicalDigest.sha256Hex(document)));
        JsonNode scenes = JSON.readTree(document).at("/story/scenes");
        for (int n : List.of(5, 14)) {
            assertEquals("field", scenes.get(n - 1).path("game").asText());
            assertEquals("site", scenes.get(n - 1).path("items").asText());
        }
        String query = "?submissionId=" + submission;
        String status = ADMIN + "status" + query;
        get(TRIAL + query, null, 401);
        get(TRIAL + query, other, 403);
        var initial = get(status, reviewer, 200);
        checkProgress(initial, submission, digest, null);
        assertTrue(initial.path("result").equals(get(TRIAL + query, owner, 200)));

        ObjectNode plan = template(submission, digest);
        String mismatch = different(digest);
        post(ADMIN + "register", reviewer, plan.deepCopy().put("digest", mismatch), 409);
        var empty = plan.deepCopy();
        empty.putArray("roster");
        post(ADMIN + "register", reviewer, empty, 400);
        assertTrue(initial.equals(get(status, reviewer, 200)));

        String registration = CanonicalDigest.sha256Hex(JSON.writeValueAsString(plan));
        var progress = post(ADMIN + "register", reviewer, plan, 200);
        checkProgress(progress, submission, digest, registration);
        assertTrue(progress.equals(post(ADMIN + "register", reviewer, plan, 200)));
        var replacement = plan.deepCopy();
        ((ObjectNode) replacement.at("/roster/0")).putArray("players").add(UUID.randomUUID().toString());
        post(ADMIN + "register", reviewer, replacement, 409);
        assertTrue(progress.equals(get(status, reviewer, 200)));
        assertTrue(progress.path("result").equals(get(TRIAL + query, owner, 200)));
        get(TRIAL + query, other, 403);

        // A plan alone cannot yield even a single vote or a sealed result.
        var evidence = target(submission, digest).put("registration", registration);
        post(ADMIN + "review", reviewer, evidence.deepCopy().put("independent", false).putNull("review"), 400);
        var packet = evidence.deepCopy().putNull("reconciliation").putNull("attritionReview")
                .put("blockers", 0).put("originalsChecked", false).putNull("auditProof");
        packet.putArray("groups");
        packet.putArray("instruments");
        post(ADMIN + "seal", reviewer, packet.deepCopy().put("registration", different(registration)), 409);
        post(ADMIN + "seal", reviewer, packet, 400);
        retest(submission, digest, scenes.size());
        assertTrue(progress.equals(get(status, reviewer, 200)));
        assertTrue(progress.path("result").equals(get(TRIAL + query, owner, 200)));
    }

    private static void checkProgress(JsonNode progress, UUID id, String digest, String registration) {
        var result = progress.path("result");
        assertTrue(id.toString().equals(result.path("submissionId").asText()));
        assertTrue(digest.equals(result.path("digest").asText()));
        assertEquals(registration == null ? "NONE" : "COLLECTING", result.path("stage").asText());
        assertFalse(result.hasNonNull("assessment"));
        result.fieldNames().forEachRemaining(key ->
                assertTrue(List.of("submissionId", "digest", "stage", "assessment").contains(key)));
        assertEquals(registration != null, progress.required("organizer").booleanValue());
        assertFalse(progress.required("voted").booleanValue());
        assertEquals(0, progress.path("reviewCount").asInt(-1));
        assertFalse(progress.required("needsReconciliation").booleanValue());
        if (registration == null) assertFalse(progress.hasNonNull("registration"));
        else assertTrue(registration.equals(progress.path("registration").asText()));
    }

    private void retest(UUID submission, String digest, int count) throws IOException {
        String plan = RETEST + "plan?submissionId=" + submission + "&digest=" + digest + "&scene=";
        String save = RETEST + "save";
        get(plan + 5, null, 401);
        get(plan + 5, other, 404);
        get(plan.replace(digest, different(digest)) + 5, owner, 404);
        get(plan + (count + 1), owner, 404);
        var before = get(plan + 5, owner, 200);
        assertEquals(0, before.path("revision").asInt(-1));
        var next = target(submission, digest).put("scene", 5).put("expectedRevision", 0)
                .put("requestId", UUID.randomUUID().toString()).put("resolved", false)
                .put("observation", "TEST 第五场采用室内档案，尚无实地核验")
                .put("change", "下轮复核档案入口及提示文字").put("targetVersion", "TEST 档案演练")
                .put("criterion", "不启用定位即可阅读档案并提交选择");
        post(save, other, next, 404);
        post(save, owner, next.deepCopy().put("digest", different(digest)), 404);
        assertTrue(before.equals(get(plan + 5, owner, 200)));
        var saved = post(save, owner, next, 200);
        assertEquals(1, saved.path("revision").asInt(-1));
        for (String key : List.of("submissionId", "digest", "scene", "observation", "change", "targetVersion",
                "criterion", "resolved")) assertTrue(next.required(key).equals(saved.path(key)), key);
        assertTrue(saved.equals(post(save, owner, next, 200)));
        post(save, owner, next.deepCopy().put("requestId", UUID.randomUUID().toString()), 409);
        post(save, owner, next.deepCopy().put("scene", 14), 409);
        assertTrue(saved.equals(get(plan + 5, owner, 200)));
        assertEquals(0, get(plan + 14, owner, 200).path("revision").asInt(-1));
        get(plan + 5, other, 404);
    }

    private static ObjectNode template(UUID id, String digest) throws IOException {
        String server = System.getenv("GITHUB_SHA");
        assertTrue(server != null && server.matches("[0-9a-f]{40}") && server.equals(System.getenv("SOURCE_SHA")),
                "This rehearsal requires the exact checked-out Actions revision");
        var plan = target(id, digest).put("appCommit", APP).put("serverCommit", server)
                .put("siteProof", templateDigest("archive"));
        // Match StudioTrialDesk.generate. No login, survey or participation is attached to any UUID.
        var roster = plan.putArray("roster");
        for (int round = 1; round <= 2; round++) {
            for (int group = 1; group <= 12; group++) {
                var seats = roster.addObject().put("slot", String.format(Locale.ROOT, "R%d-G%02d", round, group))
                        .putArray("players");
                seats.add(UUID.randomUUID().toString());
                if (group > 6) seats.add(UUID.randomUUID().toString());
            }
        }
        var protocols = plan.putArray("protocols");
        protocols.addObject().put("name", "PXI").put("protocolDigest", templateDigest("pxi"))
                .put("minimumSample", 30).put("minimum", 0).put("maximum", 100);
        protocols.addObject().put("name", "GUESS-18").put("protocolDigest", templateDigest("guess18"))
                .put("minimumSample", 30).put("minimum", 1).put("maximum", 7);
        return plan;
    }

    private static String templateDigest(String name) throws IOException {
        try (var stream = StudioTrialHttpProbe.class.getResourceAsStream("/fixtures/studio-trial/" + name + ".txt")) {
            assertNotNull(stream);
            return CanonicalDigest.sha256Hex(new String(stream.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private static String different(String digest) {
        return (digest.startsWith("0") ? "1" : "0") + digest.substring(1);
    }

    private static ObjectNode target(UUID submission, String digest) {
        return JSON.createObjectNode().put("submissionId", submission.toString()).put("digest", digest);
    }

    private JsonNode get(String path, String actor, int code) throws IOException {
        return http.request(HttpMethod.GET, path, actor, null, null, code).path("data");
    }

    private JsonNode post(String path, String actor, ObjectNode body, int code) throws IOException {
        return http.request(HttpMethod.POST, path, actor, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(body), code).path("data");
    }
}
