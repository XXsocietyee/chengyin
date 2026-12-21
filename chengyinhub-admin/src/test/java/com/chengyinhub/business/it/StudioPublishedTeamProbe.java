package com.chengyinhub.business.it;

import com.chengyinhub.business.service.support.StudioChannelService;
import com.chengyinhub.business.service.support.StudioStationCompilerTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.security.Signature;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/** Two independently logged-in readers, no author credentials or server-side state injection. */
final class StudioPublishedTeamProbe {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String ROOT = "/api/studio/";
    private static final String LAUNCH = "directory/launch";
    private final StudioStoryPlayProbe.Http http;
    private final String captain;
    private final String partner;
    private final PublicKey pin;
    private final Map<Integer, Long> nodes = new HashMap<>();
    private final UUID start = UUID.randomUUID();
    private long team;
    private long startReplayAt;
    private JsonNode card, scenes, captainEnd, partnerEnd;
    private StudioPublishedTeamProbe origin;
    private JsonNode personalRead, peerRead;
    private final Set<Integer> checkedPerspectives = new HashSet<>();
    private UUID room, edition;
    private List<String> capabilities;

    StudioPublishedTeamProbe(StudioStoryPlayProbe.Http http, String captain, String partner, PublicKey pin) {
        this.http = http;
        this.captain = captain;
        this.partner = partner;
        this.pin = pin;
    }

    void play(JsonNode card, byte[] document, StudioPublishedTeamProbe prior) throws Exception {
        assertNotNull(pin);
        assertFalse(captain.equals(partner));
        origin = prior;
        this.card = card.deepCopy();
        var story = JSON.readTree(document).path("story");
        scenes = story.path("scenes");
        assertEquals(24, scenes.size());
        assertEquals(scenes.size(), card.path("scenes").asInt());
        assertTrue(story.path("title").equals(card.path("title")));
        assertTrue(card.path("topicId").asLong() > 0 && card.path("activityId").asLong() > 0);
        assertTrue(card.path("revision").asInt() > 0);
        assertFalse(card.has("submissionId") || card.has("digest") || card.has("ownerId"));
        capabilities = capabilities();
        var readiness = get("directory/signing", captain, 200);
        assertTrue(readiness.path("proof").isTextual());
        Signature signer = Signature.getInstance("Ed25519");
        signer.initVerify(pin);
        signer.update("chein.studio.test.signer.v1".getBytes(StandardCharsets.UTF_8));
        assertTrue(signer.verify(readiness.path("proof").binaryValue()));

        if (origin == null) {
            var created = post("crew/create", captain, Map.of("requestId", UUID.randomUUID()), 200);
            team = created.path("teamId").asLong();
            assertTrue(team > 0 && created.path("leader").asBoolean() && created.path("conversationId").asLong() > 0);
            var joined = post("crew/join", partner, Map.of("code", created.path("code").asText()), 200);
            assertTrue(team == joined.path("teamId").asLong() && !joined.path("leader").asBoolean(true));
            assertTrue(created.path("conversationId").equals(joined.path("conversationId")));
            assertFalse(joined.hasNonNull("code"));
        } else {
            assertTrue(captain.equals(origin.captain) && partner.equals(origin.partner));
            assertFalse(card.path("workId").equals(origin.card.path("workId")));
            assertNotNull(origin.personalRead);
            team = origin.team;
            assertTrue(origin.captainEnd.equals(origin.end(captain, true)));
            assertTrue(origin.partnerEnd.equals(origin.end(partner, false)));
        }
        for (String token : List.of(captain, partner)) {
            assertEquals(2, get("crew/status?teamId=" + team, token, 200).path("count").asInt());
        }

        var opened = post(LAUNCH, captain, launch(start), 200);
        room = UUID.fromString(opened.path("roomId").asText());
        edition = UUID.fromString(opened.path("releaseId").asText());
        if (origin != null) {
            assertNotEquals(origin.room, room);
            assertNotEquals(origin.edition, edition);
            post("memory/read", captain, Map.of("teamId", team, "roomId", origin.room,
                    "revision", origin.captainEnd.path("revision").asInt()), 409);
        }
        assertFalse(edition.toString().equals(card.path("workId").asText()));
        verify(opened, true);
        assertTrue(opened.equals(post(LAUNCH, captain, launch(start), 200)));
        startReplayAt = System.nanoTime();
        String fixture = origin == null ? "lowtide.json" : "shadowstage.json";
        new StudioStoryPlayProbe(http, team, captain, partner, this::verify).playPublished(fixture, document, opened);
        assertEquals(20, nodes.size());
        assertEquals(20, new HashSet<>(nodes.values()).size());
        captainEnd = end(captain, true);
        partnerEnd = end(partner, false);
        assertTrue(captainEnd.path("recap").equals(partnerEnd.path("recap")));
        assertTrue(captainEnd.path("stationPack").equals(partnerEnd.path("stationPack")));
        if (origin != null) {
            assertEquals(Set.of(1, 5, 6, 9, 14, 17, 19), checkedPerspectives);
            assertTrue(origin.personalRead.equals(post("memory/read", captain, Map.of(), 200)));
            assertTrue(origin.peerRead.equals(post("memory/read", partner, Map.of(), 200)));
            var clear = Map.of("expectedVersion", origin.personalRead.path("version").asText());
            var cleared = post("memory/clear", captain, clear, 200);
            assertTrue(cleared.equals(post("memory/read", captain, Map.of(), 200)));
            assertFalse(cleared.path("version").equals(origin.personalRead.path("version")));
            assertTrue(cleared.path("facts").isEmpty() && !cleared.hasNonNull("expiresAt"));
        }
        checkPrivateMemory();
    }

    // Advertise only adapters understood by this probe, including the unchosen routes.
    private List<String> capabilities() throws IOException {
        Set<String> catalog = new HashSet<>(), required = new TreeSet<>();
        for (var entry : get("catalog", captain, 200)) {
            assertTrue(catalog.add(entry.path("key").asText() + "@" + entry.path("version").asInt()));
        }
        for (var scene : scenes) required.add(adapter(scene) + "@1");
        assertTrue(catalog.containsAll(required));
        return List.copyOf(required);
    }

    private static String adapter(JsonNode scene) {
        String game = scene.path("game").asText();
        return switch (game) {
            case "kit", "field" -> game + "." + scene.path("items").asText();
            default -> game;
        };
    }

    private Map<String, Object> launch(UUID request) {
        return launch(card, request);
    }

    private Map<String, Object> launch(JsonNode listing, UUID request) {
        return Map.of("teamId", team, "requestId", request, "workId", listing.path("workId").asText(),
                "revision", listing.path("revision").asInt(), "capabilities", capabilities);
    }

    private void verify(JsonNode raw, boolean leader) throws IOException {
        assertTrue(raw.hasNonNull("stationPack") && raw.hasNonNull("publication"));
        assertTrue(room.toString().equals(raw.path("roomId").asText()));
        assertTrue(edition.toString().equals(raw.path("releaseId").asText()));
        assertFalse(raw.has("submissionId") || raw.has("document") || raw.has("facts") || raw.has("memory")
                || raw.has("effects") || raw.has("available"));
        for (String key : List.of("workId", "revision", "topicId", "activityId")) {
            assertTrue(card.path(key).equals(raw.path("publication").path(key)), "public reference drift: " + key);
        }
        JsonNode theme;
        try {
            var view = JSON.treeToValue(raw, StudioChannelService.View.class);
            theme = StudioStationCompilerTest.verifyStation(pin, view);
        } catch (Exception invalid) {
            throw new IOException("Invalid signed HTTP station");
        }
        assertFalse(theme.has("submissionId") || theme.has("document") || theme.has("clue")
                || theme.has("facts") || theme.has("effects") || theme.has("memory") || theme.has("available"));
        assertTrue(raw.path("style").asText().toUpperCase(Locale.ROOT).equals(theme.path("style").asText()));
        var station = theme.at("/chapters/0/stations/0");
        var node = raw.at("/publication/nodeId");
        if (raw.path("finished").asBoolean()) {
            assertTrue(node.isMissingNode() || node.isNull());
            assertEquals("game.studioend@1", station.path("task").asText());
            assertFalse(theme.has("kit"));
            return;
        }
        int number = raw.path("scene").asInt();
        assertTrue(number > 0 && number <= scenes.size() && node.asLong() > 0);
        assertTrue(nodes.computeIfAbsent(number, k -> node.asLong()) == node.asLong());
        JsonNode scene = scenes.get(number - 1);
        String task = "game.studio" + adapter(scene).replace(".", "").toLowerCase(Locale.ROOT) + "@1";
        assertEquals(task, station.path("task").asText());
        assertTrue(scene.path("prompt").equals(station.path("before")));
        if ("kit".equals(scene.path("game").asText())) {
            assertTrue(raw.hasNonNull("kit") && raw.path("kit").equals(theme.path("kit")));
        } else {
            assertFalse(theme.has("kit"));
        }
        // The signed payload is shared, the per-seat clue is not. Inspect the decoded bytes too.
        if ("partners".equals(scene.path("game").asText())) {
            String a = scene.path("clueA").asText(), b = scene.path("clueB").asText();
            assertTrue((leader ? a : b).equals(raw.path("clue").asText()));
            assertFalse(raw.toString().contains(leader ? b : a));
            assertFalse(theme.toString().contains(a) || theme.toString().contains(b));
        }
        if (origin != null && leader) checkPerspective(number, raw);
    }

    // Use the live signed room's actual revision. Read the two personal responses
    // separately; neither client can send a category, a source work or a member ID.
    private void checkPerspective(int number, JsonNode view) throws IOException {
        String effect = switch (number) {
            case 1 -> ""; // a true/false game must not inherit any of the three perspectives
            case 5, 14 -> "ARCHIVE";
            case 6, 17 -> "COOP";
            case 9, 19 -> "FORK";
            default -> null;
        };
        if (effect == null || !checkedPerspectives.add(number)) return;
        var context = Map.of("teamId", team, "roomId", room, "revision", view.path("revision").asInt(-1));
        var own = post("memory/read", captain, context, 200);
        var peer = post("memory/read", partner, context, 200);
        assertTrue(origin.peerRead.equals(peer), "teammate received data from another player's memory");
        assertEquals(5, own.size());
        for (String field : List.of("facts", "expiresAt", "version", "available")) {
            assertTrue(origin.personalRead.path(field).equals(own.path(field)), field);
        }
        var expected = JSON.createArrayNode();
        if (!effect.isEmpty()) expected.add(effect);
        assertTrue(expected.equals(own.path("effects")), "incorrect memory at scene " + number);
    }

    private JsonNode end(String token, boolean leader) throws IOException {
        var result = get("channel/state?teamId=" + team, token, 200);
        verify(result, leader);
        assertTrue(result.path("finished").asBoolean() && result.hasNonNull("lastAnswerRequestId"));
        assertEquals(22, result.path("revision").asInt());
        assertEquals(0, result.path("scene").asInt(-1));
        assertEquals(20, result.at("/recap/stages").asInt());
        return result;
    }

    private void checkPrivateMemory() throws IOException {
        var context = Map.of("teamId", team, "roomId", room, "revision", captainEnd.path("revision").asInt());
        var empty = JSON.createArrayNode();
        var categories = JSON.createArrayNode().add("COOP").add("FORK").add("ARCHIVE");
        var initial = post("memory/read", captain, context, 200);
        var peer = post("memory/read", partner, context, 200);
        for (var state : List.of(initial, peer)) {
            assertTrue(categories.equals(state.path("available")) && empty.equals(state.path("facts")));
            assertTrue(empty.equals(state.path("effects")) && !state.hasNonNull("expiresAt"));
        }
        UUID before = UUID.fromString(initial.path("version").asText());
        assertFalse(before.toString().equals(peer.path("version").asText()));
        var body = new HashMap<String, Object>(context);
        body.put("expectedVersion", before);
        body.put("consent", false);
        post("memory/remember", captain, body, 400);
        assertTrue(initial.equals(post("memory/read", captain, context, 200)));
        body.put("consent", true);
        var saved = post("memory/remember", captain, body, 200);
        UUID version = UUID.fromString(saved.path("version").asText());
        assertFalse(before.equals(version));
        assertTrue(categories.equals(saved.path("facts")) && saved.path("expiresAt").asLong() > 0);
        assertTrue(saved.equals(post("memory/read", captain, context, 200)));
        var personal = post("memory/read", captain, Map.of(), 200);
        assertTrue(categories.equals(personal.path("facts")) && empty.equals(personal.path("available")));
        assertTrue(empty.equals(personal.path("effects")) && personal.size() == 5);
        assertTrue(saved.path("version").equals(personal.path("version")));
        assertTrue(saved.path("expiresAt").equals(personal.path("expiresAt")));
        assertTrue(peer.equals(post("memory/read", partner, context, 200)));
        assertTrue(captainEnd.equals(end(captain, true)));
        assertTrue(partnerEnd.equals(end(partner, false)));
        if (origin == null) {
            personalRead = personal;
            peerRead = post("memory/read", partner, Map.of(), 200);
            assertTrue(peer.path("version").equals(peerRead.path("version")));
            for (String key : List.of("facts", "effects", "available"))
                assertTrue(empty.equals(peerRead.path(key)), key);
            return; // Keep A's explicit opt-in until both players have finished B.
        }
        var clear = Map.of("expectedVersion", version);
        post("memory/clear", partner, clear, 409);
        var cleared = post("memory/clear", captain, clear, 200);
        var fresh = UUID.fromString(cleared.path("version").asText());
        assertFalse(fresh.equals(version) || fresh.equals(before));
        assertTrue(empty.equals(cleared.path("facts")) && !cleared.hasNonNull("expiresAt"));
        post("memory/remember", captain, body, 409);
        assertTrue(cleared.equals(post("memory/read", captain, Map.of(), 200)));
        assertTrue(peer.equals(post("memory/read", partner, context, 200)));
    }

    Map<String, Object> finishContext() {
        assertTrue(captainEnd.path("finished").asBoolean());
        return Map.of("teamId", team, "roomId", room, "revision", captainEnd.path("revision").asInt());
    }

    Map<String, Object> reportRoom() {
        assertNotNull(partnerEnd);
        assertTrue(room.toString().equals(partnerEnd.path("roomId").asText()));
        assertTrue(partnerEnd.hasNonNull("stationPack"));
        return Map.of("teamId", team, "roomId", room);
    }

    void rejectPriorRoomEvidence() throws IOException {
        // Same team, different real room. The visible card must not mask invalid room evidence.
        post("directory/report", partner, Map.of("teamId", team, "roomId", origin.room,
                "workId", card.path("workId").asText(), "revision", card.path("revision").asInt(),
                "reason", "PRIVACY", "requestId", UUID.randomUUID()), 404);
    }

    void afterVersionBlock() throws IOException {
        // The first review has been revoked, but the publisher's grant is still active.
        post(LAUNCH, captain, origin.launch(UUID.randomUUID()), 403);
        assertTrue(captainEnd.equals(end(captain, true)));
        assertTrue(partnerEnd.equals(end(partner, false)));
    }

    /** Invoke after the operator has revoked the public authorization, without delisting the invitation. */
    void afterRevocation(JsonNode reinstated) throws Exception {
        assertNotNull(captainEnd);
        assertNotNull(origin);
        assertTrue(origin.card.path("workId").equals(reinstated.path("workId")));
        assertEquals(origin.card.path("revision").asInt() + 1, reinstated.path("revision").asInt());
        // At most six launches per minute per captain. Keep both original start/replay checks.
        long remaining = TimeUnit.SECONDS.toNanos(61) - (System.nanoTime() - startReplayAt);
        if (remaining > 0) TimeUnit.NANOSECONDS.sleep(remaining);
        post(LAUNCH, captain, origin.launch(UUID.randomUUID()), 404);
        post(LAUNCH, captain, origin.launch(reinstated, UUID.randomUUID()), 403);
        post(LAUNCH, captain, launch(UUID.randomUUID()), 403);
        assertTrue(captainEnd.equals(post(LAUNCH, captain, launch(start), 200)));
        assertTrue(captainEnd.equals(end(captain, true)));
        assertTrue(partnerEnd.equals(end(partner, false)));
        for (String token : List.of(partner, captain)) {
            assertTrue(post("crew/leave", token, Map.of("teamId", team), 200).path("left").asBoolean());
            get("channel/state?teamId=" + team, token, 404);
            get("crew/status?teamId=" + team, token, 404);
        }
    }

    private JsonNode get(String path, String token, int expected) throws IOException {
        return http.request(HttpMethod.GET, ROOT + path, token, null, null, expected).path("data");
    }

    private JsonNode post(String path, String token, Object body, int expected) throws IOException {
        return http.request(HttpMethod.POST, ROOT + path, token, MediaType.APPLICATION_JSON,
                JSON.writeValueAsBytes(body), expected).path("data");
    }
}
