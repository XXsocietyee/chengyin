package com.chengyinhub.business.dicerun;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.chengyinhub.business.service.support.DiceRunEngine;
import com.chengyinhub.business.service.support.DiceRunEngine.Refusal;
import com.chengyinhub.business.service.support.DiceRunEngine.Road;
import com.chengyinhub.business.service.support.DiceRunExtras;
import com.chengyinhub.business.service.support.DiceRunJudge;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 从这一局冻住的快照取答案来判:只读快照、几个答案取最近的、答案哪里都不漏。 */
class DiceRunJudgeTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String MATCH = "'match':{'enabled':true,'left':[{'id':'a','label':'伞'},{'id':'b','label':'灯'}],"
            + "'right':[{'id':'1','label':'门口'},{'id':'2','label':'窗台'}],'pairs':[['a','2'],['b','1']]}";
    private static final String SORTING = "'classify':{'enabled':true,'bins':[{'id':'z','label':'留下'},{'id':'y','label':'寄走'},{'id':'x','label':'还给人'}],"
            + "'items':[{'id':'a'},{'id':'b'},{'id':'c'}],'answer':{'a':'x','b':'y','c':'z'}}";
    private static final String ORDER = "'sort':{'enabled':true,'items':[{'id':'a'},{'id':'b'},{'id':'c'}],'answerOrder':['c','a','b']}";
    private static final String HANGMAN = "'hangman':{'enabled':true,'answer':'等她 回来','format':['等','_',' ','_','_'],'aliases':['等他归来','等·你回去']}";
    private static final String QA = "'qa':{'enabled':true,'mode':'TYPE','answerText':'听得见、还听得见','letterPool':{'enabled':true,'chars':['听','得','见','还','不','到']}}";

    private DiceRunRules rules;
    private ObjectNode run;

    @BeforeEach
    void setUp() throws Exception {
        rules = DiceRunExtrasTest.rules(JSON.readTree("{\"afterStop\":1}"));
        run = DiceRunEngine.state(null);
        DiceRunEngine.start(rules, run, "peng", () -> 14);
        DiceRunEngine.points(rules, run, 5, 8, 1);
        // 站号照作者排的站序,和站 id 的大小无关
        run.putArray("order").add(9009L).add(9001L);
    }

    @Test
    void aWrongOrderGivesAGlimpseOnlyWhenTheQuestionHasAWord() throws Exception {
        String wrong = "{'order':['a','b','c']}";
        assertFalse(check(station("9009", ORDER), 1, 0, wrong).has("peek"));
        setUp();
        String s = station("9009", ORDER.replace("'items'", "'word':'末班船','items'"));
        assertEquals(json("{'text':'末班船','at':{'a':1,'c':0}}"), check(s, 1, 0, wrong).get("peek"));
        assertFalse(check(s, 1, 1, "{'order':['c','a','b']}").has("peek"));
    }

    @Test
    void fourKindsAreJudgedFromTheFrozenSnapshot() throws Exception {
        String s = station("9009", MATCH);
        assertEquals(json("{'stop':1,'kind':'match','seq':1,'result':'wrong','bad':['a','1'],'done':{'pairs':[]}}"), check(s, 1, 0, "{'pair':['a','1']}"));
        assertEquals(json("{'stop':1,'kind':'match','seq':2,'result':'step','bad':[],'done':{'pairs':[['a','2']]}}"), check(s, 1, 1, "{'pair':['a','2']}"));
        assertEquals("solved", check(s, 1, 2, "{'pair':['b','1']}").get("result").asText());

        setUp();
        s = station("9009", SORTING);
        assertEquals("DR_BAD_REQUEST", refused(s, 1, 0, "{'cat':'x','rows':['a','b','c'],'in':['a']}"), "类的顺序就是 bins 的顺序");
        assertEquals(json("{'stop':1,'kind':'sorting','seq':1,'result':'wrong','bad':['b'],'done':{'placement':{},'rounds':0}}"), check(s, 1, 0, "{'cat':'z','rows':['a','b','c'],'in':['b']}"));
        assertEquals(json("{'stop':1,'kind':'sorting','seq':2,'result':'step','bad':[],'done':{'placement':{'c':'z'},'rounds':1}}"), check(s, 1, 1, "{'cat':'z','rows':['a','b','c'],'in':['c']}"));
        assertEquals(json("{'a':'x','b':'y','c':'z'}"), check(s, 1, 2, "{'cat':'y','rows':['a','b'],'in':['b']}").get("done").get("placement"));

        setUp();
        s = station("9009", ORDER);
        assertEquals(json("['c','b']"), check(s, 1, 0, "{'order':['a','c','b']}").get("bad"));
        assertEquals("solved", check(s, 1, 1, "{'order':['c','a','b']}").get("result").asText());
    }

    @Test
    void spellPicksTheAcceptedAnswerNearestToWhatWasWritten() throws Exception {
        String s = station("9009", HANGMAN);
        // 离「等他归来」只差最后一个字;间隔符占一格
        assertEquals(json("[4]"), check(s, 1, 0, "{'text':'等他 归去'}").get("bad"));
        // 离「等她 回来」只差第二个字
        assertEquals(json("[1]"), check(s, 1, 1, "{'text':'等谁 回来'}").get("bad"));
        assertEquals("DR_BAD_REQUEST", refused(s, 1, 2, "{'text':'等她回来'}"), "整个词,间隔符也占格");
        assertEquals("DR_BAD_REQUEST", refused(s, 1, 2, "{'text':'送她 回来'}"), "本来就写好的字不能改");
        assertEquals("等你 回去", check(s, 1, 2, "{'text':'等你 回去'}").get("done").get("text").asText());

        setUp();
        s = station("9009", QA);
        assertEquals(json("[1]"), check(s, 1, 0, "{'text':'听不见'}").get("bad"));
        assertEquals("DR_BAD_REQUEST", refused(s, 1, 1, "{'text':'听清见'}"), "没给的字不算作答");
        assertEquals("solved", check(s, 1, 1, "{'text':'还听得见'}").get("result").asText());
    }

    /** 答案只露这一眼:填了大词而且排错了才有,排对就没了;没填大词的排错几次都没有。 */
    @Test
    void orderShowsWhereThePiecesGoOnlyWithAWordAndOnlyWhenWrong() throws Exception {
        String s = station("9009", ORDER.replace("'answerOrder'", "'word':' 末班船 ','answerOrder'"));
        assertEquals(json("{'text':'末班船','at':{'a':1,'c':0}}"), check(s, 1, 0, "{'order':['a','b','c']}").get("peek"));
        assertFalse(check(s, 1, 1, "{'order':['c','a','b']}").has("peek"));

        setUp();
        s = station("9009", ORDER);
        assertFalse(check(s, 1, 0, "{'order':['a','b','c']}").has("peek"));
        assertFalse(check(s, 1, 1, "{'order':['b','a','c']}").has("peek"));
    }

    @Test
    void lookAlikeLettersAreAcceptedLikeTheExistingJudge() throws Exception {
        String s = station("9009", "'hangman':{'enabled':true,'answer':'Lost One'}");
        assertEquals(json("[7]"), check(s, 1, 0, "{'text':'lost onX'}").get("bad"));
        assertEquals("ＬOST·one", check(s, 1, 1, "{'text':'ＬOST·one'}").get("done").get("text").asText());
    }

    @Test
    void theSideQuestionComesFromTheFrozenRules() throws Exception {
        DiceRunEngine.stop(rules, run, new Road(2, 2, false), 1, "photo", false, false);
        DiceRunEngine.roll(rules, run, new Road(2, 2, false), "mid", () -> 20);
        String rulesJson = "{'diceRun':{'enabled':true,'side':{'question':{'kind':'match','kit':'match','config':{'pairs':[['a','2'],['b','1']]}}}}}";
        for (String snapshot : new String[]{"{'journeyRules':" + rulesJson + "}", "{'journeyRules':" + JSON.writeValueAsString(rulesJson.replace('\'', '"')) + "}"}) {
            ObjectNode saved = run.deepCopy();
            assertEquals(json("['a','1']"), check(snapshot, 0, 0, "{'pair':['a','1']}").get("bad"));
            assertEquals("DR_BAD_REQUEST", refused(snapshot, 0, 1, "{'order':['a','b']}"));
            assertEquals(json("[0]"), run.get("missed"));
            run = saved;
        }
    }

    @Test
    void sharedSourceNodesReadTheirOwnFrozenContent() throws Exception {
        String s = "{'nodeConfigs':{'9009':{" + ORDER + "}},'originalNodeGames':{'9009':{'nodeConfigs':{'9009':{" + MATCH + "}}}}}";
        assertEquals("step", check(s, 1, 0, "{'pair':['a','2']}").get("result").asText());
    }

    @Test
    void whatTheSnapshotDoesNotHoldIsRefusedWithoutTouchingTheRun() throws Exception {
        String pair = "{'pair':['a','2']}";
        for (String snapshot : new String[]{"{}", "null", "不是 JSON", "", "{'nodeConfigs':{'9009':{}}}", station("9001", MATCH), station("9009", ORDER),
                station("9009", MATCH.replace("'enabled':true", "'enabled':false")), station("9009", "'match':{'enabled':true}")}) {
            assertEquals("DR_BAD_REQUEST", refused(snapshot, 1, 0, pair), snapshot);
        }
        assertEquals("DR_BAD_REQUEST", refused(null, 1, 0, pair));
        assertEquals("DR_BAD_REQUEST", refused(station("9009", QA.replace("'enabled':true,'chars'", "'enabled':false,'chars'")), 1, 0, "{'text':'听不见'}"));
        run.remove("order");
        assertEquals("DR_BAD_REQUEST", refused(station("9009", MATCH), 1, 0, pair), "没存站序就不猜是哪一站");
    }

    @Test
    void answersNeverShowUpInRepliesStateErrorsOrLogs() throws Exception {
        Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        Level level = root.getLevel();
        ListAppender<ILoggingEvent> logs = new ListAppender<>();
        logs.start();
        root.addAppender(logs);
        root.setLevel(Level.ALL);
        StringBuilder seen = new StringBuilder();
        try {
            // 每一种都先错、再交一份不能交的。没做对以前,正确的那份一个字都不能出现
            String[][] games = {
                    {MATCH.replace("'a'", "'左一'").replace("'2'", "'右二'"), "{'pair':['b','右二']}", "{'pair':['b','没有']}", "左一"},
                    {SORTING.replace("'c'", "'第三条'").replace("'z'", "'第一类'").replace("'y'", "'第二类'"),
                            "{'cat':'第一类','rows':['a','第三条','b'],'in':['a']}", "{'cat':'第一类','rows':['a'],'in':[]}", "第三条|第一类|第二类"},
                    {ORDER.replace("'c'", "'第一条'"), "{'order':['第一条','b','a']}", "{'order':['a']}", "第一条|answerOrder"},
                    {HANGMAN, "{'text':'等谁 忘了'}", "{'text':'等'}", "等她|回来|归来|等你|回去"},
                    {HANGMAN.replace("'format':['等'", "'format':['坏'"), null, "{'text':'等谁 忘了'}", "等她|回来|归来|等你|回去"},
                    {QA, "{'text':'听不到'}", "{'text':'听清楚'}", "听得见"},
            };
            for (String[] game : games) {
                setUp();
                String snapshot = station("9009", game[0]);
                StringBuilder said = new StringBuilder();
                if (game[1] != null) assertEquals("wrong", check(snapshot, 1, 0, game[1]).get("result").asText());
                said.append(DiceRunExtras.view(run, "阿蓬", stop -> "旧书店")).append(run);
                Refusal e = assertThrows(Refusal.class, () -> apply(snapshot, 1, run.path("judges").path("1").path("seq").asInt(), game[2]));
                assertEquals("DR_BAD_REQUEST", e.getErrorCode());
                assertNull(e.getCause());
                said.append(e);
                for (Throwable hidden : e.getSuppressed()) said.append(hidden);
                for (String secret : game[3].split("\\|")) assertFalse(said.toString().contains(secret), secret + " 漏了:" + said);
                seen.append(game[3]).append('|');
            }
            // 分类做到一半:只有判对的那一类,剩下的归哪类不说
            setUp();
            JsonNode half = check(station("9009", SORTING), 1, 0, "{'cat':'z','rows':['a','b','c'],'in':['c']}");
            assertEquals(json("{'placement':{'c':'z'},'rounds':1}"), half.get("done"));
            assertFalse(run.toString().contains("\"x\""));
            assertFalse(run.toString().contains("\"y\""));
        } finally {
            root.detachAppender(logs);
            root.setLevel(level);
        }
        for (ILoggingEvent one : logs.list) {
            for (String secret : seen.toString().split("\\|")) assertFalse(one.getFormattedMessage().contains(secret), one.getLoggerName());
        }
    }

    @Test
    void repeatedChecksDoNotAskForTheAnswerAgain() throws Exception {
        String s = station("9009", MATCH);
        check(s, 1, 0, "{'pair':['a','1']}");
        String before = run.toString();
        // 快照换成空的也照样认得出是重发
        assertFalse(apply("{}", 1, 0, "{'pair':['a','1']}"));
        assertEquals(before, run.toString());
        assertEquals(4, run.get("stat").get("hp").intValue());
    }

    /** 第一类是空的:一条不划就过了这一类,手机靠 rounds 知道接着做第二类。 */
    @Test
    void anEmptyFirstCategoryCanBeFinishedAfterComingBack() throws Exception {
        String s = station("9009", SORTING.replace("'c':'z'", "'c':'y'"));
        assertEquals(json("{'placement':{},'rounds':1}"), check(s, 1, 0, "{'cat':'z','rows':['a','b','c'],'in':[]}").get("done"));
        run = (ObjectNode) JSON.readTree(run.toString());
        JsonNode again = DiceRunExtras.view(run, "阿蓬", n -> "旧书店").get("judges").get("1");
        assertEquals(json("{'placement':{},'rounds':1}"), again.get("done"));
        assertEquals("DR_BAD_REQUEST", refused(s, 1, 1, "{'cat':'z','rows':['a','b','c'],'in':[]}"));
        JsonNode last = check(s, 1, 1, "{'cat':'y','rows':['a','b','c'],'in':['b','c']}");
        assertEquals("solved", last.get("result").asText());
        assertEquals(json("{'placement':{'a':'x','b':'y','c':'y'},'rounds':3}"), last.get("done"));
    }

    @Test
    void aWrongStepBringsTheAuthorsWords() throws Exception {
        String s = station("9009", MATCH + ",'outcomeRules':{'fail':{'reply':' {pet}摇摇头。 '}}");
        assertEquals("阿蓬摇摇头。", check(s, 1, 0, "{'pair':['a','1']}").get("text").asText());
        assertFalse(check(s, 1, 1, "{'pair':['a','2']}").has("text"), "判对就收掉");
        setUp();
        assertFalse(check(station("9009", MATCH), 1, 0, "{'pair':['a','1']}").has("text"), "作者没写");
        setUp();
        assertEquals("听不见？再听听。", check(station("9009", QA + ",'outcomeRules':{'fail':{'reply':'{字}？再听听。'}}"), 1, 0, "{'text':'听不见'}").get("text").asText(),
                "玩家写的字交给答题那边挑回话");
    }

    // ---- 工具 ----

    private JsonNode check(String snapshot, int stop, int seq, String payload) throws Exception {
        assertTrue(apply(snapshot, stop, seq, payload));
        return DiceRunExtras.view(run, "阿蓬", n -> "旧书店").get("judge");
    }

    private String refused(String snapshot, int stop, int seq, String payload) {
        String before = run.toString();
        String code = assertThrows(Refusal.class, () -> apply(snapshot, stop, seq, payload)).getErrorCode();
        assertEquals(before, run.toString(), "出错时不该改变任何东西");
        return code;
    }

    private boolean apply(String snapshot, int stop, int seq, String payload) throws Exception {
        ObjectNode args = JSON.createObjectNode().put("stop", stop).put("seq", seq);
        args.set("payload", json(payload));
        String frozen = snapshot == null ? null : snapshot.replace('\'', '"');
        int now = run.path("done").isEmpty() ? 1 : 2;
        JsonNode shared = JSON.readTree(frozen);
        try {
            return DiceRunExtras.apply(rules, run, "check", args, DiceRunJudge.frozen(shared, new Road(2, now, false), false,
                (block, kit, text) -> block.path("outcomeRules").path("fail").path("reply").asText("").replace("{字}", text)));
        } finally {
            assertEquals(JSON.readTree(frozen), shared, "快照整局共用一份,判题不能改它");
        }
    }

    private static String station(String nodeId, String kits) { return "{'nodeConfigs':{'" + nodeId + "':{" + kits + "}}}"; }

    private static JsonNode json(String text) throws Exception { return JSON.readTree(text.replace('\'', '"')); }
}
