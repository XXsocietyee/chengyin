package com.chengyinhub.business.service.support;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;

import static com.chengyinhub.business.service.support.StudioKitRules.*;
import static org.junit.jupiter.api.Assertions.*;

class StudioKitRulesTest {
    private static final Instant NOW = Instant.parse("2026-01-01T15:59:59Z");
    private static final UUID ID = UUID.fromString("a1234567-1234-4321-8123-123456789abc");
    private static final String TWO = "东\n西";
    private static final String THREE = TWO + "\n南";
    private static final String FOUR = THREE + "\n北";
    private static final String SIX = FOUR + "\n上\n下";
    private static final String GRID = SIX + "\n左\n右\n中";
    private static final String PROMPT = "  保持原样  ";
    private final Set<String> covered = new HashSet<>();

    private static Board board(String kind, String a, String b) {
        assertNull(issue(kind, a, b), kind);
        Board board = open(kind, a, b, PROMPT, ID, NOW);
        assertEquals(kind, board.kind());
        assertEquals(PROMPT, board.prompt());
        assertEquals(ID, board.challengeId());
        assertEquals(board.cards().size(), new HashSet<>(board.cards()).size());
        return board;
    }

    private static List<String> values(String s) {
        return List.of(s.split(" ", -1));
    }

    private static boolean play(Board board, String a, String b, String reply) {
        return accepts(board, a, b, values(reply), NOW);
    }

    private void good(String k, String a, String b, String reply) {
        good(k, a, b, board -> values(reply));
    }

    private void good(String k, String a, String b, Function<Board, List<String>> answer) {
        Board board = board(k, a, b);
        List<String> v = answer.apply(board);
        assertTrue(accepts(board, a, b, v, NOW), k);
        List<String> extra = new ArrayList<>(v);
        extra.add("0");
        assertFalse(accepts(board, a, b, extra, NOW), k);
        assertTrue(covered.add(k), k);
    }

    private static void invalid(String k, String a, String b) {
        String reason = issue(k, a, b);
        assertNotNull(reason, k);
        assertFalse(reason.isBlank());
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> open(k, a, b, PROMPT, ID, NOW));
        assertEquals(reason, error.getMessage());
    }

    private static List<String> indices(Board board, List<String> original) {
        return original.stream().map(s -> Integer.toString(board.cards().indexOf(s))).toList();
    }

    @Test
    void allFortyTwoKindsAcceptValidAnswers() {
        good("qa", TWO, "西", "1");
        good("predict", THREE, "东", "0");
        good("blindTaste", SIX, "上", "4");
        good("musicCorner", THREE, "南", "2");
        good("trueFalse", TWO, "西", "1");
        good("branch", TWO, "向前\n回头", "0");
        good("profile", THREE, "春\n夏\n秋", "2");
        good("estimate", "米", "100|5", "105");
        good("typeIn", "", "城瘾", "城瘾");
        good("note", null, null, "sealed");
        good("diyName", "", "", "named");

        for (String k : List.of("sort", "silentOrder")) {
            good(k, FOUR, "", board -> {
                List<String> original = FOUR.lines().toList();
                assertNotEquals(original, board.cards());
                return indices(board, original);
            });
        }
        good("match", "东|春\n西|秋\n南|夏", "", board -> {
            assertEquals(List.of("东", "西", "南"), board.cards().subList(0, 3));
            return indices(board, List.of("春", "秋", "夏"));
        });
        good("classify", "东|甲\n西|乙\n南|甲", "", "0 1 0");
        good("compare", THREE, "南|东", "0 2");
        good("pricePair", FOUR, "西|北", "1 3");
        good("barter", FOUR, "西|南", "1 2");

        for (String k : List.of("coinFlip", "diceRoll", "random")) {
            good(k, k.equals("coinFlip") ? TWO : SIX, "", board -> {
                assertTrue(board.number() >= 0 && board.number() < board.cards().size());
                return List.of(Integer.toString(board.number()));
            });
        }
        good("reaction", "", "300", "ms 300");
        good("ballShake", "", "24", "shake 24");
        good("quietHold", "", "2", "still 3");
        good("countdown", "", "30", "ms 30000");
        good("stopwatch", "", "2", "ms 1500");

        good("imageGuess", "moon\n" + TWO, "西", "2");
        good("jigsaw", "leaf", "", "0 1 2 3 4 5 6 7 8");
        good("scratchCard", "惊喜", "", "scratch 60");
        good("hiddenObject", THREE, "南", "2");
        good("bingo", GRID, "", "2 4 6");
        good("hangman", "🌙\n东\n西\n南\n北", "🌙东🌙", "🌙东🌙");

        good("mixer", THREE, "0|3|1", "0 3 1");
        good("shout", "", "", "voice");
        good("slowTask", "", "30", "seconds 31");
        good("dailySign", "", "", "day 2026-01-01");
        good("timeWindow", "23:00\n01:00\n" + TWO, "西", "window");

        good("steps", TWO, "5|西", "steps 5");
        good("walk", TWO, "300|东", "meters 301");
        good("photoCheck", TWO, "0|西", "vision 0");
        good("scan", TWO, "CHEIN-1AB|东", "scan CHEIN-1AB");
        good("compass", TWO, "359|西", "bearing 14");

        assertEquals(42, kinds().size());
        assertEquals(kinds(), covered);
        assertThrows(UnsupportedOperationException.class, () -> kinds().remove("qa"));
    }

    @Test
    void rejectsInvalidMaterialsAndConfigurations() {
        invalid(null, TWO, "东");
        invalid("QA", TWO, "东");
        invalid("qa", "东", "东");
        invalid("qa", GRID, "东");
        invalid("qa", TWO, null);
        invalid("qa", TWO, "东\n西");
        invalid("qa", "东|西\n南", "南");
        invalid("qa", "东\n 东 ", "东");
        invalid("blindTaste", SIX + "\n中", "东");
        invalid("musicCorner", TWO, "东");
        invalid("trueFalse", THREE, "东");
        invalid("branch", TWO, "只有一个");
        invalid("profile", THREE, "一\n\n三");
        invalid("branch", TWO, "一\n" + "字".repeat(301));
        invalid("estimate", "米", "100|");
        invalid("estimate", "米", "100|1|2");
        invalid("estimate", "米", "-1|2");
        invalid("estimate", "米", "1000000|0");
        invalid("typeIn", "泄露", "答案");
        invalid("typeIn", "", "答案|另一个");
        invalid("note", "", "私密短笺");
        invalid("diyName", "名字", "");
        invalid("sort", TWO, "东");
        invalid("silentOrder", "东\n东", "");
        invalid("match", "东|春\n西|春", "");
        invalid("match", "东|春\n西|东", "");
        invalid("match", "东|春|秋\n西|冬", "");
        invalid("classify", "东|甲\n西|甲", "");
        invalid("classify", "东|甲\n西|丙", "");
        invalid("classify", "东|甲\n东|乙", "");
        invalid("compare", THREE, "东|东");
        invalid("pricePair", THREE, "东|北");
        invalid("barter", FOUR, "南|东");
        invalid("barter", FOUR, "东|西");
        invalid("barter", FOUR + "\n中", "东|北");
        invalid("coinFlip", THREE, "");
        invalid("diceRoll", FOUR, "");
        invalid("random", TWO, "1");
        invalid("reaction", "", "299");
        invalid("ballShake", "", "25");
        invalid("quietHold", "", "16");
        invalid("countdown", "", "2");
        invalid("stopwatch", "", "31");
        invalid("imageGuess", "moon\n" + TWO, "moon");
        invalid("imageGuess", "other\n" + TWO, "东");
        invalid("jigsaw", "Moon", "");
        invalid("scratchCard", TWO, "");
        invalid("hiddenObject", TWO, "东");
        invalid("bingo", SIX, "");
        invalid("hangman", SIX, "东中");
        invalid("hangman", SIX, "东");
        invalid("hangman", SIX + "\n两个", "东西");
        invalid("mixer", TWO, "1|4");
        invalid("mixer", THREE, "1|2");
        invalid("shout", "", "voice");
        invalid("slowTask", "", "02");
        invalid("dailySign", "日期", "");
        invalid("timeWindow", "9:00\n12:00\n" + TWO, "西");
        invalid("timeWindow", "24:00\n12:00\n" + TWO, "东");
        invalid("timeWindow", "12:00\n12:00\n" + TWO, "东");
        invalid("timeWindow", "10:00\n12:00\n" + TWO, "10:00");
        invalid("steps", TWO, "4|东");
        invalid("walk", TWO, "301|西");
        invalid("photoCheck", TWO, "3|西");
        invalid("scan", TWO, "CHEIN-ab1|东");
        invalid("scan", TWO, "CHEIN-" + "A".repeat(25) + "|东");
        invalid("compass", TWO, "360|西");
        invalid("compass", TWO, "0|南");
    }

    @Test
    void normalizesUnicodeAndRejectsAmbiguousFields() {
        Board q = board("qa", " \r\n e\u0301 \r\n\r\n 东 \n", " é ");
        assertEquals(List.of("é", "东"), q.cards());
        assertTrue(play(q, "é\n东", "e\u0301", " 0 ".strip()));
        assertTrue(accepts(q, "é\n东", "é", List.of(" 0 "), NOW));
        invalid("qa", "é\ne\u0301", "é");
        invalid("qa", "东\u0000\n西", "西");
        invalid("qa", "东\t西\n南", "南");
        invalid("typeIn", "", "答\u2028案");
        invalid("typeIn", "", "\uD800");
        invalid("typeIn", "", "🌙".repeat(81));
        String eighty = "🌙".repeat(80);
        assertTrue(play(board("typeIn", "", eighty), "", eighty, eighty));
        Board typed = board("typeIn", "", " é ");
        assertTrue(accepts(typed, "", "é", List.of(" e\u0301 "), NOW));
        assertFalse(accepts(typed, "", "é", List.of("é\n"), NOW));
        Board mixed = board("mixer", TWO, " 1 | 2 ");
        assertTrue(play(mixed, TWO, "1|2", "1 2"));
        assertFalse(play(mixed, TWO, "1|2", "2 1"));
    }

    @Test
    void rejectsBadSubmissionsWithoutThrowing() {
        Board q = board("qa", TWO, "东");
        assertFalse(accepts(null, TWO, "东", List.of("0"), NOW));
        assertFalse(accepts(q, TWO, "东", null, NOW));
        assertFalse(accepts(q, TWO, "东", List.of(), NOW));
        assertFalse(accepts(q, TWO, "东", Collections.singletonList(null), NOW));
        assertFalse(accepts(q, TWO, "东", Collections.nCopies(17, "0"), NOW));
        assertFalse(accepts(q, TWO, "东", List.of("0"), null));
        assertFalse(accepts(q, TWO, null, List.of("0"), NOW));
        assertFalse(accepts(q, THREE, "东", List.of("0"), NOW));
        for (String s : List.of("", "1", "2", "00", "+0", "-0", "０", "0.0",
                "1000000", "999999999999999999999", "0|1", "0\n1", "\uDFFF")) {
            assertFalse(accepts(q, TWO, "东", List.of(s), NOW), s);
        }
        assertThrows(IllegalArgumentException.class, () -> open("qa", TWO, "东", "", null, NOW));
        assertThrows(IllegalArgumentException.class, () -> open("qa", TWO, "东", "", ID, null));
        assertFalse(play(new Board("unknown", q.cards(), "", 0, ID), TWO, "东", "0"));
        assertFalse(play(new Board("qa", q.cards(), "", 1, ID), TWO, "东", "0"));
        assertFalse(play(new Board("qa", q.cards(), "", 0, null), TWO, "东", "0"));
    }

    @Test
    void keepsSecretsOutOfPublicBoardsAndFeedback() {
        String secret = "仅作者知道的答案";
        Board typed = board("typeIn", "", secret);
        assertTrue(typed.cards().isEmpty());
        assertEquals(0, typed.number());
        assertFalse(typed.toString().contains(secret));
        assertEquals("", consequence(typed, secret, List.of(secret)));
        assertFalse(issue("estimate", "米", secret).contains(secret));
        assertFalse(issue(secret, TWO, "东").contains(secret));

        for (String k : List.of("branch", "profile")) {
            String b = "第一条秘密剧情\n第二条秘密剧情";
            Board branch = board(k, TWO, b);
            assertEquals(List.of("东", "西"), branch.cards());
            assertFalse(branch.toString().contains("秘密剧情"));
            assertEquals("第一条秘密剧情", consequence(branch, b, List.of("0")));
            assertEquals("第二条秘密剧情", consequence(branch, b, List.of("1")));
            assertEquals("", consequence(branch, b, List.of("2")));
            assertEquals("", consequence(branch, b, List.of("0", "1")));
            assertFalse(play(branch, TWO, b, "2"));
        }

        Board scan = board("scan", TWO, "CHEIN-SECRET123|西");
        assertEquals(0, scan.number());
        assertFalse(scan.toString().contains("SECRET123"));
        assertEquals("", consequence(scan, "CHEIN-SECRET123|西", List.of("scan", "CHEIN-SECRET123")));
        assertEquals(List.of("东", "西"), board("classify", "东|甲\n西|乙", "").cards());
        assertEquals(0, board("estimate", "米", "555555|2").number());
        assertEquals(0, board("qa", TWO, "西").number());
        assertEquals(2, board("hiddenObject", THREE, "南").number());
        assertEquals(3, board("hangman", SIX, "东西东").number());

        List<String> mutable = new ArrayList<>(List.of("东", "西"));
        Board copy = new Board("qa", mutable, "", 0, ID);
        mutable.clear();
        assertEquals(List.of("东", "西"), copy.cards());
        assertThrows(UnsupportedOperationException.class, () -> copy.cards().add("南"));
    }

    @Test
    void locksRandomResultsAndUsesPresentedIndices() {
        for (String k : List.of("coinFlip", "diceRoll", "random")) {
            String a = k.equals("coinFlip") ? TWO : SIX;
            Board r = board(k, a, "");
            int i = r.number();
            List<String> answer = List.of(Integer.toString(i));
            assertTrue(accepts(r, a, "", answer, NOW.plusSeconds(86400)));
            assertEquals(r.cards().get(i), consequence(r, "", answer));
            assertFalse(play(r, a, "", Integer.toString((i + 1) % r.cards().size())));
        }
        Board sorted = board("sort", FOUR, "");
        assertFalse(play(sorted, FOUR, "", "0 1 2 3"));
        assertFalse(play(sorted, FOUR, "", "0 0 2 3"));
        assertFalse(play(sorted, FOUR, "", "0 1 2 4"));
        String pairs = "东|春\n西|秋";
        Board match = board("match", pairs, "");
        assertFalse(play(match, pairs, "", "0 1"));
        assertFalse(play(match, pairs, "", "2 2"));
        Board compare = board("compare", THREE, "南|东");
        assertFalse(play(compare, THREE, "南|东", "2 0"));
        assertFalse(play(compare, THREE, "南|东", "0 0"));
        Board image = board("imageGuess", "moon\n" + TWO, "东");
        assertFalse(play(image, "moon\n" + TWO, "东", "0"));
        assertTrue(play(image, "moon\n" + TWO, "东", "1"));
        assertFalse(play(board("note", "", ""), "", "", "真实短笺"));
        assertFalse(play(board("diyName", "", ""), "", "", "真实名字"));
    }

    @Test
    void checksNumericBoundariesAndAccessibleModes() {
        Board estimate = board("estimate", "米", "100|5");
        assertTrue(play(estimate, "米", "100|5", "95"));
        assertFalse(play(estimate, "米", "100|5", "94"));
        assertFalse(play(estimate, "米", "100|5", "106"));
        assertTrue(play(board("estimate", "米", "0|0"), "米", "0|0", "0"));
        for (String k : List.of("reaction", "countdown", "stopwatch")) {
            String b = k.equals("reaction") ? "500" : "3";
            Board r = board(k, "", b);
            assertEquals(Integer.parseInt(b), r.number());
            assertTrue(play(r, "", b, "accessible 4"));
            assertFalse(play(r, "", b, "accessible 04"));
            assertFalse(play(r, "", b, "accessible 5"));
            assertFalse(play(r, "", b, "ms 0"));
        }
        assertFalse(play(board("reaction", "", "300"), "", "300", "ms 301"));
        assertFalse(play(board("countdown", "", "3"), "", "3", "ms 3001"));
        Board watch = board("stopwatch", "", "3");
        assertTrue(play(watch, "", "3", "ms 3500"));
        assertFalse(play(watch, "", "3", "ms 3501"));
        assertFalse(play(watch, "", "3", "ms 2499"));
        Board shake = board("ballShake", "", "3");
        assertTrue(play(shake, "", "3", "tap 3"));
        assertFalse(play(shake, "", "3", "shake 4"));
        assertFalse(play(shake, "", "3", "accessible 4"));
        Board hold = board("quietHold", "", "15");
        assertTrue(play(hold, "", "15", "hold 999999"));
        assertFalse(play(hold, "", "15", "still 14"));
        assertFalse(play(hold, "", "15", "hold 1000000"));
        assertFalse(play(board("slowTask", "", "2"), "", "2", "seconds 1"));
        Board shout = board("shout", "", "");
        assertTrue(play(shout, "", "", "tap 4"));
        assertFalse(play(shout, "", "", "tap 3"));
        Board scratch = board("scratchCard", "卡片", "");
        assertTrue(play(scratch, "卡片", "", "scratch 100"));
        assertFalse(play(scratch, "卡片", "", "scratch 59"));
        assertFalse(play(scratch, "卡片", "", "scratch 101"));
    }

    @Test
    void verifiesBingoLinesAndPuzzleOrder() {
        Board bingo = board("bingo", GRID, "");
        for (String s : List.of("0 1 2", "3 4 5", "6 7 8", "0 3 6",
                "1 4 7", "2 5 8", "0 4 8", "2 4 6")) {
            assertTrue(play(bingo, GRID, "", s), s);
        }
        for (String s : List.of("1 2 3", "2 3 4", "0 2 4", "2 1 0", "0 0 0", "3 6 9")) {
            assertFalse(play(bingo, GRID, "", s), s);
        }
        Board puzzle = board("jigsaw", "star", "");
        assertFalse(play(puzzle, "star", "", "1 0 2 3 4 5 6 7 8"));
        assertFalse(play(puzzle, "star", "", "0 1 2 3 4 5 6 7"));
    }

    @Test
    void usesBeijingTimeAndRetainsOpeningDate() {
        Board daily = board("dailySign", "", "");
        assertEquals(List.of("2026-01-01"), daily.cards());
        Instant midnight = NOW.plusSeconds(1);
        assertTrue(accepts(daily, "", "", List.of("day", "2026-01-01"), midnight));
        assertFalse(accepts(daily, "", "", List.of("day", "2026-01-02"), midnight));
        assertEquals(List.of("2026-01-02"),
                open("dailySign", "", "", "", UUID.randomUUID(), midnight).cards());

        String overnight = "23:00\n01:00\n" + TWO;
        Board w = board("timeWindow", overnight, "西");
        List<String> window = List.of("window");
        assertFalse(accepts(w, overnight, "西", window, NOW.minusSeconds(3600)));
        assertTrue(accepts(w, overnight, "西", window, NOW.minusSeconds(3599)));
        assertTrue(accepts(w, overnight, "西", window, midnight));
        assertTrue(accepts(w, overnight, "西", window, midnight.plusSeconds(3599)));
        assertFalse(accepts(w, overnight, "西", window, midnight.plusSeconds(3600)));
        assertTrue(accepts(w, overnight, "西", List.of("archive", "3"), midnight.plusSeconds(7200)));
        assertFalse(play(w, overnight, "西", "archive 1"));
        assertFalse(play(w, overnight, "西", "archive 2"));

        String daytime = "09:00\n10:00\n" + TWO;
        Board d = board("timeWindow", daytime, "东");
        assertTrue(accepts(d, daytime, "东", window, midnight.plusSeconds(9 * 3600)));
        assertFalse(accepts(d, daytime, "东", window, midnight.plusSeconds(10 * 3600)));
    }

    @Test
    void verifiesDeviceReportsAndArchiveAlternatives() {
        Map<String, String> targets = Map.of("steps", "100", "walk", "20",
                "photoCheck", "2", "scan", "CHEIN-A12", "compass", "0");
        targets.forEach((k, target) -> {
            String b = target + "|西";
            Board r = board(k, TWO, b);
            assertEquals(k.equals("scan") ? 0 : Integer.parseInt(target), r.number());
            assertTrue(play(r, TWO, b, "archive 1"), k);
            assertFalse(play(r, TWO, b, "archive 0"), k);
            assertFalse(play(r, TWO, b, "archive 01"), k);
            assertFalse(play(r, TWO, b, "archive 1 0"), k);
        });
        assertFalse(play(board("steps", TWO, "100|西"), TWO, "100|西", "steps 99"));
        assertFalse(play(board("walk", TWO, "20|西"), TWO, "20|西", "meters 1000000"));
        assertFalse(play(board("photoCheck", TWO, "2|西"), TWO, "2|西", "vision 1"));
        assertFalse(play(board("scan", TWO, "CHEIN-A12|西"), TWO, "CHEIN-A12|西", "scan CHEIN-a12"));
        Board compass = board("compass", TWO, "0|西");
        assertTrue(play(compass, TWO, "0|西", "bearing 345"));
        assertTrue(play(compass, TWO, "0|西", "bearing 15"));
        assertFalse(play(compass, TWO, "0|西", "bearing 344"));
        assertFalse(play(compass, TWO, "0|西", "bearing 16"));
        assertFalse(play(compass, TWO, "0|西", "bearing 360"));
    }
}
