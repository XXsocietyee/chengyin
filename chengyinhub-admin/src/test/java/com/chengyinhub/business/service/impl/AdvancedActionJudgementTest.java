package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.service.impl.AdvancedActionJudgement.*;
import com.chengyinhub.business.service.support.AdvancedGameClock;
import com.chengyinhub.business.service.support.AdvancedGameRandom;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import static org.junit.jupiter.api.Assertions.*;

/** Boundary checks only; original runtime/SQL acceptance remains with root's unified regression. */
class AdvancedActionJudgementTest {
    private final ObjectMapper json=new ObjectMapper();

    @Test void qaProposesOnlyLocalScoreStateAndOrderedChoices() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"xp\":10,\"options\":[{\"id\":\"a\",\"correct\":true,\"fb\":\"ok\"}]}}");
        ObjectNode original=json.createObjectNode();
        Plan plan=judge().evaluate(Action.SUBMIT_QA,new Input(config,original,Map.of("optionId","a"),3,7L));
        assertTrue(original.isEmpty());assertEquals(13,plan.score());assertTrue(plan.scoreAssigned());
        assertTrue(plan.state().path("qa").path("passed").asBoolean());
        assertEquals(List.of(new ChoiceRef("qa","a")),plan.choices());assertNull(plan.photoEvidence());
    }

    @Test void rejectedSortDoesNotPublishAnAttemptOrMutateTheInputState() throws Exception {
        JsonNode config=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"]}}");
        ObjectNode original=json.createObjectNode();original.putObject("sort").put("attempts",2);
        ObjectNode before=original.deepCopy();
        assertThrows(IllegalArgumentException.class,()->judge().evaluate(Action.SUBMIT_SORT,
                new Input(config,original,Map.of("order",List.of("a","a")),5,7L)));
        assertEquals(before,original);
    }

    @Test void photoQaReturnsAnExplicitUploadReferenceRequirementWithoutInvokingAnExternalGuard() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"SHOT\",\"xp\":2}}");
        ObjectNode original=json.createObjectNode();
        Plan plan=judge().evaluate(Action.SUBMIT_QA,new Input(config,original,Map.of("imageUrl","owned-reference"),5,7L));
        assertEquals(new PhotoEvidence("owned-reference",7L),plan.photoEvidence());
        assertEquals(7,plan.score());assertTrue(plan.state().path("qa").path("finished").asBoolean());
        assertTrue(original.isEmpty(),"only the parent may apply a proposal after checking the original upload reference");
    }

    @Test void challengeUsesTheOriginalClockAndIdentitySourcesAndKeepsMemberAttemptRules() throws Exception {
        AtomicLong now=new AtomicLong(100_000);AtomicInteger clockCalls=new AtomicInteger(),ids=new AtomicInteger();
        AdvancedGameClock clock=()->{clockCalls.incrementAndGet();return new Date(now.get());};
        AdvancedActionJudgement judge=new AdvancedActionJudgement(json,clock,bound->0,()->{ids.incrementAndGet();return 42L;});
        JsonNode config=json.readTree("{\"reaction\":{\"enabled\":true,\"rounds\":1,\"goalMs\":200}}");
        Plan start=judge.evaluate(Action.START_CHALLENGE,new Input(config,json.createObjectNode(),Map.of("game","reaction"),5,7L));
        assertEquals(2,clockCalls.get());assertEquals(1,ids.get());assertFalse(start.scoreAssigned());
        assertEquals(42,start.state().path("reaction").path("attempt").path("id").asLong());
        judge.requireCurrentAttempt(start.state().path("reaction"),Map.of("attemptId",42),7L);
        assertThrows(IllegalStateException.class,()->judge.requireCurrentAttempt(start.state().path("reaction"),Map.of("attemptId",42),8L));
        AdvancedActionJudgement.saveTeamMemberChallenge(start.state(),"reaction",7L);
        assertEquals(42,start.state().path("teamMemberChallenges").path("7").path("reaction").path("attempt").path("id").asLong());
        now.set(start.state().path("reaction").path("attempt").path("expiresAtMs").asLong()+1);
        assertThrows(IllegalStateException.class,()->judge.requireCurrentAttempt(start.state().path("reaction"),Map.of("attemptId",42),7L));
    }

    @Test void repeatedCoinRetainsTheFirstServerDrawWithoutSamplingAgain() throws Exception {
        AtomicInteger draws=new AtomicInteger();AdvancedGameRandom random=bound->{draws.incrementAndGet();return 0;};
        AdvancedActionJudgement judge=new AdvancedActionJudgement(json,()->new Date(100_000),random,()->42);
        JsonNode config=json.readTree("{\"coinFlip\":{\"enabled\":true,\"heads\":{\"action\":\"heads\"},\"tails\":{\"action\":\"tails\"}}}");
        Plan first=judge.evaluate(Action.FLIP_COIN,new Input(config,json.createObjectNode(),Map.of(),null,7L));
        Plan again=judge.evaluate(Action.FLIP_COIN,new Input(config,first.state(),Map.of(),null,7L));
        assertEquals(1,draws.get());assertEquals(first.state(),again.state());
        assertFalse(first.scoreAssigned());assertNull(first.score());assertNull(again.score());
    }

    @Test void publishedStaticObjectiveEntrypointsRetainAnswerAndChoiceContracts() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"A、B\"},\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"b\",\"a\"]}}");
        JsonNode answers=json.readTree("{\"qa\":{\"input\":\" A \"},\"sort\":{\"order\":[\"b\",\"a\"]}}");
        assertTrue(AdvancedGameRuntimeServiceImpl.verifyObjectiveAnswers(config,answers));
        List<String[]> choices=AdvancedGameRuntimeServiceImpl.verifiedObjectiveChoices(config,answers);
        assertEquals(1,choices.size());assertArrayEquals(new String[]{"sort",null},choices.get(0));
        ((ObjectNode)answers).put("passed",true);
        assertThrows(IllegalArgumentException.class,()->AdvancedGameRuntimeServiceImpl.verifyObjectiveAnswers(config,answers));
    }

    /**
     * BE-08:高级 {@code qa.TYPE} 的别名只来自模板 {@code advancedConfigJson} 根层政策。
     * 没配政策时逐字保留原比较器(trim + 大小写,不折全角、不删中间空白)。
     */
    @Test void typeQaUsesTheRootAliasPolicyOnlyWhenOneIsConfigured() throws Exception {
        JsonNode withPolicy=json.readTree("{\"schemaVersion\":1,\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"A、B\"},"
                +"\"answerPolicy\":{\"version\":1,\"normalizationPolicy\":\"LEGACY_V1\",\"acceptedAliases\":[\"甲\"]}}");
        assertTrue(judge().evaluate(Action.SUBMIT_QA,new Input(withPolicy,json.createObjectNode(),
                Map.of("input","甲"),null,7L)).state().path("qa").path("passed").asBoolean());
        assertTrue(judge().evaluate(Action.SUBMIT_QA,new Input(withPolicy,json.createObjectNode(),
                Map.of("input"," a "),null,7L)).state().path("qa").path("passed").asBoolean(),"canonical 保留");
        assertFalse(judge().evaluate(Action.SUBMIT_QA,new Input(withPolicy,json.createObjectNode(),
                Map.of("input","甲吧"),null,7L)).state().path("qa").path("passed").asBoolean(),"近似错字不通过");

        JsonNode withoutPolicy=json.readTree("{\"schemaVersion\":1,\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"Ａ\"}}");
        assertTrue(judge().evaluate(Action.SUBMIT_QA,new Input(withoutPolicy,json.createObjectNode(),
                Map.of("input","ａ"),null,7L)).state().path("qa").path("passed").asBoolean(),"仍忽略大小写");
        assertTrue(judge().evaluate(Action.SUBMIT_QA,new Input(withoutPolicy,json.createObjectNode(),
                Map.of("input","A"),null,7L)).state().path("qa").path("passed").asBoolean(),
                "2026-11-14 起没配政策也走共享归一器(NFKC):全角「Ａ」与「A」等价,旧写法「ａ」仍然通过");
        assertFalse(judge().evaluate(Action.SUBMIT_QA,new Input(withoutPolicy,json.createObjectNode(),
                Map.of("input","B"),null,7L)).state().path("qa").path("passed").asBoolean(),"不同答案仍然判错");
    }

    @Test void combinedAlbumMustBeAcknowledgedBeforeDrawingAndBeforeCompletion() throws Exception {
        JsonNode config=json.readTree("{\"album\":{\"enabled\":true},\"random\":{\"enabled\":true,\"drawCount\":1,\"items\":[{\"id\":\"a\",\"weight\":1,\"label\":\"label\",\"content\":\"body\"}]}}");
        ObjectNode state=json.createObjectNode();
        assertFalse(AdvancedActionJudgement.mechanicsReady(config,state));
        assertThrows(IllegalStateException.class,()->judge().evaluate(Action.DRAW,new Input(config,state,Map.of(),0,7L)));
        state.putObject("album").put("done",true);
        assertFalse(AdvancedActionJudgement.mechanicsReady(config,state));
        Plan draw=judge().evaluate(Action.DRAW,new Input(config,state,Map.of(),0,7L));
        assertTrue(AdvancedActionJudgement.mechanicsReady(config,draw.state()));
        assertEquals("body",draw.state().path("draws").path(0).path("content").asText());
    }

    // ==================== F02 按错答回复 ====================

    private static final String WRONG = ",\"wrongReplies\":[{\"match\":[\"ABD\",\"abx\"],\"reply\":\"前两个字母对了\"}]";

    @Test void qaTypeNearMissReturnsItsOwnReplyAndStillCountsTheAttempt() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"ABC\",\"maxTries\":3"+WRONG+"},"
                +"\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"还差一点\"}}}");
        Plan miss=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","abd"),0,7L));
        JsonNode qa=miss.state().path("qa");
        assertEquals("前两个字母对了",qa.path("lastFeedback").asText());
        assertTrue(qa.path("lastNearMiss").asBoolean());
        assertEquals(1,qa.path("attempts").asInt());
        assertFalse(qa.path("finished").asBoolean());
        assertEquals(0,miss.score(),"错答回复不给奖励也不扣分");

        Plan generic=judge().evaluate(Action.SUBMIT_QA,new Input(config,miss.state(),Map.of("input","XYZ"),0,7L));
        assertEquals("还差一点",generic.state().path("qa").path("lastFeedback").asText(),"没命中回退到 fail.reply");
        assertFalse(generic.state().path("qa").path("lastNearMiss").asBoolean());
        assertEquals(2,generic.state().path("qa").path("attempts").asInt());
    }

    @Test void qaTypeNearMissIgnoresCaseAndFullWidth() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"ABC\""+WRONG+"}}");
        Plan miss=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","ＡＢＸ"),0,7L));
        assertEquals("前两个字母对了",miss.state().path("qa").path("lastFeedback").asText());
        Plan pass=judge().evaluate(Action.SUBMIT_QA,new Input(config,miss.state(),Map.of("input","abc"),0,7L));
        assertTrue(pass.state().path("qa").path("passed").asBoolean());
        assertFalse(pass.state().path("qa").has("lastNearMiss"),"答对后清掉上一次的错答痕迹");
    }

    // ==================== r17-L18 G2 #8 中间答案「接着走」 ====================

    @Test void keepGoingRowDoesNotCountTheAttemptOrSpendMaxTries() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"愚园路\",\"maxTries\":1,"
                +"\"wrongReplies\":[{\"match\":[\"1923\"],\"reply\":\"门牌上的年份对了，再想它对应哪条路\",\"keepGoing\":true},"
                +"{\"match\":[\"南京路\"],\"reply\":\"不是这条\"}]},"
                +"\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"还差一点\"}}}");
        Plan step=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","1923"),0,7L));
        JsonNode qa=step.state().path("qa");
        assertEquals("门牌上的年份对了，再想它对应哪条路",qa.path("lastFeedback").asText());
        assertEquals(0,qa.path("attempts").asInt(),"中间答案不算一次作答");
        assertTrue(qa.path("lastKeepGoing").asBoolean());
        assertEquals(1,qa.path("keepGoingSeq").asInt());
        assertFalse(qa.path("finished").asBoolean(),"maxTries:1 也没被用掉");
        assertNull(judge().serverGameplayDecision("SUBMIT_QA",config,step.state()),"不结算");

        Plan again=judge().evaluate(Action.SUBMIT_QA,new Input(config,step.state(),Map.of("input","1923"),0,7L));
        assertEquals(2,again.state().path("qa").path("keepGoingSeq").asInt(),"再命中一次序号涨,客户端据此重放 ◐");

        Plan wrong=judge().evaluate(Action.SUBMIT_QA,new Input(config,again.state(),Map.of("input","南京路"),0,7L));
        assertFalse(wrong.state().path("qa").has("lastKeepGoing"),"普通错答摘掉中间答案标记");
        assertEquals(1,wrong.state().path("qa").path("attempts").asInt());
        assertTrue(wrong.state().path("qa").path("finished").asBoolean(),"普通错答照常计次");
    }

    // r17-L18 round-2:keepGoing 命中不是判错 —— judgedOutcome 给 null,act() 不 recordMistake、不写 sys.passed=0、
    // 零提示挑战也不判 retry;普通错答仍是 FALSE(照旧扣血)。
    @Test void keepGoingHitIsNotJudgedAsAMistake() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"愚园路\","
                +"\"wrongReplies\":[{\"match\":[\"1923\"],\"reply\":\"接着想\",\"keepGoing\":true}]}}");
        Plan step=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","1923"),0,7L));
        assertTrue(step.state().path("qa").path("lastKeepGoing").asBoolean());
        assertNull(AdvancedActionJudgement.judgedOutcome("SUBMIT_QA",step.state()),"中间答案不产生成败,不扣血");
        assertNull(AdvancedActionJudgement.passedFact("SUBMIT_QA",step.state()));
        assertNull(judge().serverGameplayDecision("SUBMIT_QA",config,step.state()));

        Plan wrong=judge().evaluate(Action.SUBMIT_QA,new Input(config,step.state(),Map.of("input","南京路"),0,7L));
        assertEquals(Boolean.FALSE,AdvancedActionJudgement.judgedOutcome("SUBMIT_QA",wrong.state()),"普通错答仍判错");
        Plan pass=judge().evaluate(Action.SUBMIT_QA,new Input(config,wrong.state(),Map.of("input","愚园路"),0,7L));
        assertEquals(Boolean.TRUE,AdvancedActionJudgement.judgedOutcome("SUBMIT_QA",pass.state()));
    }

    @Test void keepGoingIsClearedOnPass() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"愚园路\","
                +"\"wrongReplies\":[{\"match\":[\"1923\"],\"reply\":\"接着想\",\"keepGoing\":true}]}}");
        Plan step=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","1923"),0,7L));
        Plan pass=judge().evaluate(Action.SUBMIT_QA,new Input(config,step.state(),Map.of("input","愚园路"),0,7L));
        assertTrue(pass.state().path("qa").path("passed").asBoolean());
        assertFalse(pass.state().path("qa").has("lastKeepGoing"));
        assertEquals(1,pass.state().path("qa").path("attempts").asInt(),"只有答对这一次计入");
    }

    @Test void finalNearMissCarriesItsReplyIntoTheFailOutcome() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"ABC\",\"maxTries\":1"+WRONG+"},"
                +"\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"还差一点\"}}}");
        Plan miss=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("input","ABD"),0,7L));
        ObjectNode decision=judge().serverGameplayDecision("SUBMIT_QA",config,miss.state());
        assertEquals("FAIL",decision.path("outcome").asText());
        assertEquals(0,decision.path("selection").path("wrongReplyIndex").asInt());
        JsonNode after=com.chengyinhub.business.service.support.GameplayOutcomeRules.select(config,decision);
        assertEquals("前两个字母对了",after.path("reply").asText());
    }

    @Test void wrongSortMatchClassifyWithTriesLeftDoNotSettleTheStation() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}";
        JsonNode sort=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"],\"maxAttempts\":0}"+rules);
        Plan wrong=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,json.createObjectNode(),Map.of("order",List.of("b","a")),0,7L));
        assertNull(judge().serverGameplayDecision("SUBMIT_SORT",sort,wrong.state()),"不限次排错不结算 FAIL");
        Plan right=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,wrong.state(),Map.of("order",List.of("a","b")),0,7L));
        assertEquals("PASS",judge().serverGameplayDecision("SUBMIT_SORT",sort,right.state()).path("outcome").asText());

        JsonNode once=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"],\"maxAttempts\":1}"+rules);
        Plan spent=judge().evaluate(Action.SUBMIT_SORT,new Input(once,json.createObjectNode(),Map.of("order",List.of("b","a")),0,7L));
        assertEquals("FAIL",judge().serverGameplayDecision("SUBMIT_SORT",once,spent.state()).path("outcome").asText(),"次数用完才结算 FAIL");

        JsonNode match=json.readTree("{\"match\":{\"enabled\":true,\"left\":[{\"id\":\"l1\"},{\"id\":\"l2\"}],\"right\":[{\"id\":\"r1\"},{\"id\":\"r2\"}],"
                +"\"pairs\":[[\"l1\",\"r1\"],[\"l2\",\"r2\"]]}"+rules);
        Plan badPairs=judge().evaluate(Action.SUBMIT_MATCH,new Input(match,json.createObjectNode(),
                Map.of("pairs",List.of(List.of("l1","r2"),List.of("l2","r1"))),0,7L));
        assertNull(judge().serverGameplayDecision("SUBMIT_MATCH",match,badPairs.state()),"连错不结算 FAIL");

        JsonNode classify=json.readTree("{\"classify\":{\"enabled\":true,\"bins\":[{\"id\":\"x\"},{\"id\":\"y\"}],\"items\":[{\"id\":\"i1\"},{\"id\":\"i2\"}],"
                +"\"answer\":{\"i1\":\"x\",\"i2\":\"y\"}}"+rules);
        Plan badBins=judge().evaluate(Action.SUBMIT_CLASSIFY,new Input(classify,json.createObjectNode(),
                Map.of("placement",Map.of("i1","y","i2","x")),0,7L));
        assertNull(judge().serverGameplayDecision("SUBMIT_CLASSIFY",classify,badBins.state()),"分错不结算 FAIL");
    }

    /** 2026-11-24 业主:猜数字猜错可接着猜,与排序 / 连线 / 分类同一条不结算口径。 */
    @Test void wrongEstimateWithTriesLeftKeepsTheStationOpenAndHitPaysOnce() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}";
        JsonNode open=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":1000,\"answer\":480,\"tolerance\":50,\"xp\":100}"+rules);
        Plan miss=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,json.createObjectNode(),Map.of("value",900),0,7L));
        JsonNode st=miss.state().path("estimate");
        assertEquals(1,st.path("attempts").asInt());assertEquals("MISS",st.path("tier").asText());assertFalse(st.path("submitted").asBoolean());
        assertEquals(0,miss.score());
        assertNull(judge().serverGameplayDecision("SUBMIT_ESTIMATE",open,miss.state()),"不限次猜错不结算 FAIL");
        assertNull(AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE",miss.state()),"没收摊不写事实");
        assertFalse(AdvancedActionJudgement.mechanicsReady(open,miss.state()),"没收摊不放行打卡");

        Plan close=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,miss.state(),Map.of("value",600),miss.score(),7L));
        assertEquals("CLOSE",close.state().path("estimate").path("bestTier").asText());
        assertEquals(0,close.score(),"还能接着猜时不发安慰分");
        assertNull(judge().serverGameplayDecision("SUBMIT_ESTIMATE",open,close.state()));

        Plan hit=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,close.state(),Map.of("value",470),close.score(),7L));
        assertEquals(3,hit.state().path("estimate").path("attempts").asInt());
        assertTrue(hit.state().path("estimate").path("submitted").asBoolean());
        assertEquals(100,hit.score(),"猜中发满分一次,不叠加安慰分");
        assertEquals("PASS",judge().serverGameplayDecision("SUBMIT_ESTIMATE",open,hit.state()).path("outcome").asText());
        assertEquals(Boolean.TRUE,AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE",hit.state()));
        assertTrue(AdvancedActionJudgement.mechanicsReady(open,hit.state()));
        assertThrows(IllegalStateException.class,()->judge().evaluate(Action.SUBMIT_ESTIMATE,
                new Input(open,hit.state(),Map.of("value",480),hit.score(),7L)),"猜中后不能再交,xp 不会发第二次");
        assertThrows(IllegalArgumentException.class,()->judge().evaluate(Action.SUBMIT_ESTIMATE,
                new Input(open,miss.state(),Map.of("value",1001),0,7L)),"量程校验不变");
    }

    @Test void estimateTriesExhaustedFailsWithTheBestTierConsolationOnce() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}";
        JsonNode two=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":1000,\"answer\":480,\"tolerance\":50,\"xp\":100,\"maxTries\":2}"+rules);
        Plan first=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(two,json.createObjectNode(),Map.of("value",600),0,7L));
        assertEquals(0,first.score());
        assertNull(judge().serverGameplayDecision("SUBMIT_ESTIMATE",two,first.state()),"还剩一次不结算");
        Plan last=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(two,first.state(),Map.of("value",900),first.score(),7L));
        JsonNode st=last.state().path("estimate");
        assertTrue(st.path("submitted").asBoolean());assertEquals("MISS",st.path("tier").asText());assertEquals("CLOSE",st.path("bestTier").asText());
        assertEquals(50,last.score(),"没猜中收摊:按最好一档(接近)发一次半分");
        assertEquals("FAIL",judge().serverGameplayDecision("SUBMIT_ESTIMATE",two,last.state()).path("outcome").asText(),"次数用完才结算 FAIL");
        assertEquals(Boolean.FALSE,AdvancedActionJudgement.passedFact("SUBMIT_ESTIMATE",last.state()));
        assertThrows(IllegalStateException.class,()->judge().evaluate(Action.SUBMIT_ESTIMATE,
                new Input(two,last.state(),Map.of("value",480),last.score(),7L)));
    }

    @Test void typeInNearMissUsesTheSharedNormalizer() throws Exception {
        JsonNode config=json.readTree("{\"typeIn\":{\"enabled\":true,\"title\":\"t\",\"target\":\"ABC\",\"seconds\":30,\"tries\":0"+WRONG+"},"
                +"\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"还差一点\"}}}");
        ObjectNode state=json.createObjectNode();state.putObject("typeIn").put("startedAtMs",99_000L);
        Plan miss=judge().evaluate(Action.SUBMIT_TYPE_IN,new Input(config,state,Map.of("text","ａｂｄ","elapsedMs",500),0,7L));
        assertEquals("前两个字母对了",miss.state().path("typeIn").path("lastFeedback").asText());
        assertEquals(1,miss.state().path("typeIn").path("attempts").asInt());
        ObjectNode again=miss.state().deepCopy();((ObjectNode)again.path("typeIn")).put("startedAtMs",99_000L);
        Plan generic=judge().evaluate(Action.SUBMIT_TYPE_IN,new Input(config,again,Map.of("text","QQQ","elapsedMs",500),0,7L));
        assertEquals("还差一点",generic.state().path("typeIn").path("lastFeedback").asText());
    }

    @Test void hangmanNearMissRepliesAndKeepsFilledSlots() throws Exception {
        JsonNode config=json.readTree("{\"hangman\":{\"enabled\":true,\"answer\":\"ABC\""+WRONG+"}}");
        Plan miss=judge().evaluate(Action.SUBMIT_HANGMAN,new Input(config,json.createObjectNode(),Map.of("input","abd"),0,7L));
        JsonNode kit=miss.state().path(com.chengyinhub.business.service.support.HangmanGameplay.STATE_KEY);
        assertEquals("WRONG",kit.path("lastVerdict").asText());
        assertEquals("前两个字母对了",kit.path("lastFeedback").asText());
        Plan generic=judge().evaluate(Action.SUBMIT_HANGMAN,new Input(config,miss.state(),Map.of("input","QQQ"),0,7L));
        JsonNode genericKit=generic.state().path(com.chengyinhub.business.service.support.HangmanGameplay.STATE_KEY);
        assertEquals("",genericKit.path("lastFeedback").asText(),"没配 fail.reply 时不编一句,由客户端兜底");
        assertFalse(genericKit.path("lastNearMiss").asBoolean());
    }

    // ==================== F04 确认后锁定 ====================

    @Test void confirmedChoiceCannotBeSubmittedAgain() throws Exception {
        JsonNode config=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"options\":[{\"id\":\"a\",\"correct\":true},{\"id\":\"b\"}]}}");
        Plan confirmed=judge().evaluate(Action.SUBMIT_QA,new Input(config,json.createObjectNode(),Map.of("optionId","a"),0,7L));
        IllegalStateException again=assertThrows(IllegalStateException.class,
                ()->judge().evaluate(Action.SUBMIT_QA,new Input(config,confirmed.state(),Map.of("optionId","b"),0,7L)));
        assertEquals("这一题已经答完了",again.getMessage());
        JsonNode open=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"PICK\",\"judge\":false,\"options\":[{\"id\":\"a\"},{\"id\":\"b\"}]}}");
        Plan picked=judge().evaluate(Action.SUBMIT_QA,new Input(open,json.createObjectNode(),Map.of("optionId","b"),0,7L));
        assertThrows(IllegalStateException.class,
                ()->judge().evaluate(Action.SUBMIT_QA,new Input(open,picked.state(),Map.of("optionId","a"),0,7L)));
    }

    // ==================== 拍照作证据步 ====================

    @Test void photoBesideQaNeverSettlesTheOutcomeButPhotoAloneStillDoes() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"继续\"},\"fail\":{\"reply\":\"再看看\"}}";
        JsonNode both=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"ABC\"},\"photoCheck\":{\"enabled\":true,\"fallback\":\"pass\"}"+rules+"}");
        ObjectNode rejected=json.createObjectNode();rejected.putObject("photoCheck").put("verdict","REJECT");
        assertNull(judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",both,rejected),"证据步拍照被拒也不结算 FAIL");
        ObjectNode passedPhoto=json.createObjectNode();passedPhoto.putObject("photoCheck").put("verdict","PASS");
        assertNull(judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",both,passedPhoto),"证据步拍照通过也不抢先结算 PASS");
        Plan answered=judge().evaluate(Action.SUBMIT_QA,new Input(both,json.createObjectNode(),Map.of("input","abc"),0,7L));
        assertEquals("PASS",judge().serverGameplayDecision("SUBMIT_QA",both,answered.state()).path("outcome").asText(),"主玩法答对才结算");
        JsonNode photoOnly=json.readTree("{\"photoCheck\":{\"enabled\":true}"+rules+"}");
        assertEquals("FAIL",judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",photoOnly,rejected).path("outcome").asText(),"单开拍照仍由拍照结算");
    }

    // ==================== routes16(2026-12-19 真机) ====================

    /* K5:排序 / 连线 / 分类答错还能重来时,作者写在 outcomeRules.fail.reply 的那句随本局状态回给玩家;答对清掉。 */
    @Test void sortMatchClassifyWrongAttemptsCarryTheAuthoredFailReplyAndClearItOnPass() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"对了\"},\"fail\":{\"reply\":\"东门左侧没有 1642 牌\"}}";
        JsonNode sort=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"]}"+rules+"}");
        Plan wrongSort=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,json.createObjectNode(),Map.of("order",List.of("b","a")),0,7L));
        assertEquals("东门左侧没有 1642 牌",wrongSort.state().path("sort").path("lastFeedback").asText());
        assertNull(judge().serverGameplayDecision("SUBMIT_SORT",sort,wrongSort.state()),"还能重排,不结算");
        Plan rightSort=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,wrongSort.state(),Map.of("order",List.of("a","b")),0,7L));
        assertFalse(rightSort.state().path("sort").has("lastFeedback"),"答对清掉上一次的错答反馈");

        JsonNode match=json.readTree("{\"match\":{\"enabled\":true,\"left\":[{\"id\":\"l1\"},{\"id\":\"l2\"}],\"right\":[{\"id\":\"r1\"},{\"id\":\"r2\"}],"
                +"\"pairs\":[[\"l1\",\"r1\"],[\"l2\",\"r2\"]]}"+rules+"}");
        Plan wrongMatch=judge().evaluate(Action.SUBMIT_MATCH,new Input(match,json.createObjectNode(),
                Map.of("pairs",List.of(List.of("l1","r2"),List.of("l2","r1"))),0,7L));
        assertEquals("东门左侧没有 1642 牌",wrongMatch.state().path("match").path("lastFeedback").asText());
        Plan rightMatch=judge().evaluate(Action.SUBMIT_MATCH,new Input(match,wrongMatch.state(),
                Map.of("pairs",List.of(List.of("l1","r1"),List.of("l2","r2"))),0,7L));
        assertFalse(rightMatch.state().path("match").has("lastFeedback"));

        JsonNode classify=json.readTree("{\"classify\":{\"enabled\":true,\"bins\":[{\"id\":\"x\"},{\"id\":\"y\"}],\"items\":[{\"id\":\"i1\"},{\"id\":\"i2\"}],"
                +"\"answer\":{\"i1\":\"x\",\"i2\":\"y\"}}"+rules+"}");
        Plan wrongClassify=judge().evaluate(Action.SUBMIT_CLASSIFY,new Input(classify,json.createObjectNode(),
                Map.of("placement",Map.of("i1","y","i2","x")),0,7L));
        assertEquals("东门左侧没有 1642 牌",wrongClassify.state().path("classify").path("lastFeedback").asText());
        Plan rightClassify=judge().evaluate(Action.SUBMIT_CLASSIFY,new Input(classify,wrongClassify.state(),
                Map.of("placement",Map.of("i1","x","i2","y")),0,7L));
        assertFalse(rightClassify.state().path("classify").has("lastFeedback"));

        JsonNode noReply=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\"},{\"id\":\"b\"}],\"answerOrder\":[\"a\",\"b\"]}}");
        Plan silent=judge().evaluate(Action.SUBMIT_SORT,new Input(noReply,json.createObjectNode(),Map.of("order",List.of("b","a")),0,7L));
        assertFalse(silent.state().path("sort").has("lastFeedback"),"作者没写 fail.reply 时不编一句,由客户端兜底");
    }

    /* 打字题、选字题答错那句,和排序、连线、分类同一条规则。 */
    @Test void typedKitsFollowTheSameRetryReplyRule() throws Exception {
        String fail=",\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"%s\"}}";
        String type="{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"雨 伞、伞\",\"maxTries\":2,"
                +"\"wrongReplies\":[{\"match\":[\"帽子\"],\"reply\":\"下雨天要带的是雨伞\"},{\"match\":[\"手套\"],\"reply\":\"不是戴在手上的\"}]}";
        JsonNode qa=json.readTree(type+String.format(fail,"应该是「雨伞」")+"}");
        Plan first=judge().evaluate(Action.SUBMIT_QA,new Input(qa,json.createObjectNode(),Map.of("input","灯"),0,7L));
        assertEquals("还不对，再试一次",first.state().path("qa").path("lastFeedback").asText());
        assertEquals("还不对，再试一次",judge().evaluate(Action.SUBMIT_QA,new Input(qa,json.createObjectNode(),Map.of("input","帽子"),0,7L))
                .state().path("qa").path("lastFeedback").asText());
        assertEquals("不是戴在手上的",judge().evaluate(Action.SUBMIT_QA,new Input(qa,json.createObjectNode(),Map.of("input","手套"),0,7L))
                .state().path("qa").path("lastFeedback").asText(),"别的话一字不变");
        Plan last=judge().evaluate(Action.SUBMIT_QA,new Input(qa,first.state(),Map.of("input","灯"),0,7L));
        assertTrue(last.state().path("qa").path("finished").asBoolean());
        assertEquals("应该是「雨伞」",last.state().path("qa").path("lastFeedback").asText(),"次数用完后作者原句照旧");
        assertEquals("还不对，再试一次",AdvancedActionJudgement.stepWrongReply(qa,"qa","灯"));

        JsonNode word=json.readTree("{\"hangman\":{\"enabled\":true,\"answer\":\"雨伞\"}"+String.format(fail,"想想雨伞")+"}");
        Plan spelled=judge().evaluate(Action.SUBMIT_HANGMAN,new Input(word,json.createObjectNode(),Map.of("input","雨衣"),0,7L));
        assertEquals("还不对，再试一次",spelled.state().path("hangman").path("lastFeedback").asText());
        JsonNode plain=json.readTree("{\"hangman\":{\"enabled\":true,\"answer\":\"雨伞\"}"+String.format(fail,"再看看门口")+"}");
        assertEquals("再看看门口",judge().evaluate(Action.SUBMIT_HANGMAN,new Input(plain,json.createObjectNode(),Map.of("input","雨衣"),0,7L))
                .state().path("hangman").path("lastFeedback").asText());
        assertEquals("再看看门口",AdvancedActionJudgement.stepWrongReply(plain,"hangman","雨衣"));
        for (String[] row : new String[][]{{"18","把转盘转 180 度再看","把转盘转 180 度再看"},{"18","两数相加是 １８","还不对，再试一次"},
                {"18","it is 18 now","还不对，再试一次"},{"tea","look at the team","look at the team"},{"雨伞","雨 伞在门后","还不对，再试一次"}}) {
            JsonNode one=json.readTree("{\"hangman\":{\"enabled\":true,\"answer\":\""+row[0]+"\"}"+String.format(fail,row[1])+"}");
            assertEquals(row[2],AdvancedActionJudgement.stepWrongReply(one,"hangman","不对"),row[1]);
        }
    }

    /* routes16 cloud-2 F4:还能重来时,点出答案的 fail.reply 只回通用句;没点出的照旧;收摊后的揭示不受影响。 */
    @Test void failReplyThatGivesAwayTheAnswerIsReplacedByAGenericLineWhileRetriesRemain() throws Exception {
        String leak=",\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{\"reply\":\"%s\"}}";
        JsonNode estimate=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":3000,\"answer\":1937,\"tolerance\":0,\"xp\":10}"
                +String.format(leak,"答案是 1937 年")+"}");
        Plan miss=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(estimate,json.createObjectNode(),Map.of("value",1900),0,7L));
        assertEquals("还不对，再试一次",miss.state().path("estimate").path("lastFeedback").asText());

        JsonNode sort=json.readTree("{\"sort\":{\"enabled\":true,\"items\":[{\"id\":\"a\",\"label\":\"钟楼\"},{\"id\":\"b\",\"label\":\"鼓楼\"}],"
                +"\"answerOrder\":[\"a\",\"b\"],\"maxAttempts\":2}"+String.format(leak,"先钟楼后鼓楼")+"}");
        Plan firstSort=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,json.createObjectNode(),Map.of("order",List.of("b","a")),0,7L));
        assertEquals("还不对，再试一次",firstSort.state().path("sort").path("lastFeedback").asText());
        Plan lastSort=judge().evaluate(Action.SUBMIT_SORT,new Input(sort,firstSort.state(),Map.of("order",List.of("b","a")),0,7L));
        assertEquals("先钟楼后鼓楼",lastSort.state().path("sort").path("lastFeedback").asText(),"次数用完收摊后作者原句照旧");

        JsonNode match=json.readTree("{\"match\":{\"enabled\":true,\"left\":[{\"id\":\"l1\",\"label\":\"北门\"},{\"id\":\"l2\",\"label\":\"南门\"}],"
                +"\"right\":[{\"id\":\"r1\",\"label\":\"石狮\"},{\"id\":\"r2\",\"label\":\"铜钟\"}],\"pairs\":[[\"l1\",\"r1\"],[\"l2\",\"r2\"]]}"
                +String.format(leak,"北门对的是石狮")+"}");
        Plan wrongMatch=judge().evaluate(Action.SUBMIT_MATCH,new Input(match,json.createObjectNode(),
                Map.of("pairs",List.of(List.of("l1","r2"),List.of("l2","r1"))),0,7L));
        assertEquals("还不对，再试一次",wrongMatch.state().path("match").path("lastFeedback").asText());

        JsonNode classify=json.readTree("{\"classify\":{\"enabled\":true,\"bins\":[{\"id\":\"x\",\"label\":\"明代\"},{\"id\":\"y\",\"label\":\"清代\"}],"
                +"\"items\":[{\"id\":\"i1\",\"label\":\"城墙\"},{\"id\":\"i2\",\"label\":\"牌坊\"}],\"answer\":{\"i1\":\"x\",\"i2\":\"y\"}}"
                +String.format(leak,"城墙是明代的")+"}");
        Plan wrongClassify=judge().evaluate(Action.SUBMIT_CLASSIFY,new Input(classify,json.createObjectNode(),
                Map.of("placement",Map.of("i1","y","i2","x")),0,7L));
        assertEquals("还不对，再试一次",wrongClassify.state().path("classify").path("lastFeedback").asText());

        JsonNode hint=json.readTree("{\"classify\":{\"enabled\":true,\"bins\":[{\"id\":\"x\",\"label\":\"明代\"},{\"id\":\"y\",\"label\":\"清代\"}],"
                +"\"items\":[{\"id\":\"i1\",\"label\":\"城墙\"},{\"id\":\"i2\",\"label\":\"牌坊\"}],\"answer\":{\"i1\":\"x\",\"i2\":\"y\"}}"
                +String.format(leak,"看看砖上的年号")+"}");
        Plan hinted=judge().evaluate(Action.SUBMIT_CLASSIFY,new Input(hint,json.createObjectNode(),
                Map.of("placement",Map.of("i1","y","i2","x")),0,7L));
        assertEquals("看看砖上的年号",hinted.state().path("classify").path("lastFeedback").asText(),"没点出答案的提示照旧下发");
    }

    /* routes16(爷爷的画 st7 tpl 9914047):猜数字错估还能接着猜时同样回 fail.reply;猜中清掉,次数用完收摊也清掉。 */
    @Test void wrongEstimateWithTriesLeftCarriesTheAuthoredFailReplyAndClearsItOnHitOrWhenUsedUp() throws Exception {
        String rules=",\"outcomeRules\":{\"version\":1,\"pass\":{\"reply\":\"对了\"},\"fail\":{\"reply\":\"再数数画里的窗格\"}}}";
        JsonNode open=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":1000,\"answer\":480,\"tolerance\":50,\"xp\":100}"+rules);
        Plan miss=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,json.createObjectNode(),Map.of("value",900),0,7L));
        assertEquals("再数数画里的窗格",miss.state().path("estimate").path("lastFeedback").asText());
        assertNull(judge().serverGameplayDecision("SUBMIT_ESTIMATE",open,miss.state()),"还能接着猜,不结算");
        Plan close=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,miss.state(),Map.of("value",600),0,7L));
        assertEquals("再数数画里的窗格",close.state().path("estimate").path("lastFeedback").asText(),"接近也是没猜中");
        Plan hit=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(open,close.state(),Map.of("value",470),0,7L));
        assertFalse(hit.state().path("estimate").has("lastFeedback"),"猜中清掉上一次的错估反馈");

        JsonNode two=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":1000,\"answer\":480,\"tolerance\":50,\"xp\":100,\"maxTries\":2}"+rules);
        Plan first=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(two,json.createObjectNode(),Map.of("value",900),0,7L));
        assertEquals("再数数画里的窗格",first.state().path("estimate").path("lastFeedback").asText());
        Plan last=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(two,first.state(),Map.of("value",900),0,7L));
        assertFalse(last.state().path("estimate").has("lastFeedback"),"次数用完收摊由结算回执说话,不再挂重猜提示");

        JsonNode silent=json.readTree("{\"estimate\":{\"enabled\":true,\"min\":0,\"max\":1000,\"answer\":480,\"tolerance\":50,\"xp\":100}}");
        Plan quiet=judge().evaluate(Action.SUBMIT_ESTIMATE,new Input(silent,json.createObjectNode(),Map.of("value",900),0,7L));
        assertFalse(quiet.state().path("estimate").has("lastFeedback"),"作者没写 fail.reply 时不编一句");
    }

    /* N1:按结果分支的拍照站,RETRY / 还有机会的 DEGRADED 不结算;机会用完的 FALLBACK_PASS(不论降级与否)按通过结算。 */
    @Test void photoRetryDoesNotSettleAndAnyFallbackPassSettlesAsPass() throws Exception {
        JsonNode photo=json.readTree("{\"photoCheck\":{\"enabled\":true,\"fallback\":\"pass\",\"maxTries\":3},\"outcomeRules\":{\"version\":1,\"pass\":{},\"fail\":{}}}");
        ObjectNode retry=json.createObjectNode();retry.putObject("photoCheck").put("verdict","RETRY").put("passed",false).put("tries",1);
        assertNull(judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",photo,retry));
        ObjectNode degraded=json.createObjectNode();degraded.putObject("photoCheck").put("verdict","DEGRADED").put("degraded",true).put("passed",false);
        assertNull(judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",photo,degraded),"第一次降级不放行");
        ObjectNode usedUp=json.createObjectNode();usedUp.putObject("photoCheck").put("verdict","FALLBACK_PASS").put("degraded",false).put("passed",true);
        assertEquals("PASS",judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",photo,usedUp).path("outcome").asText());
        ObjectNode degradedUsedUp=json.createObjectNode();degradedUsedUp.putObject("photoCheck").put("verdict","FALLBACK_PASS").put("degraded",true).put("passed",true);
        assertEquals("PASS",judge().serverGameplayDecision("SUBMIT_PHOTO_CHECK",photo,degradedUsedUp).path("outcome").asText());
    }

    /* K2 + K1:作者允许跳过的罗盘与拍照站当场能跳;拍照只认作者授权,且作证据步时不许跳。 */
    @Test void authorGrantSkipsAtOnceAndPhotoSkipNeedsTheAuthorAndTheMainSlot() throws Exception {
        JsonNode compass=json.readTree("{\"compass\":{\"enabled\":true,\"allowSkip\":true}}");
        assertTrue(AdvancedActionJudgement.canSkip(compass,json.createObjectNode(),"compass",7L),"不用先读失败两次");
        Plan skipped=judge().evaluate(Action.SKIP_SENSOR_STATION,new Input(compass,json.createObjectNode(),Map.of("game","compass"),0,7L));
        assertEquals("AUTHOR",skipped.state().path("compass").path("skipVia").asText());
        assertEquals("SKIPPED",judge().serverGameplayDecision("SKIP_SENSOR_STATION",compass,skipped.state()).path("outcome").asText());

        JsonNode photo=json.readTree("{\"photoCheck\":{\"enabled\":true,\"allowSkip\":true}}");
        ObjectNode fresh=json.createObjectNode();
        assertTrue(AdvancedActionJudgement.canSkip(photo,fresh,"photoCheck",7L));
        Plan photoSkip=judge().evaluate(Action.SKIP_SENSOR_STATION,new Input(photo,fresh,Map.of("game","photoCheck"),0,7L));
        assertTrue(photoSkip.state().path("photoCheck").path("skipped").asBoolean());
        assertEquals("photoCheck",AdvancedActionJudgement.skippedSensorSection(photoSkip.state()));
        assertTrue(AdvancedActionJudgement.mechanicsReady(photo,photoSkip.state()),"跳过的拍照站算走完");
        assertFalse(AdvancedActionJudgement.canSkip(photo,photoSkip.state(),"photoCheck",7L));
        ObjectNode passed=json.createObjectNode();passed.putObject("photoCheck").put("passed",true);
        assertFalse(AdvancedActionJudgement.canSkip(photo,passed,"photoCheck",7L),"拍过了不再许跳");

        JsonNode notAllowed=json.readTree("{\"photoCheck\":{\"enabled\":true}}");
        ObjectNode released=json.createObjectNode();released.putObject("photoCheck").put("soloNoLead",true).putObject("failedReads").put("7",5);
        assertNull(AdvancedActionJudgement.skipGrant(notAllowed,released,"photoCheck",7L),"拍照不走自玩 / 队长放行那套");
        assertThrows(IllegalStateException.class,()->judge().evaluate(Action.SKIP_SENSOR_STATION,
                new Input(notAllowed,json.createObjectNode(),Map.of("game","photoCheck"),0,7L)));

        JsonNode evidence=json.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"TYPE\",\"answerText\":\"A\"},\"photoCheck\":{\"enabled\":true,\"allowSkip\":true}}");
        assertFalse(AdvancedActionJudgement.canSkip(evidence,json.createObjectNode(),"photoCheck",7L),"证据步跳过会把主玩法一起结算掉");
        assertThrows(IllegalStateException.class,()->judge().evaluate(Action.SKIP_SENSOR_STATION,
                new Input(evidence,json.createObjectNode(),Map.of("game","photoCheck"),0,7L)));

        JsonNode led=json.readTree("{\"compass\":{\"enabled\":true}}");
        ObjectNode leader=json.createObjectNode();leader.putObject("compass").putObject("releasedFor").putObject("7");
        assertFalse(AdvancedActionJudgement.canSkip(led,leader,"compass",7L),"队长放行仍要本人读失败两次");
    }

    /* K2:作者授权的跳过摆「通过之后」那句(去路);自玩 / 队长放行的跳过不冒充作者的话。 */
    @Test void onlyAnAuthorSkipShowsThePassReply() throws Exception {
        JsonNode config=json.readTree("{\"compass\":{\"enabled\":true,\"allowSkip\":true},\"outcomeRules\":{\"version\":1,"
                +"\"pass\":{\"reply\":\"顺着罗盘往南走三十来步\"},\"fail\":{\"reply\":\"再转转\"}}}");
        ObjectNode author=json.createObjectNode();author.putObject("compass").put("done",true).put("skipped",true).put("skipVia","AUTHOR");
        author.putObject("gameplayDecision").put("outcome","SKIPPED");
        Map<String,Object> shown=AdvancedGameRuntimeServiceImpl.authoredOutcomeFeedback(config,author);
        assertEquals("PASS",shown.get("outcome"));assertEquals("顺着罗盘往南走三十来步",shown.get("reply"));assertEquals(true,shown.get("skipped"));
        ObjectNode solo=author.deepCopy();((ObjectNode)solo.get("compass")).put("skipVia","SOLO");
        assertNull(AdvancedGameRuntimeServiceImpl.authoredOutcomeFeedback(config,solo));
    }

    private AdvancedActionJudgement judge() {return new AdvancedActionJudgement(json,()->new Date(100_000),bound->0,()->42);}
}
