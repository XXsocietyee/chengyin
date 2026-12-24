package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.PlayerObjectCard;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.vo.PlayerRunReportVO;
import com.chengyinhub.business.mapper.PlayerObjectCardMapper;
import com.chengyinhub.business.mapper.PlayerRunSessionMapper;
import com.chengyinhub.business.mapper.ScopedLeaderboardMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IPlayJourneyReadService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.DiceRunExtras;
import com.chengyinhub.business.service.support.ThemeRuntimeEngine;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.common.constant.PlayMode;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 战报里的护照四样 data.book:steps、badgeTotal、cards、missed。例子是《最后一件失物》。 */
class PlayerRunReportBookTest {
    private static final Long VIEWER = 11L;
    private static final Long TOPIC = 7L;
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 背包:票根、磁带、雨伞能捡到,旧钥匙没有哪里会给。 */
    private static final String THEME = """
            {"items":[{"id":"stub","kind":"ITEM","name":"半张票根","image":"stub.png"},
                      {"id":"tape","kind":"ITEM","name":"一盘带子","image":"tape.png"},
                      {"id":"umbrella","kind":"ITEM","name":"没人领的伞"},
                      {"id":"key","kind":"ITEM","name":"旧钥匙"},
                      {"id":"lost_medal","kind":"MEDAL","name":"失物招领员"}],
             "grants":[{"id":"g1","source":"NODE","nodeId":1,"itemId":"stub","quantity":1},
                       {"id":"g2","source":"NODE","nodeId":2,"itemId":"lost_medal","quantity":1}],
             "events":[{"id":"e1","when":[{"op":"ITEM_HELD","itemId":"key","quantity":1}],"grants":[{"itemId":"tape","quantity":1}]}],
             "chapters":[{"index":1,"eggs":[{"id":"egg","rewards":[{"itemId":"umbrella","quantity":1}]}]}]}""";

    private final CmsTopic topic = new CmsTopic();
    private final PlayerRunReportApplication application = new PlayerRunReportApplication();
    private final ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
    private final IPlayerNodeProgressService progress = mock(IPlayerNodeProgressService.class);
    private final TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
    private final ICmsMemberTemplateService templates = mock(ICmsMemberTemplateService.class);
    private final PlayerObjectCardMapper cards = mock(PlayerObjectCardMapper.class);
    private final AppMediaReferenceGuard media = mock(AppMediaReferenceGuard.class);
    /** 哪一局走完了哪几站。 */
    private final Map<String, List<PlayerNodeProgress>> walked = new java.util.HashMap<>();

    @BeforeEach
    void setUp() {
        topic.setId(TOPIC);
        topic.setName("最后一件失物");
        topic.setStatus(1);
        topic.setDelFlag(0);
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(List.of(node(1L), node(2L)));
        PlayNodeContext context = mock(PlayNodeContext.class);
        when(context.resolveMode(anyLong(), anyLong())).thenReturn(PlayMode.LINEAR_ORIENTEERING);
        IPlayJourneyReadService backpack = mock(IPlayJourneyReadService.class);
        when(backpack.backpack(anyLong(), anyLong(), any())).thenReturn(Map.of("nodes", List.of()));
        when(media.visibleUrl(any(), anyLong())).thenAnswer(call -> "https://cdn.example/" + call.getArgument(0));

        when(progress.selectPlayerNodeProgressList(any())).thenAnswer(call ->
                walked.get(((PlayerNodeProgress) call.getArgument(0)).getPlayInstanceId()));

        set("cmsTopicService", topics);
        set("cmsActivityService", mock(ICmsActivityService.class));
        set("cmsTopicNodeService", nodes);
        set("playerNodeProgressService", progress);
        set("topicRouteSessionMapper", routes);
        set("playerRunSessionMapper", mock(PlayerRunSessionMapper.class));
        set("scopedLeaderboardMapper", mock(ScopedLeaderboardMapper.class));
        set("playCompletionFacts", mock(PlayCompletionFacts.class));
        set("playNodeContext", context);
        set("cmsMemberTemplateService", templates);
        set("playJourneyReadService", backpack);
        set("playerObjectCardMapper", cards);
        set("mediaReferences", media);
    }

    // ---- 都没有 ----

    @Test
    void nothingToShowLeavesNoBookKeyAndOldFieldsStay() throws Exception {
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, "{}", new TopicRouteEngine.State()));
        PlayerRunReportVO vo = report(null);
        assertNull(vo.getBook());
        JsonNode sent = JSON.valueToTree(vo);
        assertFalse(sent.has("book"));
        assertTrue(sent.has("endingQuote") && sent.has("rating"), "原来就是 null 的字段照旧带键");
        assertEquals(PlayerRunReportVO.RUN_COMPLETED, vo.getRunState());
    }

    @Test
    void aRunWithoutDiceHasNoBookAndReadsNothingMore() throws Exception {
        TopicRouteSession run = run(77L, TopicRouteSession.STATUS_COMPLETED, "{}", backpack("stub"));
        for (String snapshot : new String[] {snapshot(THEME).toString(), "{\"journeyRules\":{\"diceRun\":{\"enabled\":false}}}"}) {
            run.setConfigSnapshotJson(snapshot);
            current(run);
            assertNull(report(null).getBook());
        }
        verify(cards, never()).selectByMember(any(), any(), anyInt(), anyInt());
    }

    // ---- 步数 ----

    @Test
    void stepsIsTheLargestSpanTheRunRecorded() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getVariables().put("sys.steps.day", 20000L);
        state.getVariables().put("sys.steps.last", 9000);
        state.getVariables().put("thought.window", 1200);
        state.getVariables().put("thought.tape", 300);
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{}", state));
        assertEquals(1200, report(null).getBook().get("steps"), "不拿当天总步数 9000,也不把同一段路加两遍");

        state.getThemeRuntime().putObject("chapters").putObject("1").put("ended", false);
        new ThemeRuntimeEngine().chapterSteps(state, 2500);
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{}", state));
        assertEquals(2500, report(null).getBook().get("steps"));
    }

    @Test
    void neverSyncedOrOnlyABaselineHasNoSteps() throws Exception {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.getVariables().put("thought.window", 0);
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{}", state));
        assertNull(report(null).getBook(), "没同步过");
        state.getVariables().put("sys.steps.day", 20000L);
        state.getVariables().put("sys.steps.last", 9000);
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{}", state));
        assertNull(report(null).getBook(), "只有基线,不补 0");
    }

    // ---- 勋章 ----

    @Test
    void badgeTotalCountsEachBadgeOnce() throws Exception {
        topic.setFinishMedalName("失物招领员");                        // 和背包里那枚同名
        ObjectNode frozen = snapshot(THEME);
        frozen.put("journeyStory", "{\"schemaVersion\":1,\"ending\":{\"endings\":[{\"code\":\"kept\",\"title\":\"灯还亮着\",\"summary\":\"灯还亮着。\",\"fallback\":true}],\"badges\":[{\"id\":\"kept\",\"title\":\"留下来的人\",\"fallback\":true},"
                + "{\"id\":\"returned\",\"title\":\"物归原主\",\"when\":[{\"op\":\"NODE_COMPLETED\",\"nodeId\":2}]}]}}");
        medal(frozen, 1, "铃声铺");
        medal(frozen, 2, "铃声铺");
        medal(frozen, 3, null);
        when(templates.selectCmsMemberTemplateByIds(any())).thenThrow(new AssertionError("有冻结内容就不查现行模板"));
        current(run(77L, TopicRouteSession.STATUS_RUNNING, frozen.toString(), new TopicRouteEngine.State()));
        // 失物招领员、两枚结局徽章、铃声铺、第 3 站没起名的那枚
        assertEquals(5, report(null).getBook().get("badgeTotal"));
    }

    @Test
    void oldRunsReadStationMedalsInOneQuery() throws Exception {
        CmsMemberTemplate one = new CmsMemberTemplate();
        one.setId(101L);
        one.setMedalName("铃声铺");
        CmsMemberTemplate plain = new CmsMemberTemplate();
        plain.setId(102L);
        when(templates.selectCmsMemberTemplateByIds(List.of(101L, 102L))).thenReturn(List.of(one, plain));
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{\"legacyRun\":true}", new TopicRouteEngine.State()));
        assertEquals(1, report(null).getBook().get("badgeTotal"));
        verify(templates, times(1)).selectCmsMemberTemplateByIds(any());
    }

    // ---- 卡 ----

    @Test
    void cardsAreOnlyTheOnesShotAtStationsOfThisRun() throws Exception {
        PlayerObjectCard mine = card("1", "旧雨伞", "cut.png");
        PlayerObjectCard hidden = card("2", "收音机", null);
        when(media.visibleUrl("photo-2", VIEWER)).thenReturn("");
        when(cards.selectByMember(any(), isNull(), anyInt(), anyInt())).thenReturn(List.of(mine, hidden, card("99", "别的主题的", "x.png")));
        current(run(77L, TopicRouteSession.STATUS_RUNNING, "{}", new TopicRouteEngine.State()));
        done("run-77", 1L, 2L);
        assertEquals(List.of(Map.of("name", "旧雨伞", "image", "https://cdn.example/cut.png"), Map.of("name", "收音机")),
                report(null).getBook().get("cards"));
        verify(cards, times(1)).selectByMember(any(), any(), anyInt(), anyInt());

        done("run-77", 3L);
        assertNull(report(null).getBook(), "这一局没走过的站不算");
    }

    // ---- 漏掉的 ----

    @Test
    void missedFromTheBackpackIsIdsOnly() throws Exception {
        TopicRouteEngine.State state = backpack("stub");
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, snapshot(THEME).toString(), state));
        Map<String, Object> book = report(null).getBook();
        assertEquals(List.of("tape", "umbrella"), book.get("missed"), "拿到过的、没处给的、勋章都不算");
        String sent = JSON.writeValueAsString(book);
        for (String word : List.of("带子", "伞", "钥匙", "票根", ".png", "name", "image", "node")) assertFalse(sent.contains(word), word);

        // 用掉了也算捡到过
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, snapshot(THEME).toString(), backpack("stub", "tape", "umbrella")));
        assertFalse(report(null).getBook().containsKey("missed"), "一样都没漏");
    }

    @Test
    void itemsGivenByAChoiceEffectCount() throws Exception {
        ObjectNode frozen = snapshot(THEME);
        frozen.withObject("/nodeJourney").putObject("1").putArray("effects").addObject().put("op", "ADD_ITEM").put("itemId", "key");
        // 没选中的场景里的东西这一局捡不到
        ObjectNode other = frozen.withObject("/themeDefinition");
        other.putArray("grants").addObject().put("itemId", "nowhere");
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, frozen.toString(), backpack("stub", "tape", "umbrella")));
        assertEquals(List.of("key"), report(null).getBook().get("missed"));
    }

    @Test
    void missedFromADiceRunUsesTheSameIdsAsTheDiceView() throws Exception {
        ObjectNode frozen = JSON.createObjectNode();
        ObjectNode dice = frozen.withObject("/journeyRules/diceRun").put("enabled", true);
        dice.set("petStops", JSON.readTree("{\"2\":{\"play\":\"ask\",\"ask\":{\"items\":[{\"q\":\"谁的\",\"say\":\"不知道\",\"give\":{\"id\":\"note\",\"name\":\"折过的纸\"}}]}}}"));
        ObjectNode bag = (ObjectNode) JSON.readTree("{\"points\":true,\"order\":[1,2,3,4],\"items\":[{\"stop\":1,\"id\":\"cake\",\"in\":\"bag\"}],\"touchGone\":[2]}");
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        state.setDiceRun(bag);
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, frozen.toString(), state));
        List<?> missed = (List<?>) report(null).getBook().get("missed");
        assertEquals(List.of("note", "ticket", "plaster"), missed, "第 1 站的在包里,第 2 站摸到的用掉了");
        ObjectNode all = JSON.createObjectNode();
        all.putArray("items").addObject().put("stop", 3).put("id", "ticket");
        all.withArray("items").addObject().put("stop", 4).put("id", "plaster");
        assertEquals(2, DiceRunExtras.view(all, "阿蓬", stop -> "").get("items").size(), "掷骰接口认得这些编号");
        assertFalse(missed.toString().contains("纸") || missed.toString().contains("车票"));

        bag.set("askGone", JSON.createArrayNode().add(2));
        bag.withArray("items").addObject().put("stop", 3).put("id", "ticket").put("in", "wait");
        bag.set("gone", JSON.createArrayNode().add(4));
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, frozen.toString(), state));
        assertNull(report(null).getBook(), "一样都没漏");

        // 没掷过就走完的局,没有物品可漏
        state.setDiceRun(JSON.createObjectNode());
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, frozen.toString(), state));
        assertNull(report(null).getBook());
    }

    @Test
    void anUnfinishedRunNeverSaysWhatIsMissed() throws Exception {
        for (int status : new int[] {TopicRouteSession.STATUS_RUNNING, TopicRouteSession.STATUS_ENDED}) {
            current(run(77L, status, snapshot(THEME).toString(), backpack("stub")));
            assertEquals(Map.of("badgeTotal", 1), report(null).getBook(), "status=" + status);
        }
    }

    // ---- 归属、历史局、抛错 ----

    @Test
    void someoneElsesRunIsRefusedAndNothingIsRead() throws Exception {
        when(routes.selectAccessibleById(88L, VIEWER)).thenReturn(null);
        AjaxResult result = application.report(VIEWER, null, TOPIC, 88L);
        assertFalse(result.isSuccess());
        assertNull(result.get(AjaxResult.DATA_TAG));
        verify(cards, never()).selectByMember(any(), any(), anyInt(), anyInt());
    }

    @Test
    void anOldRunShowsItsOwnBookNotTheLatest() throws Exception {
        TopicRouteEngine.State before = backpack("stub", "tape");
        before.getVariables().put("sys.steps.day", 20000L);
        before.getVariables().put("thought.window", 640);
        TopicRouteSession old = run(41L, TopicRouteSession.STATUS_COMPLETED, snapshot(THEME).toString(), before);
        when(routes.selectAccessibleById(41L, VIEWER)).thenReturn(old);
        TopicRouteEngine.State latest = backpack("umbrella");
        latest.getVariables().put("sys.steps.day", 20009L);
        latest.getVariables().put("thought.window", 5000);
        current(run(77L, TopicRouteSession.STATUS_COMPLETED, snapshot(THEME).toString(), latest));
        assertEquals(Map.of("steps", 640, "badgeTotal", 1, "missed", List.of("umbrella")), report(41L).getBook());
        assertEquals(Map.of("steps", 5000, "badgeTotal", 1, "missed", List.of("stub", "tape")), report(null).getBook());
    }

    @Test
    void onePartFailingOnlyLosesThatPart() throws Exception {
        when(cards.selectByMember(any(), any(), anyInt(), anyInt())).thenThrow(new IllegalStateException("卡表读不到"));
        TopicRouteEngine.State state = backpack("stub", "umbrella");
        TopicRouteSession run = run(77L, TopicRouteSession.STATUS_COMPLETED, snapshot(THEME).toString(), state);
        current(run);
        PlayerRunReportVO vo = report(null);
        assertEquals(Map.of("badgeTotal", 1, "missed", List.of("tape")), vo.getBook());
        assertEquals(PlayerRunReportVO.RUN_COMPLETED, vo.getRunState());
        assertEquals(1, vo.getCompletedNodes());

        run.setStateJson("{坏的");
        assertEquals(Map.of("badgeTotal", 1), report(null).getBook());
    }

    // ---- 工具 ----

    private void set(String field, Object value) { ReflectionTestUtils.setField(application, field, value); }

    private PlayerRunReportVO report(Long runId) {
        AjaxResult result = application.report(VIEWER, null, TOPIC, runId);
        assertTrue(result.isSuccess(), String.valueOf(result));
        return (PlayerRunReportVO) result.get(AjaxResult.DATA_TAG);
    }

    private void current(TopicRouteSession run) {
        when(routes.selectCurrentByOwner(0L, TOPIC, VIEWER)).thenReturn(run);
    }

    private TopicRouteSession run(Long id, int status, String snapshot, TopicRouteEngine.State state) throws Exception {
        TopicRouteSession run = new TopicRouteSession();
        run.setId(id);
        run.setMemberId(VIEWER);
        run.setActivityId(0L);
        run.setTopicId(TOPIC);
        run.setPlayInstanceId("run-" + id);
        run.setStatus(status);
        ObjectNode frozen = (ObjectNode) JSON.readTree(snapshot);
        frozen.withObject("/journeyRules/diceRun").put("enabled", true);   // 护照只有掷骰的局有
        run.setConfigSnapshotJson(frozen.toString());
        run.setStateJson(JSON.writeValueAsString(state));
        done("run-" + id, 1L);
        return run;
    }

    private void done(String instance, Long... nodeIds) {
        List<PlayerNodeProgress> rows = new java.util.ArrayList<>();
        for (Long nodeId : nodeIds) {
            PlayerNodeProgress row = new PlayerNodeProgress();
            row.setMemberId(VIEWER);
            row.setNodeId(nodeId);
            row.setStatus(1);
            row.setPlayInstanceId(instance);
            rows.add(row);
        }
        walked.put(instance, rows);
    }

    private static TopicRouteEngine.State backpack(String... got) {
        TopicRouteEngine.State state = new TopicRouteEngine.State();
        ObjectNode acquired = state.getThemeRuntime().putObject("acquired");
        for (String id : got) acquired.put(id, 1);
        return state;
    }

    private static ObjectNode snapshot(String theme) throws Exception {
        ObjectNode out = JSON.createObjectNode();
        out.set("themeConfig", JSON.readTree(theme));
        return out;
    }

    private static void medal(ObjectNode snapshot, long nodeId, String name) {
        ObjectNode row = snapshot.withObject("/nodeAnswers").putObject(String.valueOf(nodeId)).put("contentSnapshotVersion", 1).put("templateId", 100 + nodeId);
        row.putObject("nodePresentation").put("id", nodeId).put("topicId", TOPIC).put("templateId", 100 + nodeId);
        row.putObject("templatePresentation").put("id", 100 + nodeId).put("medalName", name).put("medalImg", "medal.png");
    }

    private static CmsTopicNode node(Long id) {
        CmsTopicNode node = new CmsTopicNode();
        node.setId(id);
        node.setTopicId(TOPIC);
        node.setTemplateId(100L + id);
        return node;
    }

    private static PlayerObjectCard card(String nodeId, String title, String cutout) {
        PlayerObjectCard card = new PlayerObjectCard();
        card.setOriginType("PLAY");
        card.setOriginId(nodeId);
        card.setTitle(title);
        card.setCutoutUrl(cutout);
        card.setSourceUrl("photo-" + nodeId);
        return card;
    }
}
