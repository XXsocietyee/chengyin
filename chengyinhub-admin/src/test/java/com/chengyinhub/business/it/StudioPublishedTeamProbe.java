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
    private JsonNode firstClaim, resolvedClaim;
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
        play(card, document, prior, null);
    }

    void playDawn(JsonNode listing, byte[] document, StudioPublishedTeamProbe weekly) throws Exception {
        assertNotNull(weekly);
        play(listing, document, null, weekly);
        assertEquals(Set.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 24), nodes.keySet());
        assertTrue(java.util.Collections.disjoint(weekly.nodes.values(), nodes.values()));
        assertEquals(7, nodes.keySet().stream().filter(i -> "kit".equals(scenes.get(i - 1).required("game").asText())).count());
        assertEquals(6, nodes.keySet().stream().filter(i -> scenes.get(i - 1).has("echo")).count());
        var recap = captainEnd.required("recap");
        assertEquals(JSON.createArrayNode().add(6).add(15), recap.required("partners"));
        assertEquals(7, recap.at("/decisions/0/scene").asInt());
        assertEquals(16, recap.at("/decisions/1/scene").asInt());
        for (String player : List.of(captain, partner))
            post("memory/read", player, weekly.finishContext(), 409);
    }

    private void play(JsonNode card, byte[] document, StudioPublishedTeamProbe prior,
                      StudioPublishedTeamProbe weekly) throws Exception {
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

        if (weekly != null) {
            assertTrue(captain.equals(weekly.captain) && partner.equals(weekly.partner));
            assertEquals(weekly.card.required("workId"), card.required("workId"));
            assertEquals(weekly.card.required("revision").asInt() + 1, card.required("revision").asInt());
            team = weekly.team;
            // Changing the public pointer must not move or erase an existing signed room.
            post(LAUNCH, captain, weekly.launch(UUID.randomUUID()), 404);
            assertTrue(weekly.captainEnd.equals(post(LAUNCH, captain, weekly.launch(weekly.start), 200)));
            for (String player : List.of(captain, partner)) {
                var read = get("channel/state?teamId=" + team, player, 200);
                weekly.verify(read, player.equals(captain));
                assertTrue(read.equals(player.equals(captain) ? weekly.captainEnd : weekly.partnerEnd));
            }
        } else if (origin == null) {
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
        if (weekly != null) {
            assertNotEquals(weekly.room, room);
            assertNotEquals(weekly.edition, edition);
        }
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
        String fixture = weekly != null ? "dawn.json" : origin == null ? "lowtide.json" : "shadowstage.json";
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
        if (weekly == null) checkPrivateMemory();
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
        for (String key : List.of("clueA", "clueB", "answer", "solution", "echo", "scenes")) {
            assertTrue(raw.findValue(key) == null && theme.findValue(key) == null, key);
        }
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
        if (scene.has("echo")) {
            for (String branch : List.of("first", "second"))
                assertFalse(theme.toString().contains(scene.get("echo").required(branch).toString()));
        }
        if ("field.site".equals(adapter(scene))) {
            assertEquals(raw.required("clue"), theme.required("siteClue"));
            assertEquals(raw.hasNonNull("visit"), theme.hasNonNull("visit"));
            if (raw.hasNonNull("visit")) assertEquals(raw.required("visit"), theme.required("visit"));
            String secretLine = scene.required("clueB").asText().lines().toList().getLast();
            assertFalse(raw.toString().contains(secretLine) || theme.toString().contains(secretLine));
        }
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

    void afterDawnRevocation() throws IOException {
        post(LAUNCH, captain, launch(UUID.randomUUID()), 403);
        assertTrue(captainEnd.equals(post(LAUNCH, captain, launch(start), 200)));
        assertTrue(captainEnd.equals(end(captain, true)));
        assertTrue(partnerEnd.equals(end(partner, false)));
        // The weekly probe still owns the shared team's exit and both private history checks.
    }

    void awaitLaunchWindow() throws InterruptedException {
        // At most six launches per minute per captain. Keep both original start/replay checks.
        long remaining = TimeUnit.SECONDS.toNanos(61) - (System.nanoTime() - startReplayAt);
        if (remaining > 0) TimeUnit.NANOSECONDS.sleep(remaining);
    }

    /** Invoke after the operator has revoked the public authorization, without delisting the invitation. */
    void afterRevocation(JsonNode reinstated) throws Exception {
        assertNotNull(captainEnd);
        assertNotNull(origin);
        assertTrue(origin.card.path("workId").equals(reinstated.path("workId")));
        assertEquals(origin.card.path("revision").asInt() + 1, reinstated.path("revision").asInt());
        awaitLaunchWindow();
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

    // A virtual order claim based on the signed run. No simulated location, arrival or player history.
    void playWeekly(StudioPublishingHttpProbe.Weekly weekly, String reviewer) throws Exception {
        card = weekly.card();
        scenes = JSON.readTree(StudioPublishingHttpProbe.WEEKLY).at("/story/scenes");
        capabilities = capabilities();
        var created = post("crew/create", captain, Map.of("requestId", UUID.randomUUID()), 200);
        team = created.required("teamId").asLong();
        assertTrue(team > 0 && created.required("leader").asBoolean());
        var joined = post("crew/join", partner, Map.of("code", created.required("code").asText()), 200);
        assertEquals(team, joined.required("teamId").asLong());
        assertEquals(2, joined.required("count").asInt());
        assertEquals(created.required("conversationId"), joined.required("conversationId"));
        var opened = post(LAUNCH, captain, launch(start), 200);
        room = UUID.fromString(opened.required("roomId").asText());
        edition = UUID.fromString(opened.required("releaseId").asText());
        verify(opened, true);
        var peer = get("channel/state?teamId=" + team, partner, 200);
        verify(peer, false);
        assertEquals(opened.required("stationPack"), peer.required("stationPack"));
        assertEquals("site", opened.required("field").asText());
        var visit = opened.required("visit");
        assertEquals(StudioPublishingHttpProbe.PAVILION, visit.required("landmark").asText());
        assertEquals(StudioPublishingHttpProbe.ADDRESS, visit.required("address").asText());
        assertEquals(weekly.binding().required("bindingRevision"), visit.required("revision"));
        assertEquals(weekly.binding().required("observation"), visit.required("observation"));
        assertEquals(weekly.binding().required("accessibleAlternative"), visit.required("alternative"));
        long deadline = visit.required("openUntil").asLong();
        assertTrue(deadline > System.currentTimeMillis() && deadline <= weekly.binding().required("validUntil").asLong());
        assertFalse(visit.hasNonNull("verifiedUntil"));
        assertFalse(visit.has("bindingId") || visit.has("placeId") || visit.has("reviewerId") || visit.has("basis"));
        String clue = opened.required("clue").asText();
        assertTrue(clue.startsWith(StudioPublishingHttpProbe.PAVILION + "\n"));
        assertFalse(clue.contains("答案") || clue.contains("七"));
        long lamps = clue.chars().filter(c -> c == '●').count();
        assertEquals(7L, lamps);
        post("season/status", captain, Map.of("teamId", team, "roomId", room,
                "revision", opened.required("revision").asInt()), 409);
        var next = answerWeekly(captain, opened, String.valueOf("零一二三四五六七八九".charAt((int) lamps)));
        verify(next, true);
        var board = get("channel/state?teamId=" + team, partner, 200);
        verify(board, false);
        assertEquals(next.required("stationPack"), board.required("stationPack"));
        assertTrue(board.required("prompt").asText().contains("东廊三盏，西廊四盏"));
        assertTrue(board.required("options").toString().contains("西廊"));
        var last = answerWeekly(partner, board, "西廊");
        partnerEnd = last;
        verify(last, false);
        assertTrue(last.required("finished").asBoolean());
        assertEquals(2, last.at("/recap/stages").asInt());
        var context = Map.of("teamId", team, "roomId", room, "revision", last.required("revision").asInt());
        for (var player : List.of(captain, partner)) {
            var finished = get("channel/state?teamId=" + team, player, 200);
            verify(finished, player.equals(captain));
            if (player.equals(captain)) captainEnd = finished;
            else assertTrue(partnerEnd.equals(finished));
            assertEquals(last.required("stationPack"), finished.required("stationPack"));
            assertTrue(finished.hasNonNull("lastAnswerRequestId"));
            assertTrue(post("season/history", player, Map.of(), 200).required("items").isEmpty());
        }
        var status = post("season/status", captain, context, 200);
        assertEquals(status, post("season/status", partner, context, 200));
        assertEquals(1, status.required("sites").size());
        var site = status.at("/sites/0");
        assertEquals(1, site.required("scene").asInt());
        assertEquals(weekly.binding().required("sceneId"), site.required("sceneId"));
        assertEquals(visit.required("revision"), site.required("bindingRevision"));
        assertEquals(visit.required("landmark"), site.required("label"));
        assertFalse(site.hasNonNull("receipt"));
        firstClaim = claim(captain, context, status, true);
        assertFalse(post("season/status", partner, context, 200).at("/sites/0").hasNonNull("receipt"));
        var secondClaim = claim(partner, context, status, false);
        assertNotEquals(firstClaim.required("claimId"), secondClaim.required("claimId"));
        post("season/receipt", captain, Map.of("requestId", secondClaim.required("requestId")), 404);
        post("season/history", partner, Map.of("before", firstClaim.required("claimId")), 404);
        resolveOrder(secondClaim, reviewer);
        assertEquals(firstClaim, post("season/status", captain, context, 200).at("/sites/0/receipt"));
        assertEquals(resolvedClaim, post("season/status", partner, context, 200).at("/sites/0/receipt"));
    }

    private JsonNode answerWeekly(String player, JsonNode view, String input) throws IOException {
        var requestId = UUID.randomUUID();
        var result = post("channel/answer", player, Map.of("teamId", team, "roomId", room, "requestId", requestId,
                "revision", view.required("revision").asInt(), "answer", input), 200);
        assertEquals(requestId.toString(), result.required("lastAnswerRequestId").asText());
        return result;
    }

    private JsonNode claim(String player, Map<String, ?> context, JsonNode status, boolean winner) throws IOException {
        var body = new HashMap<String, Object>(context);
        var request = UUID.randomUUID();
        body.put("requestId", request);
        body.put("sceneId", status.at("/sites/0/sceneId").asText());
        body.put("seasonStart", status.required("seasonStart").asLong());
        int binding = status.at("/sites/0/bindingRevision").asInt();
        body.put("bindingRevision", binding - 1);
        post("season/claim", player, body, 409);
        body.put("bindingRevision", binding);
        var result = post("season/claim", player, body, 200);
        assertEquals(request.toString(), result.required("requestId").asText());
        assertEquals(room.toString(), result.required("roomId").asText());
        assertEquals(status.at("/sites/0/sceneId"), result.required("sceneId"));
        assertEquals(status.required("seasonStart"), result.required("seasonStart"));
        assertEquals(status.required("expiresAt"), result.required("expiresAt"));
        assertEquals(winner, result.required("won").booleanValue());
        assertFalse(result.has("memberId") || result.has("placeId") || result.has("owner") || result.has("winner"));
        assertEquals(result, post("season/claim", player, body, 200));
        body.put("requestId", UUID.randomUUID());
        post("season/claim", player, body, 409);
        assertPrivateReceipt(player, result);
        return result;
    }

    private void resolveOrder(JsonNode second, String reviewer) throws IOException {
        String claimId = second.required("claimId").asText();
        var appeal = Map.of("claimId", claimId, "reason", "ORDER", "requestId", UUID.randomUUID());
        post("season/appeal", captain, appeal, 404);
        var pending = post("season/appeal", partner, appeal, 200);
        assertEquals("PENDING", pending.required("appealStatus").asText());
        assertEquals(pending, post("season/appeal", partner, appeal, 200));
        assertPrivateReceipt(partner, pending);
        String admin = "/business/studio/season-review/";
        var queue = http.request(HttpMethod.GET, admin + "queue", reviewer, null, null, 200).path("data");
        assertEquals(1, queue.required("items").size());
        var ticket = queue.at("/items/0");
        assertEquals(claimId, ticket.required("claimId").asText());
        assertEquals("ORDER", ticket.required("reason").asText());
        assertFalse(ticket.required("won").booleanValue());
        assertTrue(ticket.required("firstAt").asLong() <= ticket.required("claimedAt").asLong());
        assertEquals(second.required("claimedAt"), ticket.required("claimedAt"));
        for (var field : List.of("memberId", "placeId", "winner", "owner", "roomId", "label", "address"))
            assertFalse(ticket.has(field));
        var decision = JSON.writeValueAsBytes(Map.of("claimId", claimId, "status", "DISMISSED",
                "requestId", UUID.randomUUID()));
        for (int i = 0; i < 2; i++) {
            var outcome = http.request(HttpMethod.POST, admin + "decide", reviewer, MediaType.APPLICATION_JSON,
                    decision, 200).path("data");
            assertEquals(claimId, outcome.required("claimId").asText());
            assertEquals("DISMISSED", outcome.required("status").asText());
        }
        assertTrue(http.request(HttpMethod.GET, admin + "queue", reviewer, null, null, 200)
                .at("/data/items").isEmpty());
        resolvedClaim = post("season/appeal", partner, appeal, 200);
        assertEquals("DISMISSED", resolvedClaim.required("appealStatus").asText());
        assertEquals("ORDER", resolvedClaim.required("reason").asText());
        assertEquals(second.required("claimedAt"), resolvedClaim.required("claimedAt"));
        assertFalse(resolvedClaim.required("won").booleanValue());
        assertPrivateReceipt(partner, resolvedClaim);
    }

    private void assertPrivateReceipt(String token, JsonNode receipt) throws IOException {
        var lookup = Map.of("requestId", receipt.required("requestId").asText());
        assertEquals(receipt, post("season/receipt", token, lookup, 200));
        var history = post("season/history", token, Map.of(), 200);
        assertEquals(1, history.required("items").size());
        assertEquals(receipt, history.at("/items/0"));
        assertFalse(history.required("hasMore").asBoolean(true));
    }

    void checkWeeklyClosure(StudioPublishingHttpProbe.Weekly weekly) throws IOException {
        var context = Map.of("teamId", team, "roomId", room, "revision", partnerEnd.required("revision").asInt());
        var sites = post("season/status", partner, context, 200).required("sites");
        assertTrue(sites.isArray() && sites.isEmpty());
        var old = new HashMap<String, Object>(context);
        old.put("bindingRevision", weekly.binding().required("bindingRevision").asInt());
        old.put("sceneId", firstClaim.required("sceneId").asText());
        old.put("seasonStart", firstClaim.required("seasonStart").asLong());
        old.put("requestId", UUID.randomUUID());
        post("season/claim", captain, old, 409);
        old.put("requestId", firstClaim.required("requestId").asText());
        assertEquals(firstClaim, post("season/claim", captain, old, 200));
    }

    void checkWeeklyHistoryAfterExit() throws IOException {
        for (var player : List.of(partner, captain)) {
            assertTrue(post("crew/leave", player, Map.of("teamId", team), 200).required("left").asBoolean());
            get("channel/state?teamId=" + team, player, 404);
            assertPrivateReceipt(player, player.equals(captain) ? firstClaim : resolvedClaim);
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
