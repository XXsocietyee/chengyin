package com.chengyinhub.business.service.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** r17-L18:玩法内容发布 lint(cloud-2 P0-1/P2-2/P2-3/P2-4,G2 #9)。 */
class GameplayContentLintTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static GameplayContentLint.Station st(long id, String json) throws Exception {
        return new GameplayContentLint.Station(id, JSON.readTree(json));
    }

    private static List<String> codes(List<GameplayContentLint.Finding> findings) {
        return findings.stream().map(f -> f.code).collect(Collectors.toList());
    }

    @Test
    void failReplyAndWrongOptionFeedbackThatNameTheAnswerAreFlagged() throws Exception {
        String pick = "{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"options\":["
                + "{\"id\":\"opt_1\",\"label\":\"扎台型\",\"correct\":true},"
                + "{\"id\":\"opt_2\",\"label\":\"拆烂污\",\"fb\":\"不对哦，撑场面要说扎台型\"},"
                + "{\"id\":\"opt_3\",\"label\":\"捣糨糊\",\"fb\":\"再想想\"}]},"
                + "\"outcomeRules\":{\"fail\":{\"reply\":\"「扎台型」专门用来形容撑场面…再选一次看看\"}}}";
        List<GameplayContentLint.Finding> found = GameplayContentLint.lint(List.of(st(1, pick)));
        assertEquals(2, found.stream().filter(f -> f.code.equals(GameplayContentLint.CODE_FAIL_REPLY_LEAK)).count());
        assertTrue(found.stream().anyMatch(f -> f.field.equals("qa.options[id=opt_2].fb")));

        String nudge = pick.replace("「扎台型」专门用来形容撑场面…再选一次看看", "想想老上海人怎么说「撑场面」")
                .replace("不对哦，撑场面要说扎台型", "这个词说的是做事马虎");
        assertFalse(codes(GameplayContentLint.lint(List.of(st(1, nudge)))).contains(GameplayContentLint.CODE_FAIL_REPLY_LEAK));
    }

    @Test
    void typedFailReplyThatSpellsTheAnswerIsFlagged() throws Exception {
        String type = "{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"陆路、走陆路\"},"
                + "\"outcomeRules\":{\"fail\":{\"reply\":\"冬天只能走陆路\"}}}";
        assertTrue(codes(GameplayContentLint.lint(List.of(st(1, type)))).contains(GameplayContentLint.CODE_FAIL_REPLY_LEAK));
        String fine = type.replace("冬天只能走陆路", "那是哪一种路？两个字。");
        assertTrue(GameplayContentLint.lint(List.of(st(1, fine))).isEmpty());
    }

    @Test
    void allCorrectJudgedPickSuggestsJudgeFalse() throws Exception {
        String mood = "{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"options\":["
                + "{\"id\":\"a\",\"label\":\"热闹\",\"correct\":true},{\"id\":\"b\",\"label\":\"安静\",\"correct\":true}]}}";
        assertEquals(List.of(GameplayContentLint.CODE_ALL_OPTIONS_CORRECT), codes(GameplayContentLint.lint(List.of(st(1, mood)))));
        String unjudged = mood.replace("\"mode\":\"PICK\"", "\"mode\":\"PICK\",\"judge\":false");
        assertTrue(GameplayContentLint.lint(List.of(st(1, unjudged))).isEmpty());
    }

    @Test
    void hangmanPoolUnderTwiceTheAnswerIsFlagged() throws Exception {
        String thin = "{\"hangman\":{\"enabled\":true,\"answer\":\"平安抵沪勿念\",\"format\":[\"_\",\"_\",\"_\",\"_\",\"_\",\"_\"],"
                + "\"inputMode\":\"pool\",\"pool\":[\"需\",\"沪\",\"念\",\"挂\",\"平\",\"家\",\"达\",\"勿\",\"安\",\"抵\"]}}";
        assertEquals(List.of(GameplayContentLint.CODE_POOL_THIN), codes(GameplayContentLint.lint(List.of(st(1, thin)))));
        String wide = thin.replace("\"抵\"]", "\"抵\",\"到\",\"好\"]");
        assertTrue(GameplayContentLint.lint(List.of(st(1, wide))).isEmpty());
    }

    @Test
    void mostlyBarePhotoChecksAreFlaggedOncePerRoute() throws Exception {
        List<GameplayContentLint.Station> route = new ArrayList<>();
        route.add(st(1, "{\"photoCheck\":{\"enabled\":true}}"));
        route.add(st(2, "{\"photoCheck\":{\"enabled\":true}}"));
        route.add(st(3, "{\"photoCheck\":{\"enabled\":true,\"requirement\":\"门匾上缺的那个字\"}}"));
        List<GameplayContentLint.Finding> found = GameplayContentLint.lint(route);
        assertEquals(List.of(GameplayContentLint.CODE_PHOTO_CHECK_IN), codes(found));
        assertNull(found.get(0).nodeId);
        route.add(st(4, "{\"photoCheck\":{\"enabled\":true,\"requirement\":\"石狮的朝向\"}}"));
        assertTrue(GameplayContentLint.lint(route).isEmpty(), "一半有要求就不提示");
    }

    @Test
    void firstBigSortWithoutTeachRowIsFlaggedButLaterOnesAreNot() throws Exception {
        String big = "{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"1\"},{\"id\":\"2\"},{\"id\":\"3\"},{\"id\":\"4\"},{\"id\":\"5\"}]}}";
        String small = "{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"1\"},{\"id\":\"2\"}]}}";
        List<GameplayContentLint.Finding> found = GameplayContentLint.lint(List.of(st(1, big), st(2, big)));
        assertEquals(List.of(GameplayContentLint.CODE_TEACH_ROW), codes(found));
        assertEquals(1L, found.get(0).nodeId);
        assertTrue(GameplayContentLint.lint(List.of(st(1, small), st(2, big))).isEmpty(), "先有 2 项教学站");
    }

    @Test
    void brokenStationIsSkippedNotThrown() throws Exception {
        assertTrue(GameplayContentLint.lint(List.of(st(1, "{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"options\":7}}"),
                st(2, "[]"))).isEmpty());
        assertTrue(GameplayContentLint.lint(null).isEmpty());
    }
}
