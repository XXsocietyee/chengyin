package com.chengyinhub.business.it;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Normal HTTP rehearsal with the two existing SMS sessions and the public author's answer key.
 * The server creates and owns every board, room, revision and seat. No direct service calls.
 * Site puzzles use only the supplied archive. Director, tape, beacon, dial, scratch, note and
 * naming exercise their receipt protocols only. This does not verify device interaction,
 * on-device AI, sensor data, physical presence, human comprehension or a quality score.
 */
final class StudioStoryPlayProbe {
    @FunctionalInterface
    interface Http {
        JsonNode request(HttpMethod method, String path, String token, MediaType type,
                         byte[] body, int expectedCode) throws IOException;
    }

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CHANNEL = "/api/studio/channel/";
    private static final MediaType DOCUMENT = MediaType.parseMediaType("application/vnd.chein.studio+json");
    private final Http http;
    private final long team;
    private final String captain;
    private final String partner;
    private final Set<UUID> rooms = new HashSet<>();
    private final Set<UUID> challenges = new HashSet<>();

    StudioStoryPlayProbe(Http http, long team, String captain, String partner) {
        this.http = http;
        this.team = team;
        this.captain = captain;
        this.partner = partner;
    }

    void exercise(UUID priorRoom) throws IOException, InterruptedException {
        rooms.add(priorRoom);
        int completed = play("lowtide", true) + play("lowtide", false);
        // Per member and per method: two routes use 48/60 GETs, plus the short rehearsal.
        // Respect the normal window, including both independent reads after each half-turn.
        TimeUnit.SECONDS.sleep(61);
        completed += play("wintergarden", true) + play("wintergarden", false);
        assertEquals(80, completed);
        assertEquals(5, rooms.size());
    }

    private int play(String fixture, boolean firstThenSecond) throws IOException {
        byte[] document;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-" + fixture + ".json")) {
            assertNotNull(stream);
            document = stream.readAllBytes();
        }
        JsonNode story = JSON.readTree(document).path("story");
        JsonNode scenes = story.path("scenes");
        assertEquals(24, scenes.size());
        // Independent authored itineraries: do not infer which scenes ought to be visited
        // from the server's next scene or its graph implementation.
        List<Integer> route = firstThenSecond
                ? List.of(1,2,3,4,5,6,7,8,9,10,11,14,15,16,17,18,19,22,23,24)
                : List.of(1,2,3,4,5,6,7,8,9,12,13,14,15,16,17,18,19,20,21,24);
        String start = CHANNEL + "start?teamId=" + team + "&requestId=" + UUID.randomUUID();
        var opened = http.request(HttpMethod.POST, start, captain, DOCUMENT, document, 200).path("data");
        UUID room = UUID.fromString(opened.path("roomId").asText());
        assertTrue(rooms.add(room), "server must issue a fresh room");
        var pair = readBoth(room, 0);
        assertTrue(opened.equals(pair.leader()), "captain did not resume the opened room");
        assertTrue(story.path("style").equals(opened.path("style")));
        assertEquals(1, opened.path("scene").asInt(-1));
        int visits = 0;
        for (int number : route) {
            JsonNode scene = scenes.get(number - 1);
            assertEquals(number, pair.leader().path("scene").asInt(-1), fixture);
            assertTrue(scene.path("game").equals(pair.leader().path("game")));
            assertTrue(scene.path("prompt").equals(pair.leader().path("prompt")));
            boolean lead = (visits % 2 == 0) == firstThenSecond;
            boolean chooseFirst = number == 9 ? firstThenSecond : !firstThenSecond;
            if (number == 1) {
                var view = pair.actor(lead);
                var deck = board(view.path("kit").path("cards"));
                String wrong = kit(view.path("kit"), List.of(String.valueOf(1 - index(deck, scene.path("clueB").asText()))));
                advance(pair, lead, wrong, false, 422);
            }
            String input = answer(scene, pair, chooseFirst);
            if ("partners".equals(scene.path("game").asText())) {
                pair = advance(pair, lead, input, true, 200);
                assertEquals(number, pair.leader().path("scene").asInt(-1));
                assertTrue(pair.actor(lead).path("waiting").asBoolean());
                assertFalse(pair.actor(!lead).path("waiting").asBoolean(true));
                assertTrue(pair.actor(!lead).path("options").equals(pair.actor(lead).path("options")));
                lead = !lead;
            }
            pair = advance(pair, lead, input, "fork".equals(scene.path("game").asText()), 200);
            assertFalse(pair.leader().path("waiting").asBoolean(true));
            assertFalse(pair.peer().path("waiting").asBoolean(true));
            assertTrue(expected(scene, chooseFirst).equals(pair.leader().path("feedback").asText()),
                    "incorrect payoff after scene " + number);
            visits++;
            assertEquals(visits == route.size(), pair.leader().path("finished").asBoolean());
        }
        assertEquals(0, pair.leader().path("scene").asInt(-1));
        assertEquals(22, pair.leader().path("revision").asInt(-1));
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
        for (String key : List.of("roomId", "revision", "scene", "game", "prompt", "options", "kit",
                "finished", "feedback", "field", "style")) {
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
                        assertFalse(view.hasNonNull("visit"));
                        assertTrue(a.startsWith("仅查档"));
                        List<String> archive = b.lines().toList();
                        String instructions = a + "\n" + String.join("\n", archive.subList(0, archive.size() - 1));
                        assertTrue(instructions.equals(view.path("clue").asText()));
                        yield archive.getLast().split("[:：]", 2)[1].split("[|｜]", 2)[0].strip();
                    }
                    case "director", "tape", "beacon", "dial" -> "field:" + key;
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

    private static String expected(JsonNode scene, boolean first) {
        String payoff = scene.path("payoff").asText();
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
