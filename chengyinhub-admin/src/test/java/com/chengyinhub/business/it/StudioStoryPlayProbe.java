package com.chengyinhub.business.it;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Normal HTTP rehearsal with the two existing SMS sessions and the public author's answer key.
 * The server creates and owns every board, room, revision and seat. No direct service calls.
 * Site puzzles use only the supplied archive. Tape, beacon, dial, filter and duet submit puzzle answers.
 * Other local actions only exercise their receipts. This does not verify device interaction,
 * on-device AI, sensor data, physical presence, human comprehension or a quality score.
 */
final class StudioStoryPlayProbe {
    @FunctionalInterface
    interface Http {
        JsonNode request(HttpMethod method, String path, String token, MediaType type,
                         byte[] body, int expectedCode) throws IOException;
    }

    @FunctionalInterface
    interface SignedStation {
        void verify(JsonNode view, boolean captain) throws IOException;
    }

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CHANNEL = "/api/studio/channel/";
    private static final Set<String> ORIGINALS = Set.of("kite.json", "lowtide.json", "shadowstage.json", "wintergarden.json");
    private static final Set<String> STRICT_FIELDS = Set.of("dial", "tape", "beacon", "filter", "duet");
    private static final MediaType DOCUMENT = MediaType.parseMediaType("application/vnd.chein.studio+json");
    private final Http http;
    private final long team;
    private final String captain;
    private final String partner;
    private final SignedStation signed;
    private final Set<UUID> rooms = new HashSet<>();
    private final Set<UUID> challenges = new HashSet<>();
    private final Set<String> receiptsRejected = new HashSet<>();

    StudioStoryPlayProbe(Http http, long team, String captain, String partner) {
        this(http, team, captain, partner, null);
    }

    StudioStoryPlayProbe(Http http, long team, String captain, String partner, SignedStation signed) {
        this.http = http;
        this.team = team;
        this.captain = captain;
        this.partner = partner;
        this.signed = signed;
    }

    static Resource[] manuscripts() throws IOException {
        var files = new PathMatchingResourcePatternResolver().getResources("classpath:/fixtures/studio24/*.json");
        var names = java.util.Arrays.stream(files).map(Resource::getFilename).toList();
        assertTrue(names.containsAll(ORIGINALS));
        assertEquals(names.size(), new HashSet<>(names).size());
        return files;
    }

    void exercise(UUID priorRoom) throws IOException, InterruptedException {
        assertNull(signed);
        rooms.add(priorRoom);
        var stories = manuscripts();
        int completed = 0;
        for (var story : stories) {
            byte[] document = story.getContentAsByteArray();
            receiptsRejected.clear();
            for (boolean firstFork : List.of(true, false)) {
                completed += play(story.getFilename(), document, firstFork, true);
                completed += play(story.getFilename(), document, firstFork, false);
                // 2 * (open + first miss + 22 revisions) + up to 5 bare receipts = 53/60 GETs.
                // Keep independent reads by both seats after every half-turn.
                TimeUnit.SECONDS.sleep(61);
            }
        }
        assertEquals(80 * stories.length, completed);
        assertEquals(1 + 4 * stories.length, rooms.size());
        playKitBook();
        assertEquals(2 + 4 * stories.length, rooms.size());
    }

    private void playKitBook() throws IOException, InterruptedException {
        JsonNode vectors;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-kit-vectors.json")) {
            assertNotNull(stream);
            vectors = JSON.readTree(stream);
        }
        assertTrue(vectors.isArray());
        assertEquals(42, vectors.size());
        var document = JSON.createObjectNode().put("format", "chein.studio/1");
        var scenes = document.putObject("story").put("title", "美术馆互动核对册")
                .put("style", "cyber").putArray("scenes");
        Set<String> kinds = new HashSet<>();
        for (var v : vectors) {
            String kind = v.path("kind").asText();
            assertTrue(kinds.add(kind), "duplicate kit vector");
            int n = kinds.size();
            scenes.addObject().put("id", UUID.randomUUID().toString()).put("game", "kit").put("route", "both")
                    .put("items", kind).put("prompt", "核对第" + n + "件展品").put("payoff", "已核对第" + n + "件展品")
                    .put("hint", "").put("clueA", v.get("a").textValue()).put("clueB", v.get("b").textValue());
        }
        String start = CHANNEL + "start?teamId=" + team + "&requestId=" + UUID.randomUUID();
        var opened = http.request(HttpMethod.POST, start, captain, DOCUMENT, JSON.writeValueAsBytes(document), 200).path("data");
        UUID room = UUID.fromString(opened.path("roomId").asText());
        assertTrue(rooms.add(room));
        Pair pair = readBoth(room, 0);
        assertTrue(opened.equals(pair.leader()));
        for (int i = 0; i < vectors.size(); i++) {
            // Each half uses 43/60 GETs and at most 33/45 answers per member, including replays.
            if (i == 21) {
                TimeUnit.SECONDS.sleep(61);
                Pair resumed = readBoth(room, i);
                assertTrue(pair.equals(resumed), "kit changed while idle");
                pair = resumed;
            }
            boolean lead = i % 2 == 0;
            JsonNode actor = pair.actor(lead), issued = actor.path("kit"), scene = scenes.get(i);
            String kind = scene.path("items").asText();
            assertEquals(i + 1, actor.path("scene").asInt(-1), kind);
            assertEquals("kit", actor.path("game").asText(), kind);
            assertTrue(scene.path("prompt").equals(actor.path("prompt")), kind);
            assertTrue(scene.path("prompt").equals(issued.path("prompt")), kind);
            assertEquals(kind, issued.path("kind").asText());
            assertTrue(challenges.add(UUID.fromString(issued.path("challengeId").asText())), kind);
            assertEquals(5, issued.size(), kind);
            KitAttempts attempts = attempts(vectors.get(i), issued);
            pair = advance(pair, lead, kit(issued, attempts.wrong()), false, 422);
            pair = advance(pair, lead, kit(pair.actor(lead).path("kit"), attempts.correct()), true, 200);
            String extra = attempts.extra();
            String expected = scene.path("payoff").asText() + (extra.isEmpty() ? "" : "\n" + extra);
            assertTrue(expected.equals(pair.leader().path("feedback").asText()), kind);
            assertEquals(i + 1 == vectors.size(), pair.leader().path("finished").asBoolean(), kind);
        }
        assertEquals(42, pair.leader().path("revision").asInt(-1));
        assertEquals(0, pair.leader().path("scene").asInt(-1));
        assertFalse(pair.leader().hasNonNull("kit"));
        assertTrue(JSON.readTree("""
                {"stages":42,"partners":[],"decisions":[]}
                """).equals(pair.leader().path("recap")));
    }

    private record KitAttempts(List<String> wrong, List<String> correct, String extra) {}

    // Translate the independent contract vectors to the actual issued cards. Never submit
    // simulated GPS, camera, microphone, motion or measured reaction-time observations.
    private static KitAttempts attempts(JsonNode v, JsonNode issued) throws InterruptedException {
        String kind = issued.path("kind").asText();
        List<String> deck = board(issued.path("cards")), reference = board(v.path("cards"));
        assertTrue(issued.path("number").isIntegralNumber(), kind);
        int n = issued.path("number").asInt();
        if (Set.of("coinFlip", "diceRoll", "random").contains(kind)) {
            assertTrue(reference.equals(deck) && n >= 0 && n < deck.size(), kind);
            return new KitAttempts(List.of(String.valueOf((n + 1) % deck.size())),
                    List.of(String.valueOf(n)), deck.get(n));
        }
        assertEquals(v.get("number").asInt(), n, kind);
        if ("dailySign".equals(kind)) {
            assertEquals(1, deck.size());
            LocalDate day = LocalDate.parse(deck.getFirst());
            return new KitAttempts(List.of("day", day.minusDays(1).toString()), List.of("day", day.toString()), "");
        }
        var wrong = board(v.path("fail"));
        var correct = board(v.path("pass"));
        if (Set.of("sort", "silentOrder", "match", "hangman").contains(kind)) {
            assertTrue(deck.size() == reference.size() && deck.containsAll(reference), kind);
            if ("match".equals(kind)) {
                int half = deck.size() / 2;
                assertTrue(reference.subList(0, half).equals(deck.subList(0, half)), kind);
            }
            if (!"hangman".equals(kind)) {
                return new KitAttempts(remap(wrong, reference, deck), remap(correct, reference, deck), "");
            }
        } else {
            assertTrue(reference.equals(deck), kind);
        }
        return switch (kind) {
            case "steps", "walk", "photoCheck", "scan", "compass" -> {
                assertEquals(2, deck.size());
                int choice = index(deck, v.get("b").asText().split("\\|", 2)[1]);
                yield new KitAttempts(List.of("archive", String.valueOf(1 - choice)),
                        List.of("archive", String.valueOf(choice)), "");
            }
            case "reaction", "countdown", "stopwatch" ->
                    new KitAttempts(List.of("accessible", "3"), List.of("accessible", "4"), "");
            case "ballShake" -> new KitAttempts(List.of("tap", String.valueOf(n - 1)), List.of("tap", String.valueOf(n)), "");
            case "quietHold", "slowTask" -> {
                String mode = "quietHold".equals(kind) ? "hold" : "seconds";
                long start = System.nanoTime();
                TimeUnit.SECONDS.sleep(n);
                long elapsed = TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - start);
                assertTrue(elapsed >= n);
                yield new KitAttempts(List.of(mode, String.valueOf(n - 1)), List.of(mode, String.valueOf(elapsed)), "");
            }
            default -> new KitAttempts(wrong, correct, v.get("extra").asText());
        };
    }

    private static List<String> remap(List<String> values, List<String> reference, List<String> deck) {
        return values.stream().map(value -> String.valueOf(index(deck, reference.get(Integer.parseInt(value))))).toList();
    }

    private int play(String fixture, byte[] document, boolean firstFork, boolean secondFork) throws IOException {
        String start = CHANNEL + "start?teamId=" + team + "&requestId=" + UUID.randomUUID();
        var opened = http.request(HttpMethod.POST, start, captain, DOCUMENT, document, 200).path("data");
        return follow(fixture, document, firstFork, secondFork, opened);
    }

    void playPublished(String fixture, byte[] document, JsonNode opened) throws IOException {
        assertNotNull(signed);
        // Cross the two forks. The directory already started this specific public room.
        assertEquals(20, follow(fixture, document, true, false, opened));
    }

    private record Itinerary(List<Integer> route, List<Integer> forks, List<Integer> partners,
                             Map<Integer, Integer> echoes) {}

    // Use only the author's rows. A common scene does not clear the selected branch.
    private static Itinerary itinerary(JsonNode scenes, boolean firstFork, boolean secondFork) {
        assertEquals(24, scenes.size());
        assertEquals("kit", scenes.at("/0/game").textValue());
        assertEquals("trueFalse", scenes.at("/0/items").textValue());
        var route = new ArrayList<Integer>();
        var forks = new ArrayList<Integer>();
        var partners = new ArrayList<Integer>();
        var priorForks = new HashMap<UUID, Integer>();
        var echoes = new HashMap<Integer, Integer>();
        String selected = null;
        for (int i = 0; i < scenes.size(); i++) {
            int number = i + 1;
            var row = scenes.get(i);
            String side = row.required("route").textValue();
            String game = row.required("game").textValue();
            if (!"both".equals(side)) {
                assertNotNull(selected);
                assertTrue("first".equals(side) || "second".equals(side));
                assertNotEquals("fork", game);
                assertFalse(row.has("echo"));
                if (!side.equals(selected)) continue;
            }
            route.add(number);
            if (row.has("echo")) {
                assertNotEquals("fork", game);
                Integer source = priorForks.get(UUID.fromString(row.get("echo").required("source").textValue()));
                assertNotNull(source, "echo must name an earlier common fork");
                echoes.put(number, source);
            }
            if ("partners".equals(game)) partners.add(number);
            if ("fork".equals(game)) {
                assertNull(priorForks.put(UUID.fromString(row.required("id").textValue()), number));
                selected = (forks.isEmpty() ? firstFork : secondFork) ? "first" : "second";
                forks.add(number);
            }
        }
        assertEquals(2, forks.size());
        assertEquals(2, partners.size());
        assertEquals(20, route.size());
        return new Itinerary(route, forks, partners, echoes);
    }

    // Retain the four fixed itinerary oracles independently of the generic reader.
    private static void checkOriginal(String fixture, Itinerary plan, boolean firstFork, boolean secondFork) {
        boolean earlyFork = "kite.json".equals(fixture);
        assertEquals(List.of(9, earlyFork ? 17 : 19), plan.forks());
        assertEquals(List.of(6, earlyFork ? 18 : 17), plan.partners());
        assertEquals(earlyFork ? Map.of(14, 9, 16, 9, 18, 9, 23, 17, 24, 17) : Map.of(), plan.echoes());
        var route = new ArrayList<>(List.of(1,2,3,4,5,6,7,8,9));
        route.addAll(firstFork ? List.of(10,11) : List.of(12,13));
        route.addAll(earlyFork ? List.of(14,15,16,17,18) : List.of(14,15,16,17,18,19));
        if (earlyFork) {
            route.addAll(secondFork ? List.of(19,20) : List.of(21,22));
            route.add(23);
        } else {
            route.addAll(secondFork ? List.of(20,21) : List.of(22,23));
        }
        route.add(24);
        assertEquals(route, plan.route(), fixture);
    }

    private int follow(String fixture, byte[] document, boolean firstFork, boolean secondFork, JsonNode opened)
            throws IOException {
        JsonNode manuscript = JSON.readTree(document);
        JsonNode story = manuscript.path("story");
        JsonNode scenes = story.path("scenes");
        var plan = itinerary(scenes, firstFork, secondFork);
        assertEquals(plan.echoes().isEmpty() ? "chein.studio/1" : "chein.studio/2", manuscript.path("format").textValue());
        if (ORIGINALS.contains(fixture)) checkOriginal(fixture, plan, firstFork, secondFork);
        var route = plan.route();
        UUID room = UUID.fromString(opened.path("roomId").asText());
        assertTrue(rooms.add(room), "server must issue a fresh room");
        var pair = readBoth(room, 0);
        assertTrue(opened.equals(pair.leader()), "captain did not resume the opened room");
        assertTrue(story.path("style").equals(opened.path("style")));
        assertEquals(1, opened.path("scene").asInt(-1));
        int visits = 0;
        String confirmed = null;
        for (int number : route) {
            JsonNode scene = scenes.get(number - 1);
            assertEquals(number, pair.leader().path("scene").asInt(-1), fixture);
            assertTrue(scene.path("game").equals(pair.leader().path("game")));
            assertTrue(scene.path("prompt").equals(pair.leader().path("prompt")));
            boolean lead = (visits % 2 == 0) == secondFork;
            boolean chooseFirst = number == plan.forks().getLast() ? secondFork : firstFork;
            String response = "";
            if (scene.has("echo")) {
                var echo = scene.get("echo");
                boolean choose = plan.echoes().get(number).equals(plan.forks().getFirst()) ? firstFork : secondFork;
                response = echo.required(choose ? "first" : "second").asText();
                assertFalse(response.isBlank());
                for (JsonNode seat : List.of(pair.leader(), pair.peer())) {
                    assertFalse(seat.has("echo"));
                    assertFalse(seat.toString().contains(echo.required("first").toString()));
                    assertFalse(seat.toString().contains(echo.required("second").toString()));
                }
            }
            assertEquals(confirmed, pair.leader().path("lastRoute").textValue());
            assertEquals(confirmed, pair.peer().path("lastRoute").textValue());
            if (number == 1) {
                var view = pair.actor(lead);
                var deck = board(view.path("kit").path("cards"));
                assertEquals(2, deck.size());
                String wrong = kit(view.path("kit"), List.of(String.valueOf(1 - index(deck, scene.path("clueB").asText()))));
                advance(pair, lead, wrong, false, 422);
            }
            String input = answer(scene, pair, chooseFirst);
            String key = scene.path("items").asText();
            if (signed == null && "field".equals(scene.path("game").asText())
                    && STRICT_FIELDS.contains(key) && receiptsRejected.add(key)) {
                advance(pair, lead, "field:" + key, false, 422);
            }
            if ("partners".equals(scene.path("game").asText())) {
                pair = advance(pair, lead, input, true, 200);
                assertEquals(number, pair.leader().path("scene").asInt(-1));
                assertTrue(pair.actor(lead).path("waiting").asBoolean());
                assertFalse(pair.actor(!lead).path("waiting").asBoolean(true));
                assertTrue(pair.actor(!lead).path("options").equals(pair.actor(lead).path("options")));
                lead = !lead;
            }
            pair = advance(pair, lead, input, "fork".equals(scene.path("game").asText()), 200);
            if ("fork".equals(scene.path("game").asText())) confirmed = chooseFirst ? "first" : "second";
            assertEquals(confirmed, pair.leader().path("lastRoute").textValue());
            assertEquals(confirmed, pair.peer().path("lastRoute").textValue());
            assertFalse(pair.leader().path("waiting").asBoolean(true));
            assertFalse(pair.peer().path("waiting").asBoolean(true));
            assertTrue(expected(scene, chooseFirst, response).equals(pair.leader().path("feedback").asText()),
                    "incorrect payoff after scene " + number);
            visits++;
            assertEquals(visits == route.size(), pair.leader().path("finished").asBoolean());
        }
        assertEquals(0, pair.leader().path("scene").asInt(-1));
        assertEquals(22, pair.leader().path("revision").asInt(-1));
        // These are author scene numbers, not turn numbers. Compare the entire object so
        // an extra field (for example an answer or an unchosen branch) also fails the probe.
        var expected = JSON.createObjectNode().put("stages", 20);
        expected.set("partners", JSON.valueToTree(plan.partners()));
        var decisions = expected.putArray("decisions");
        for (int fork : plan.forks()) {
            boolean first = fork == plan.forks().getFirst() ? firstFork : secondFork;
            var options = scenes.get(fork - 1).path("items").asText().lines().toList();
            decisions.addObject().put("scene", fork).put("route", first ? "first" : "second")
                    .put("text", options.get(first ? 0 : 1));
        }
        assertTrue(expected.equals(pair.leader().path("recap")), "incorrect captain recap");
        assertTrue(expected.equals(pair.peer().path("recap")), "incorrect partner recap");
        return visits;
    }

    private record Pair(JsonNode leader, JsonNode peer) {
        JsonNode actor(boolean lead) { return lead ? leader : peer; }
    }

    private Pair readBoth(UUID room, int revision) throws IOException {
        String path = CHANNEL + "state?teamId=" + team;
        JsonNode a = http.request(HttpMethod.GET, path, captain, null, null, 200).path("data");
        JsonNode b = http.request(HttpMethod.GET, path, partner, null, null, 200).path("data");
        assertTrue(room.toString().equals(a.path("roomId").asText()));
        assertEquals(revision, a.path("revision").asInt(-1));
        for (var view : List.of(a, b)) {
            assertEquals(view.path("finished").asBoolean(), view.hasNonNull("recap"));
            // /channel/start rehearses an unreviewed manuscript, never a signed release.
            if (signed == null) assertFalse(view.hasNonNull("stationPack"));
        }
        if (signed != null) {
            signed.verify(a, true);
            signed.verify(b, false);
        }
        for (String key : List.of("roomId", "revision", "scene", "game", "prompt", "options", "kit",
                "finished", "feedback", "field", "style", "recap", "stationPack", "releaseId", "publication")) {
            assertTrue(a.path(key).equals(b.path(key)), "different team projections: " + key);
        }
        int left = a.path("mySlot").asInt(), right = b.path("mySlot").asInt();
        assertTrue(left > 0 && right > 0 && left != right);
        assertEquals(right, a.at("/peers/0/slot").asInt());
        assertEquals(left, b.at("/peers/0/slot").asInt());
        assertEquals("A", b.at("/peers/0/role").asText());
        assertEquals("B", a.at("/peers/0/role").asText());
        return new Pair(a, b);
    }

    private Pair advance(Pair before, boolean lead, String input, boolean replay, int code) throws IOException {
        JsonNode view = before.actor(lead);
        UUID room = UUID.fromString(view.path("roomId").asText()), operation = UUID.randomUUID();
        int revision = view.path("revision").asInt(-1);
        byte[] body = JSON.writeValueAsBytes(Map.of("teamId", team, "roomId", room,
                "revision", revision, "requestId", operation, "answer", input));
        String token = lead ? captain : partner;
        var reply = submit(token, body, code);
        if (replay) assertTrue(reply.equals(submit(token, body, code)), "different idempotent response");
        Pair after = readBoth(room, code == 200 ? revision + 1 : revision);
        if (code == 422) {
            assertTrue(before.equals(after), "incorrect attempt changed a board");
        } else {
            assertTrue(reply.equals(after.actor(lead)), "response differs from fresh read");
            assertTrue(operation.toString().equals(reply.path("lastAnswerRequestId").asText()));
            assertTrue(before.actor(!lead).path("lastAnswerRequestId").equals(after.actor(!lead).path("lastAnswerRequestId")));
            assertEquals(view.path("mySlot").asInt(), reply.path("mySlot").asInt());
        }
        return after;
    }

    private JsonNode submit(String token, byte[] body, int code) throws IOException {
        return http.request(HttpMethod.POST, CHANNEL + "answer", token, MediaType.APPLICATION_JSON, body, code).path("data");
    }

    private String answer(JsonNode scene, Pair pair, boolean first) throws IOException {
        JsonNode view = pair.leader();
        String key = scene.path("items").asText();
        String a = scene.path("clueA").asText(), b = scene.path("clueB").asText();
        return switch (view.path("game").asText()) {
            case "kit" -> {
                var board = view.path("kit");
                assertTrue(challenges.add(UUID.fromString(board.path("challengeId").asText())));
                assertEquals(key, board.path("kind").asText());
                assertFalse(board.has("clueB"));
                List<String> deck = board(board.path("cards"));
                List<String> rows = a.lines().toList();
                List<String> values = switch (key) {
                    case "trueFalse", "qa" -> List.of(String.valueOf(index(deck, b)));
                    case "match" -> {
                        assertEquals(2 * rows.size(), deck.size());
                        List<String> picks = new ArrayList<>();
                        for (String row : rows) {
                            String[] pairRule = row.split("\\|", 2);
                            assertEquals(picks.size(), index(deck, pairRule[0]));
                            int pos = index(deck, pairRule[1]);
                            assertTrue(pos >= rows.size());
                            picks.add(String.valueOf(pos));
                        }
                        yield picks;
                    }
                    case "sort" -> rows.stream().map(item -> String.valueOf(index(deck, item))).toList();
                    case "classify" -> deck.stream().map(card -> {
                        if (rows.contains(card + "|甲")) return "0";
                        assertTrue(rows.contains(card + "|乙"));
                        return "1";
                    }).toList();
                    case "typeIn" -> List.of(b);
                    case "note" -> List.of("sealed");
                    case "diyName" -> List.of("named");
                    case "mixer" -> {
                        List<String> levels = List.of(b.split("\\|"));
                        yield deck.stream().map(card -> levels.get(index(rows, card))).toList();
                    }
                    case "compare" -> List.of(b.split("\\|")).stream().map(item -> index(deck, item))
                            .sorted().map(String::valueOf).toList();
                    case "estimate" -> List.of(b.split("\\|", 2)[0]);
                    case "profile", "branch" -> {
                        int choice = first ? 0 : 1;
                        assertTrue(rows.get(choice).equals(deck.get(choice)));
                        yield List.of(Integer.toString(choice));
                    }
                    default -> throw new AssertionError("unsupported fixture interaction");
                };
                yield kit(board, values);
            }
            case "partners" -> {
                assertTrue(a.equals(view.path("clue").asText()) && b.equals(pair.peer().path("clue").asText()));
                assertFalse(view.toString().contains(b) || pair.peer().toString().contains(a));
                List<String> deck = board(view.path("options"));
                yield deck.get(index(deck, key.lines().findFirst().orElseThrow()));
            }
            case "fork" -> {
                List<String> choices = board(view.path("options"));
                assertTrue(choices.equals(key.lines().toList()));
                yield choices.get(first ? 0 : 1);
            }
            case "field" -> {
                assertEquals(key, view.path("field").asText());
                yield switch (key) {
                    case "site" -> {
                        assertFalse(view.hasNonNull("visit") || pair.peer().hasNonNull("visit"));
                        assertTrue(a.startsWith("仅查档"));
                        List<String> archive = b.lines().toList();
                        // A public room must not disclose even the unverified landmark label.
                        String instructions = (signed == null ? a : "仅查档") + "\n"
                                + String.join("\n", archive.subList(0, archive.size() - 1));
                        assertTrue(instructions.equals(view.path("clue").asText()));
                        assertTrue(instructions.equals(pair.peer().path("clue").asText()));
                        yield archive.getLast().split("[:：]", 2)[1].split("[|｜]", 2)[0].strip();
                    }
                    case "director", "sound" -> "field:" + key;
                    case "filter" -> "field:filter:5000"; // Manual 20 + three ten-point steps.
                    case "dial" -> "field:dial:002";
                    case "tape", "beacon", "duet" -> {
                        byte[] digest;
                        try {
                            digest = MessageDigest.getInstance("SHA-256")
                                    .digest(scene.required("prompt").textValue().getBytes(StandardCharsets.UTF_8));
                        } catch (NoSuchAlgorithmException e) {
                            throw new AssertionError(e);
                        }
                        int seed = Byte.toUnsignedInt(digest[0]);
                        if ("duet".equals(key)) {
                            yield "field:duet:" + (30 + seed % 30) + (60 + Byte.toUnsignedInt(digest[1]) % 30);
                        }
                        yield "tape".equals(key) ? "field:tape:" + "201".charAt(seed % 3)
                                : "field:beacon:" + List.of("012", "021", "120", "102", "210", "201").get(seed % 6);
                    }
                    default -> throw new AssertionError("no permitted archive or receipt");
                };
            }
            case "scratch" -> {
                assertTrue(key.equals(view.path("clue").asText()));
                yield "reveal:scratch";
            }
            default -> throw new AssertionError("unsupported rehearsal scene");
        };
    }

    private static String expected(JsonNode scene, boolean first, String response) {
        String payoff = scene.path("payoff").asText() + (response.isEmpty() ? "" : "\n" + response);
        return switch (scene.path("items").asText()) {
            case "profile", "branch" -> payoff + "\n" + scene.path("clueB").asText().lines().toList().get(first ? 0 : 1);
            default -> payoff;
        };
    }

    private static String kit(JsonNode board, List<String> values) throws IOException {
        return "kit1:" + JSON.writeValueAsString(Map.of("challengeId", board.path("challengeId").asText(), "values", values));
    }

    private static List<String> board(JsonNode cards) {
        assertTrue(cards.isArray());
        List<String> deck = new ArrayList<>();
        for (var card : cards) {
            assertTrue(card.isTextual());
            deck.add(card.asText());
        }
        return deck;
    }

    private static int index(List<String> deck, String value) {
        int i = deck.indexOf(value);
        assertTrue(i >= 0 && i == deck.lastIndexOf(value), "required card absent or ambiguous");
        return i;
    }
}
