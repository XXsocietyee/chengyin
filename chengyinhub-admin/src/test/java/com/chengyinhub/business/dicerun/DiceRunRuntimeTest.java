package com.chengyinhub.business.dicerun;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteAction;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.route.NodeOutcome;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayerActivityRoleMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import com.chengyinhub.business.service.IPlayEncounterService;
import com.chengyinhub.business.service.impl.TopicRouteRuntimeServiceImpl;
import com.chengyinhub.business.service.support.DiceRunEngine;
import com.chengyinhub.business.service.support.DiceRunHints;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.chengyinhub.business.service.support.RouteReachabilityProvider;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.AdditionalAnswers;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 掷骰一局的读和写。局和动作两张表是真的(H2 + 正式的 mapper XML):唯一键、版本号、状态条件都由库说了算。
 * 走站用正式的 {@link TopicRouteEngine};到站那一下的扣和加归 M2-d,这里替它调一次引擎。
 */
class DiceRunRuntimeTest {
    private static final long ME = 7L, OTHER = 8L, TOPIC = 10L;
    private static final ObjectMapper JSON = new ObjectMapper();
    /** 站号和编号是反的:第 1 站是 50,第 5 站是 10。骰子在第 2 站以后,第 1 站能绕过它;两个终点站。 */
    private static final long[] STOPS = {50L, 40L, 30L, 20L, 10L};
    private static final String GRAPH = "{'schemaVersion':1,'startNodeId':50,'terminalNodeIds':[20,10],'edges':["
            + edge("a", 50, 40, "LONG") + "," + edge("b", 50, 30, "SHORT") + "," + edge("c", 40, 30, "COMPLETED") + ","
            + edge("d", 30, 20, "LEFT") + "," + edge("e", 30, 10, "RIGHT") + "]}";
    private static final String STORY = "{'kind':'story','kit':'branch','config':{'enabled':true,'startStepId':'s1','steps':["
            + "{'id':'s1','title':'纸条上的规矩','body':'第三样叫墨点盖住了。{pet}抬头看着你。','terminal':false,'options':["
            + "{'id':'a','label':'在墨点旁边写上「{pet}」','nextStepId':'s2'},{'id':'b','label':'蹲下来问它','nextStepId':'s2'}]},"
            + "{'id':'s2','title':'等着','body':'它把纸条看了三遍。','terminal':false,'options':[{'id':'c','label':'等它看完','nextStepId':'s3'}]},"
            + "{'id':'s3','title':'坐好','body':'{pet}坐得端端正正。','terminal':true,'options':[]}]}}";
    private static final String PICK = "{'kind':'choice','kit':'qa','config':{'enabled':true,'mode':'PICK','title':'谁来领过？','options':["
            + "{'id':'a','label':'没人','correct':true,'fb':'登记簿是空的。'},{'id':'b','label':'她','correct':false,'fb':'再翻一页。'}]}}";
    private static final String SPELL = "{'kind':'spell','kit':'hangman','q':'录音里说了什么？','ok':'听见了。','no':'再听一遍。','config':{'enabled':true,"
            + "'answer':'等她来','inputMode':'pool','pool':['等','她','来','走','别']}}";
    private static final String MATCH = "{'kind':'match','kit':'match','config':{'enabled':true,'prompt':'谁的东西','left':["
            + "{'id':'a','label':'伞'},{'id':'b','label':'船票'}],'right':[{'id':'1','label':'雨天'},{'id':'2','label':'码头'}],"
            + "'pairs':[['a','1'],['b','2']]}}";

    private final CmsTopicMapper topics = mock(CmsTopicMapper.class);
    private final CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
    private final CmsActivityMapper activities = mock(CmsActivityMapper.class);
    private final CmsRegistrationMapper tickets = mock(CmsRegistrationMapper.class);
    private final PlayerNodeProgressMapper progress = mock(PlayerNodeProgressMapper.class);
    private final ISysConfigService config = mock(ISysConfigService.class);
    private final IGameSessionRuntimeService teams = mock(IGameSessionRuntimeService.class);
    private final CmsTopic topic = new CmsTopic();
    private final Deque<Integer> dice = new ArrayDeque<>();
    /** 比真的钟快多少毫秒。 */
    private long ahead;
    private final Clock wallClock = new Clock() {
        @Override public java.time.ZoneId getZone() { return java.time.ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public java.time.Instant instant() { return java.time.Instant.ofEpochMilli(millis()); }
        @Override public long millis() { return System.currentTimeMillis() + ahead; }
    };
    private List<CmsRegistration> bought;
    private JdbcTemplate jdbc;
    private TopicRouteSessionMapper table;
    private TopicRouteRuntimeServiceImpl runtime;
    /** 这边登记动作之前,另一台手机抢先做的事。 */
    private Runnable otherPhone;

    @BeforeEach
    void setUp() throws Exception {
        org.h2.jdbcx.JdbcDataSource source = new org.h2.jdbcx.JdbcDataSource();
        source.setURL("jdbc:h2:mem:dice_run_" + java.util.UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        source.setUser("sa");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("create table topic_route_session(id bigint auto_increment primary key, activity_id bigint not null, topic_id bigint not null,"
                + " member_id bigint not null, play_instance_id varchar(64) not null, config_version bigint not null, config_snapshot_json clob not null,"
                + " state_json clob not null, status int not null, current_node_id bigint, recommended_node_id bigint, seed bigint not null,"
                + " version int not null, completed_at timestamp(3), create_time timestamp(3) not null, update_time timestamp(3) not null,"
                + " unique(activity_id,topic_id,member_id,play_instance_id))");
        jdbc.execute("create table topic_route_action(id bigint auto_increment primary key, session_id bigint not null, member_id bigint not null,"
                + " node_id bigint not null, action_id varchar(96) not null, receipt_id varchar(96) not null, outcome_code varchar(64) not null,"
                + " response_json clob, create_time timestamp(3) not null, unique(session_id,member_id,action_id), unique(session_id,receipt_id))");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/TopicRouteSessionMapper.xml"));
        table = new SqlSessionTemplate(factory.getObject()).getMapper(TopicRouteSessionMapper.class);
        TopicRouteSessionMapper watched = mock(TopicRouteSessionMapper.class, AdditionalAnswers.delegatesTo(table));
        doAnswer(call -> {
            Runnable first = otherPhone;
            otherPhone = null;
            if (first != null) first.run();
            return table.insertAction(call.getArgument(0));
        }).when(watched).insertAction(any(TopicRouteAction.class));

        runtime = new TopicRouteRuntimeServiceImpl(watched, topics, nodes, mock(CmsMemberTemplateMapper.class),
                progress, activities, tickets, mock(PlayerActivityRoleMapper.class), null,
                () -> 12345L, dice::pop, wallClock, RouteReachabilityProvider.UNKNOWN);
        ReflectionTestUtils.setField(runtime, "sysConfigService", config);
        ReflectionTestUtils.setField(runtime, "gameSessionRuntimeService", teams);
        ReflectionTestUtils.setField(runtime, "playEncounterService", mock(IPlayEncounterService.class));
        CmsTopicChapter chapter = new CmsTopicChapter();
        chapter.setId(701L); chapter.setTopicId(TOPIC); chapter.setSortId(1L); chapter.setName("第一章");
        CmsTopicChapterMapper chapters = mock(CmsTopicChapterMapper.class);
        when(chapters.selectCmsTopicChapterList(any(CmsTopicChapter.class))).thenReturn(Collections.singletonList(chapter));
        ReflectionTestUtils.setField(runtime, "cmsTopicChapterMapper", chapters);

        List<CmsTopicNode> stations = new ArrayList<>();
        for (int i = 0; i < STOPS.length; i++) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId(STOPS[i]); node.setTopicId(TOPIC); node.setSortId(i + 1L); node.setStatus(1L);
            node.setName("第" + (i + 1) + "处"); node.setChapterId(701L);
            stations.add(node);
        }
        when(nodes.selectCmsTopicNodeList(any(CmsTopicNode.class))).thenReturn(stations);
        topic.setId(TOPIC); topic.setConfigVersion(3L); topic.setPublishedConfigVersion(3L);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        bought = new ArrayList<>();
        Map<Long, CmsRegistration> byId = new HashMap<>();
        for (long member : new long[]{ME, OTHER}) {
            CmsRegistration pass = new CmsRegistration();
            pass.setId(9_000_000L + member); pass.setMemberId(member); pass.setOwnerType(1L); pass.setOwnerId(TOPIC);
            pass.setRegistrationStatus(2); pass.setPaymentStatus(0); pass.setPurchaseKind(2);
            bought.add(pass);
            byId.put(pass.getId(), pass);
        }
        when(tickets.selectCmsRegistrationByIdForUpdate(anyLong())).thenAnswer(call -> byId.get(call.<Long>getArgument(0)));
        when(tickets.selectCmsRegistrationList(any(CmsRegistration.class))).thenAnswer(call -> {
            CmsRegistration probe = call.getArgument(0);
            List<CmsRegistration> own = new ArrayList<>();
            for (CmsRegistration one : bought) if (one.getMemberId().equals(probe.getMemberId())) own.add(one);
            return own;
        });
        publish("BRANCH_GRAPH", dice(STORY));
    }

    // ---- 没有骰子的主题 ----

    @Test
    void topicWithoutDiceGetsNothingNew() throws Exception {
        publish("BRANCH_GRAPH", null);
        assertEquals("{\"v\":1,\"enabled\":false}", state().toString());
        refused("DR_OFF", 409, () -> act("start"));
        assertEquals(0, count("topic_route_session"));

        runtime.state(ME, TOPIC, null);
        String before = row().getStateJson();
        assertFalse(before.contains("diceRun"));
        assertEquals("{\"v\":1,\"enabled\":false}", state().toString());
        for (String op : new String[]{"start", "roll", "deed", "nonsense"}) refused("DR_OFF", 409, () -> act(op, "at", "end", "stop", 1));
        assertEquals(before, row().getStateJson());
        assertEquals(0, row().getVersion());
        assertEquals(0, count("topic_route_action"));
    }

    @Test
    void emptyDiceStateIsNotWrittenAndCopiesAreIndependent() throws Exception {
        TopicRouteEngine.State old = new TopicRouteEngine.State();
        String bytes = JSON.writeValueAsString(old);
        assertFalse(bytes.contains("diceRun"));
        old.setDiceRun(JSON.createObjectNode());
        assertEquals(bytes, JSON.writeValueAsString(old));
        old.setDiceRun(JSON.createObjectNode().put("pet", "peng"));
        TopicRouteEngine.State copy = old.copy();
        assertNotSame(old.getDiceRun(), copy.getDiceRun());
        assertEquals(old.getDiceRun(), JSON.readValue(JSON.writeValueAsString(copy), TopicRouteEngine.State.class).getDiceRun());
    }

    // ---- 开局 ----

    @Test
    void lookingBeforeTheStartNeverCreatesARun() {
        JsonNode view = runtime.diceRunState(ME, TOPIC, null, null, "douya");
        assertEquals("START", view.path("phase").asText());
        assertTrue(view.get("sessionId").isNull());
        assertEquals(0, view.path("stateVersion").asInt());
        assertEquals("{\"now\":1,\"over\":false,\"nodeId\":\"50\",\"chapterId\":\"701\"}", view.path("road").toString());
        assertEquals("豆芽，摇骰子", view.path("say").path("lead").asText());
        assertEquals(0, count("topic_route_session"));
        refused("DR_NOT_YOURS", 404, () -> act("points", "hp", 5, "sta", 8, "luck", 1));
    }

    /** 开局以前就说有没有线索:没有就不演递纸条。字本身照旧赢了才给。 */
    @Test
    void theStartSaysWhetherThereIsAClueToWin() throws Exception {
        JsonNode before = state();
        assertEquals("START", before.path("phase").asText());
        assertTrue(before.get("hasClue").asBoolean());
        assertTrue(before.get("clue").isNull());
        JsonNode won = started(14);
        assertTrue(won.get("hasClue").asBoolean());
        assertEquals("压着半张船票。", won.path("clue").asText());

        old(dice(STORY).replace("'clue':'压着半张船票。',", ""));
        JsonNode none = runtime.diceRunState(OTHER, TOPIC, null, null, null);
        assertEquals("START", none.path("phase").asText());
        assertTrue(none.get("hasClue").isBoolean() && !none.get("hasClue").asBoolean());
    }

    @Test
    void startCreatesTheRunOnceAndNeverThrowsAgain() {
        roll(14, 3);
        JsonNode first = act("start", "pet", "gudu");
        assertEquals(14, first.path("start").path("n").asInt());
        assertEquals("gudu", first.path("pet").asText());
        assertEquals(1, first.path("stateVersion").asInt());
        assertEquals(String.valueOf(row().getId()), first.path("sessionId").asText());
        assertEquals(first, act("start", "pet", "mian"));
        assertEquals(1, dice.size());
        assertEquals(1, count("topic_route_session"));
        assertEquals("[\"50\",\"40\",\"30\",\"20\",\"10\"]", run().path("order").toString());
        assertEquals("dr:start", jdbc.queryForObject("select action_id from topic_route_action", String.class));
        assertEquals(first, state());
    }

    /** 宠物聊天认的那一只:本人、正走着、开局定下的;别人的、没开局的、走完的、急停的都没有。 */
    @Test
    void theChattingPetIsTheOneThisRunStartedWith() {
        assertNull(runtime.diceRunPet(ME, TOPIC));
        roll(14);
        act("start", "pet", "gudu");
        assertEquals("gudu", runtime.diceRunPet(ME, TOPIC));
        assertNull(runtime.diceRunPet(OTHER, TOPIC));
        assertNull(runtime.diceRunPet(ME, TOPIC + 1));
        assertNull(runtime.diceRunPet(null, TOPIC));
        when(config.selectConfigByKey(DiceRunHints.BYPASS_KEY)).thenReturn("true");
        assertNull(runtime.diceRunPet(ME, TOPIC));
        when(config.selectConfigByKey(DiceRunHints.BYPASS_KEY)).thenReturn(null);
        jdbc.update("update topic_route_session set activity_id=55");
        assertEquals("gudu", runtime.diceRunPet(ME, TOPIC), "活动里的局也算");
        jdbc.update("update topic_route_session set status=1");
        assertNull(runtime.diceRunPet(ME, TOPIC));
    }

    @Test
    void linearTopicWithOnlyDiceAlsoGetsARun() throws Exception {
        publish("LINEAR", dice(STORY));
        JsonNode view = started(14);
        assertEquals("[\"50\",\"40\",\"30\",\"20\",\"10\"]", run().path("order").toString());
        assertEquals(1, view.path("road").path("now").asInt());
        assertEquals(TopicRouteSession.STATUS_RUNNING, row().getStatus());
    }

    /** 直线主题要不要建局:开了掷骰才多建,没开的和以前一样没有局。 */
    @Test
    void onlyDiceMakesAPlainLinearTopicKeepARun() throws Exception {
        publish("LINEAR", null);
        assertNull(runtime.state(ME, TOPIC, null).getSessionId());
        assertEquals(0, count("topic_route_session"));

        publish("LINEAR", dice(STORY));
        assertEquals(runtime.state(ME, TOPIC, null).getSessionId(), row().getId());
        assertEquals("START", state().path("phase").asText());

        // 还没有发布快照的老主题看它自己的规则
        topic.setPublishedRouteGraphJson(null);
        assertNull(runtime.state(OTHER, TOPIC, null).getSessionId());
        topic.setJourneyRulesJson(rules(dice(STORY)));
        assertNotNull(runtime.state(OTHER, TOPIC, null).getSessionId());
    }

    /** 发布过、却没有发布快照的直线老主题:规则写进主题就能掷,站序是开局那一刻的;到站规则和战报读的那份不多出来。 */
    @Test
    void anOldLinearTopicWithoutAPublishedSnapshotCanRoll() throws Exception {
        old(null);
        assertEquals("{\"v\":1,\"enabled\":false}", state().toString());
        old(dice(STORY));
        JsonNode before = state();
        assertEquals("START", before.path("phase").asText());
        assertEquals(1, before.path("road").path("now").asInt());
        assertEquals(0, count("topic_route_session"), "只是看看,不建局");

        started(14);
        assertEquals("[\"50\",\"40\",\"30\",\"20\",\"10\"]", run().path("order").toString());
        assertFalse(JSON.readTree(row().getConfigSnapshotJson()).has("routeStations"));
        String frozen = row().getConfigSnapshotJson();

        old(null);
        assertTrue(state().path("enabled").asBoolean(), "退回以后,已经开的局照样掷完");
        assertEquals(frozen, row().getConfigSnapshotJson());
        runtime.state(OTHER, TOPIC, null);
        assertFalse(runtime.diceRunState(OTHER, TOPIC, null, null, null).path("enabled").asBoolean());
    }

    /** 开着的老局不受影响;没发布过的草稿、走了一半的人也都不掷。 */
    @Test
    void turningDiceOnInAnOldTopicLeavesEveryoneElseAlone() throws Exception {
        topic.setJourneyStoryJson("{\"schemaVersion\":1,\"ending\":{\"endings\":[{\"code\":\"FOUND\",\"title\":\"物归原主\",\"summary\":\"有了下落。\",\"fallback\":true}]}}");
        old(null);
        runtime.state(ME, TOPIC, null);
        assertEquals(1, count("topic_route_session"));
        old(dice(STORY));
        assertFalse(state().path("enabled").asBoolean(), "开掷骰以前就在走的局照老样子");

        topic.setPublishedConfigVersion(null);
        assertFalse(runtime.diceRunState(OTHER, TOPIC, null, null, null).path("enabled").asBoolean(), "草稿没发布过");
        topic.setPublishedConfigVersion(3L);
        PlayerNodeProgress done = new PlayerNodeProgress();
        done.setMemberId(OTHER); done.setTopicId(TOPIC); done.setNodeId(50L); done.setStatus(1);
        when(progress.selectPlayerNodeProgressList(any())).thenReturn(List.of(done));
        assertFalse(runtime.diceRunState(OTHER, TOPIC, null, null, null).path("enabled").asBoolean());
        runtime.state(OTHER, TOPIC, null);
        assertFalse(runtime.diceRunState(OTHER, TOPIC, null, null, null).path("enabled").asBoolean());
    }

    @Test
    void someoneHalfwayBeforeDiceWasTurnedOnFinishesTheOldWay() throws Exception {
        PlayerNodeProgress done = new PlayerNodeProgress();
        done.setMemberId(ME); done.setTopicId(TOPIC); done.setNodeId(50L); done.setStatus(1);
        when(progress.selectPlayerNodeProgressList(any())).thenReturn(List.of(done));
        publish("LINEAR", dice(STORY));
        assertFalse(state().path("enabled").asBoolean());
        refused("DR_OFF", 409, () -> act("start"));
        runtime.state(ME, TOPIC, null);
        assertFalse(row().getConfigSnapshotJson().contains("diceRun"));
        assertFalse(state().path("enabled").asBoolean());
    }

    @Test
    void theRunKeepsTheRulesItStartedWith() throws Exception {
        started(14);
        publish("BRANCH_GRAPH", null);
        assertTrue(state().path("enabled").asBoolean());

        runtime.state(OTHER, TOPIC, null);
        publish("BRANCH_GRAPH", dice(STORY));
        assertFalse(runtime.diceRunState(OTHER, TOPIC, null, null, null).path("enabled").asBoolean(), "开掷骰以前就在走的局照老样子");
    }

    // ---- 站号和走完 ----

    @Test
    void stopNumbersFollowTheAuthorAndBypassingTheDiceStopIsFine() {
        started(14);
        walk("SHORT");
        JsonNode view = state();
        assertEquals(3, view.path("road").path("now").asInt());
        assertEquals("", view.path("canRoll").asText());
        // 作者把前面的站都删了,号不变
        when(nodes.selectCmsTopicNodeList(any(CmsTopicNode.class))).thenReturn(Collections.emptyList());
        assertEquals(3, state().path("road").path("now").asInt());
        walk("RIGHT");
        walk("COMPLETED");
        view = state();
        assertEquals("{\"now\":0,\"over\":true,\"nodeId\":\"10\",\"chapterId\":\"701\"}", view.path("road").toString());
        assertEquals("end", view.path("canRoll").asText());
        assertTrue(view.get("mid").isNull());
    }

    @Test
    void eitherTerminalEndsTheRoad() {
        started(14);
        walk("SHORT");
        assertEquals("", state().path("canRoll").asText());
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("end", state().path("canRoll").asText());
        assertEquals("20", state().path("road").path("nodeId").asText());
    }

    @Test
    void aStopThatIsNotInTheOrderAsksForAnUpdate() {
        started(14);
        jdbc.update("update topic_route_session set state_json=replace(state_json,'\"currentNodeId\":50','\"currentNodeId\":999')");
        refused("DR_NEED_UPDATE", 409, this::state);
    }

    @Test
    void lastRollWorksAfterTheRunIsCompletedAndChangesNothingElse() {
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        TopicRouteSession before = row();
        assertEquals(TopicRouteSession.STATUS_COMPLETED, before.getStatus());
        bought.clear(); // 票退了、过期了,不挡结尾
        roll(20, 1);
        JsonNode view = act("roll", "at", "end");
        assertEquals("DONE", view.path("phase").asText());
        assertEquals("whole", view.path("ending").path("version").asText());
        assertEquals("[\"阿蓬把灯留着。\"]", view.path("ending").path("lines").toString());
        assertTrue(view.path("card").path("serial").asText().matches("[0-9]{6}"));
        assertTrue(view.path("card").path("completedAt").asText().matches("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}"));
        assertEquals(view, act("roll", "at", "end"));
        assertEquals(1, dice.size());
        TopicRouteSession after = row();
        assertEquals(TopicRouteSession.STATUS_COMPLETED, after.getStatus());
        assertEquals(before.getCompletedAt(), after.getCompletedAt());
        assertEquals(before.getVersion() + 1, after.getVersion());
    }

    @Test
    void theOtherEndingComesFromTheEndingCode() {
        roll(1);
        act("start");
        act("points", "hp", 2, "sta", 3, "luck", 1); // 体力够走到终点,不会先归零
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        roll(5);
        JsonNode asked = act("roll", "at", "end");
        assertEquals("ASK", asked.path("phase").asText());
        assertTrue(asked.get("ending").isNull());
        JsonNode plain = act("accept", "at", "end");
        assertEquals("{\"version\":\"regret\",\"endingId\":null,\"replace\":false,\"lines\":[\"灯灭了。\"]}", plain.path("ending").toString());
        assertFalse(plain.toString().contains("把灯留着"));

        change(state -> state.getThemeRuntime().putObject("result").put("endingId", "e1"));
        assertEquals("{\"version\":\"regret\",\"endingId\":\"e1\",\"replace\":true,\"lines\":[\"车开走了。\"]}", state().path("ending").toString());
    }

    @Test
    void aPassedRollIsTheWholeEndingEvenWhenTheAuthorWroteNothingForIt() {
        publish("BRANCH_GRAPH", dice(STORY).replace("'win':['{pet}把灯留着。'],", ""));
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        roll(20);
        assertEquals("{\"version\":\"whole\",\"endingId\":null,\"replace\":false,\"lines\":[]}", act("roll", "at", "end").path("ending").toString());
    }

    @Test
    void aRunThatWalkedBeforeTheFirstRollIsNeverAskedToRoll() {
        started(14);
        change(state -> {
            state.getDiceRun().removeAll();
            state.getCompletedNodeIds().add(state.getCurrentNodeId());
        });
        String before = row().getStateJson();
        assertEquals("{\"v\":1,\"enabled\":false}", state().toString());
        refused("DR_OFF", 409, () -> act("start"));
        assertEquals(before, row().getStateJson());
    }

    // ---- 路上和支线 ----

    @Test
    void storySideGoesOneStepAtATimeAndHidesWhereItLeads() {
        started(14);
        walk("LONG");
        walk("COMPLETED");
        assertEquals("mid", state().path("canRoll").asText());
        roll(20);
        JsonNode side = act("roll", "at", "mid").path("side");
        assertEquals("[\"纸条是写给阿蓬的。\"]", side.path("lines").toString());
        assertEquals("{\"kind\":\"story\",\"kit\":\"branch\",\"config\":{\"enabled\":true,\"steps\":[{\"id\":\"s1\",\"title\":\"纸条上的规矩\","
                + "\"body\":\"第三样叫墨点盖住了。阿蓬抬头看着你。\",\"terminal\":false,\"options\":[{\"id\":\"a\",\"label\":\"在墨点旁边写上「阿蓬」\"},"
                + "{\"id\":\"b\",\"label\":\"蹲下来问它\"}]}]}}", side.path("question").toString());
        assertTrue(side.get("gift").isNull());

        refused("DR_BAD_REQUEST", 400, () -> act("side", "seq", 0, "payload", "{\"optionId\":\"c\"}"));
        JsonNode one = act("side", "seq", 0, "payload", "{\"optionId\":\"a\"}");
        assertEquals("s2", one.path("side").path("question").path("config").path("steps").path(0).path("id").asText());
        assertFalse(one.path("side").path("done").asBoolean());
        assertTrue(one.path("side").get("reply").isNull());
        assertEquals(one, act("side", "seq", 0, "payload", "{\"optionId\":\"b\"}"), "重发不多走一步");
        JsonNode two = act("side", "seq", 1, "payload", "{\"optionId\":\"c\"}");
        assertTrue(two.path("side").path("done").asBoolean());
        assertEquals("阿蓬坐得端端正正。", two.path("side").path("reply").asText());
        assertEquals("登记簿上添了一行：阿蓬。", two.path("side").path("gift").asText());
        assertEquals("[{\"stop\":0,\"text\":\"在墨点旁边写上「阿蓬」\",\"after\":[\"它把纸条看了三遍。\"]},"
                + "{\"stop\":0,\"text\":\"等它看完\",\"after\":[\"阿蓬坐得端端正正。\"]}]", two.path("echo").toString());
        assertFalse(two.has("picks"), "怎么记的不下发");
        assertEquals(one.path("stat"), two.path("stat"), "剧情选择没有对错,不扣也不给");
    }

    @Test
    void gradedSideUsesTheExistingJudgeAndNeverShowsTheAnswer() throws Exception {
        publish("BRANCH_GRAPH", dice(PICK));
        JsonNode before = side();
        assertFalse(before.path("side").toString().contains("correct"));
        assertFalse(before.path("side").toString().contains("登记簿是空的"));
        JsonNode wrong = act("side", "seq", 0, "payload", "{\"optionId\":\"b\"}");
        assertEquals("再翻一页。", wrong.path("side").path("reply").asText());
        assertEquals(before.path("stat").path("hp").asInt() - 1, wrong.path("stat").path("hp").asInt());
        assertEquals(wrong, act("side", "seq", 0, "payload", "{\"optionId\":\"b\"}"), "重发不多扣");
        refused("DR_BAD_REQUEST", 400, () -> act("side", "seq", 1, "payload", "{\"optionId\":\"zz\"}"));
        JsonNode right = act("side", "seq", 1, "payload", "{\"optionId\":\"a\"}");
        assertTrue(right.path("side").path("done").asBoolean());
        assertEquals("登记簿是空的。", right.path("side").path("reply").asText());
        assertEquals(wrong.path("stat"), right.path("stat"), "第二次才对,不给幸运");
    }

    @Test
    void spellingSideLooksLikeTheOneOnTheMainRoad() throws Exception {
        publish("BRANCH_GRAPH", dice(SPELL));
        JsonNode question = side().path("side").path("question");
        assertEquals("录音里说了什么？", question.path("q").asText());
        JsonNode config = question.path("config");
        assertEquals("pool", config.path("inputMode").asText());
        assertEquals(5, config.path("pool").size());
        for (JsonNode slot : config.path("slots")) {
            assertTrue(slot.path("stub").path("d").size() > 0, "支线也有露在缺口外面的那几笔");
            ((com.fasterxml.jackson.databind.node.ObjectNode) slot).remove("stub");
        }
        assertEquals("[{\"i\":0,\"kind\":\"BLANK\"},{\"i\":1,\"kind\":\"BLANK\"},{\"i\":2,\"kind\":\"BLANK\"}]", config.path("slots").toString());
        assertFalse(question.toString().contains("等她来"));
        assertFalse(question.toString().contains("听见了"));
        assertEquals("再听一遍。", act("side", "seq", 0, "payload", "{\"input\":\"等来她\"}").path("side").path("reply").asText());
        JsonNode right = act("side", "seq", 1, "payload", "{\"input\":\"等她来\"}").path("side");
        assertTrue(right.path("done").asBoolean());
        assertEquals("听见了。", right.path("reply").asText());
    }

    /** 字序跟着这一局走:同一局怎么重进都一样,换一局就不一样,字一个不多一个不少。 */
    @Test
    void spellingPoolIsShuffledByTheSeedOfTheRun() throws Exception {
        publish("BRANCH_GRAPH", dice(SPELL));
        String mine = side().path("side").path("question").path("config").path("pool").toString();
        assertEquals(mine, state().path("side").path("question").path("config").path("pool").toString());
        java.util.Set<String> orders = new java.util.HashSet<>();
        for (long seed = 1; seed <= 8; seed++) {
            jdbc.update("update topic_route_session set seed=? where id=?", seed, row().getId());
            JsonNode pool = state().path("side").path("question").path("config").path("pool");
            java.util.Set<String> chars = new java.util.HashSet<>();
            for (JsonNode one : pool) chars.add(one.asText());
            assertEquals(java.util.Set.of("等", "她", "来", "走", "别"), chars);
            orders.add(pool.toString());
        }
        assertTrue(orders.size() > 1, "八局的字序都一样: " + orders);
    }

    @Test
    void stepwiseCheckIsRegisteredOncePerStep() throws Exception {
        publish("BRANCH_GRAPH", dice(MATCH));
        JsonNode before = side();
        JsonNode wrong = act("check", "stop", 0, "seq", 0, "payload", "{\"pair\":[\"a\",\"2\"]}");
        assertEquals("wrong", wrong.path("judge").path("result").asText());
        assertEquals(before.path("stat").path("hp").asInt() - 1, wrong.path("stat").path("hp").asInt());
        assertEquals(wrong, act("check", "stop", 0, "seq", 0, "payload", "{\"pair\":[\"a\",\"2\"]}"));
        assertEquals("step", act("check", "stop", 0, "seq", 1, "payload", "{\"pair\":[\"a\",\"1\"]}").path("judge").path("result").asText());
        assertEquals(1, jdbc.queryForObject("select count(*) from topic_route_action where action_id='dr:check:0:1'", Integer.class));
    }

    @Test
    void sideSaysTheAuthorsWordsAndCountsAnEmptyCategory() throws Exception {
        publish("BRANCH_GRAPH", dice(MATCH.replace("'kit'", "'no':'{pet}摇摇头。','kit'")));
        side();
        assertEquals("阿蓬摇摇头。", act("check", "stop", 0, "seq", 0, "payload", "{\"pair\":[\"a\",\"2\"]}").path("judge").path("text").asText());
        assertEquals("阿蓬摇摇头。", state().path("judges").path("0").path("text").asText());
        assertFalse(act("check", "stop", 0, "seq", 1, "payload", "{\"pair\":[\"a\",\"1\"]}").path("judge").has("text"));
    }

    @Test
    void aSideWhoseFirstCategoryIsEmptyCanBeFinishedAfterComingBack() throws Exception {
        publish("BRANCH_GRAPH", dice("{'kind':'sorting','kit':'classify','config':{'enabled':true,'prompt':'哪些是失物','items':["
                + "{'id':'a','label':'伞'},{'id':'b','label':'票'}],'bins':[{'id':'x','label':'没人认领'},{'id':'y','label':'有人认领'},"
                + "{'id':'z','label':'不收'}],'answer':{'a':'y','b':'z'}}}"));
        side();
        act("check", "stop", 0, "seq", 0, "payload", "{\"cat\":\"x\",\"rows\":[\"a\",\"b\"],\"in\":[]}");
        assertEquals("{\"placement\":{},\"rounds\":1}", state().path("judges").path("0").path("done").toString());
        JsonNode judge = act("check", "stop", 0, "seq", 1, "payload", "{\"cat\":\"y\",\"rows\":[\"a\",\"b\"],\"in\":[\"a\"]}").path("judge");
        assertEquals("solved", judge.path("result").asText());
        assertEquals("{\"placement\":{\"a\":\"y\",\"b\":\"z\"},\"rounds\":3}", judge.path("done").toString());
    }

    @Test
    void theEndLineIsLeftOutWhenTheAuthorWroteNone() throws Exception {
        assertEquals("", state().path("say").path("end").asText("没有"));
        publish("BRANCH_GRAPH", dice(STORY).replace("'sayEnd':'结尾这句',", ""));
        assertFalse(state().path("say").has("end"));
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("end", state().path("canRoll").asText());
        assertFalse(state().path("say").has("end"), "轮到了也不替他编");
    }

    @Test
    void theParagraphIsHandedOutOnlyWhenWritten() throws Exception {
        assertFalse(state().path("place").has("afterPara"));
        publish("BRANCH_GRAPH", dice(STORY).replace("'afterStop':2,", "'afterStop':2,'afterKey':'p1','afterPara':2,"));
        assertEquals(2, state().path("place").path("afterPara").asInt());
    }

    /** 开场章里有站:没走完它以前,该去的是开场那一站,不是路线图的起点。 */
    @Test
    void theOpeningStationComesBeforeTheStartOfTheMap() throws Exception {
        CmsTopicChapter opening = new CmsTopicChapter();
        opening.setId(700L); opening.setTopicId(TOPIC); opening.setSortId(0L); opening.setName("序章");
        opening.setBlocksJson("[{\"type\":\"node\",\"nodeId\":40}]");
        CmsTopicChapter first = new CmsTopicChapter();
        first.setId(701L); first.setTopicId(TOPIC); first.setSortId(1L); first.setName("第一章");
        CmsTopicChapterMapper chapters = mock(CmsTopicChapterMapper.class);
        when(chapters.selectCmsTopicChapterList(any(CmsTopicChapter.class))).thenReturn(List.of(opening, first));
        ReflectionTestUtils.setField(runtime, "cmsTopicChapterMapper", chapters);
        topic.setJourneyStoryJson("{\"schemaVersion\":1,\"openingChapterId\":700}");
        publish("BRANCH_GRAPH", dice(STORY));
        int stop = state().path("road").path("now").asInt();
        assertEquals("40", state().path("road").path("nodeId").asText(), "开局以前就指着开场那一站");

        started(14);
        assertEquals("40", state().path("road").path("nodeId").asText());
        assertEquals(stop, state().path("road").path("now").asInt());
        ObjectNode snapshot = (ObjectNode) JSON.readTree(row().getConfigSnapshotJson());
        ObjectNode block = ((ObjectNode) snapshot.get("nodeConfigs")).putObject("40");
        block.set("match", JSON.readTree(MATCH.replace('\'', '"')).get("config"));
        block.putArray("hintLadder").addObject().put("level", 1).put("type", "TEXT").put("text", "看看伞柄。");
        jdbc.update("update topic_route_session set config_snapshot_json=? where id=?", snapshot.toString(), row().getId());

        assertEquals("step", act("check", "stop", stop, "seq", 0, "payload", "{\"pair\":[\"a\",\"1\"]}").path("judge").path("result").asText());
        assertEquals(1, act("hint", "stop", stop, "seq", 0).path("swaps").asInt());
        act("deed", "stop", stop);
        int start = 3 - stop;
        refused("DR_ORDER", 409, () -> act("check", "stop", start, "seq", 0, "payload", "{\"pair\":[\"a\",\"1\"]}"));

        change(now -> now.getCompletedNodeIds().add(40L));
        assertEquals("50", state().path("road").path("nodeId").asText(), "开场走完,才轮到路线图的起点");
        change(now -> { now.getCompletedNodeIds().clear(); now.getTags().add("sys.opening.done"); });
        assertEquals("50", state().path("road").path("nodeId").asText());
    }

    /** 支线的提示:看一条给一条,没看的不下发;和幸运换的提示序号都从 0 数,登记时不能撞。 */
    @Test
    void sideHintsComeOneAtATimeForFree() throws Exception {
        publish("BRANCH_GRAPH", dice(PICK.substring(0, PICK.length() - 1) + ",'hints':['{pet}见过她。','登记簿第一页。']}"));
        JsonNode before = side();
        assertEquals("[]", before.path("side").path("hints").toString());
        assertEquals(2, before.path("side").path("hintLeft").asInt());
        assertFalse(before.toString().contains("登记簿第一页"));
        JsonNode one = act("hint", "stop", 0, "seq", 0);
        assertEquals("[\"阿蓬见过她。\"]", one.path("side").path("hints").toString());
        assertEquals(1, one.path("side").path("hintLeft").asInt());
        assertFalse(one.toString().contains("登记簿第一页"));
        assertEquals(before.path("stat"), one.path("stat"));
        assertEquals(0, one.path("swaps").asInt());
        assertEquals(one, act("hint", "stop", 0, "seq", 0), "重发不多给");
        assertEquals(0, act("hint", "stop", 0, "seq", 1).path("side").path("hintLeft").asInt());
        refused("DR_ORDER", 409, () -> act("hint", "stop", 0, "seq", 2));
        assertEquals(1, jdbc.queryForObject("select count(*) from topic_route_action where action_id='dr:hint:side:0'", Integer.class));
    }

    /** 宠物模式:只给现在这一站,哪一句有东西不说;问到才给,只给一次,用掉照样登记。 */
    @Test
    void petLegHidesTheGiftUntilItIsAskedFor() throws Exception {
        String config = dice(STORY);
        publish("BRANCH_GRAPH", config.substring(0, config.length() - 1) + ",'petPaper':'card','petStops':{"
                + "'1':{'thing':'gate','play':'ask','ask':{'open':'{pet}，敲敲看？','items':[{'q':'谁在里面','say':'不知道。'},"
                + "{'q':'这是什么','say':'给你的。','give':{'id':'cake','name':'{pet}的糕','stat':'sta','d':2}}]}},'2':{'thing':'mailbox'}}}");
        JsonNode before = started(14);
        assertEquals("{\"stop\":1,\"thing\":\"gate\",\"play\":\"ask\",\"ask\":{\"open\":\"阿蓬，敲敲看？\",\"items\":["
                + "{\"q\":\"谁在里面\",\"say\":\"不知道。\"},{\"q\":\"这是什么\",\"say\":\"给你的。\"}]},\"paper\":\"card\"}", before.path("leg").toString());
        assertFalse(before.toString().contains("cake"));
        assertEquals(before, act("ask", "stop", 1, "i", 0), "没带东西的那句什么都不变");
        refused("DR_BAD_REQUEST", 400, () -> act("ask", "stop", 1, "i", 2));
        refused("DR_BAD_REQUEST", 400, () -> act("ask", "stop", 2, "i", 0));
        JsonNode given = act("ask", "stop", 1, "i", 1);
        assertEquals("[{\"stop\":1,\"from\":\"ask\",\"stat\":\"sta\",\"d\":2,\"id\":\"cake\",\"name\":\"阿蓬的糕\",\"in\":\"bag\"}]", given.path("items").toString());
        assertEquals(given, act("ask", "stop", 1, "i", 1), "再问不再给");
        refused("DR_ORDER", 409, () -> act("item", "do", "drop", "stop", 0));
        refused("DR_BAD_REQUEST", 400, () -> act("item", "do", "drop", "stop", 1, "from", "side"));
        JsonNode dropped = act("item", "do", "drop", "stop", 1, "from", "ask");
        assertEquals("[]", dropped.path("items").toString());
        assertEquals(dropped, act("ask", "stop", 1, "i", 1), "丢掉以后也不再给");
        assertEquals("[]", state().path("made").toString());
        act("deed", "stop", 1);
        walk("LONG");
        assertEquals("{\"stop\":2,\"thing\":\"mailbox\",\"paper\":\"card\"}", state().path("leg").toString());
        assertEquals("[{\"stop\":1,\"thing\":\"gate\"}]", state().path("made").toString(), "走过去了还记得");
        refused("DR_BAD_REQUEST", 400, () -> act("deed", "stop", 2));
    }

    @Test
    void theBallGivesOnePointATimeAndNeverTooSoon() {
        JsonNode before = started(14);
        assertEquals("{\"hits\":60,\"n\":1,\"wait\":12}", before.path("healTo").path("ball").toString());
        int hp = before.path("stat").path("hp").asInt();
        JsonNode once = act("heal", "what", "hp", "seq", 0, "ball", 1);
        assertEquals(hp + 1, once.path("stat").path("hp").asInt(), "没归零也能补，只补一点");
        assertEquals(once, act("heal", "what", "hp", "seq", 0, "ball", 1), "重复交不多补");
        String stored = row().getStateJson();
        ahead = 11_000;
        refused("DR_TOO_SOON", 409, () -> act("heal", "what", "sta", "seq", 0, "ball", 1));
        assertEquals(stored, row().getStateJson());
        refused("DR_BAD_REQUEST", 400, () -> act("heal", "what", "all", "seq", 1, "ball", 1));
        ahead = 12_500;
        JsonNode sta = act("heal", "what", "sta", "seq", 0, "ball", 1);
        assertEquals(before.path("stat").path("sta").asInt() + 1, sta.path("stat").path("sta").asInt());
        ahead = 60_000;
        assertEquals(5, once.path("stat").path("hp").asInt());
        refused("DR_ORDER", 409, () -> act("heal", "what", "hp", "seq", 1, "ball", 1)); // 到上限了
        refused("DR_ORDER", 409, () -> act("heal", "what", "hp", "seq", 1)); // 旧版:没归零照旧不收
    }

    @Test
    void luckLiftsTheDieAndCountsAgainAfterARethrow() {
        roll(14);
        act("start");
        act("points", "hp", 4, "sta", 5, "luck", 5);
        walk("LONG");
        walk("COMPLETED");
        roll(7);
        JsonNode first = act("roll", "at", "mid");
        assertEquals(13, first.path("mid").path("total").asInt());
        assertTrue(first.path("mid").path("canNudge").asBoolean());
        refused("DR_BAD_REQUEST", 400, () -> act("nudge", "at", "mid"));
        JsonNode once = act("nudge", "at", "mid", "seq", 0);
        assertEquals(once, act("nudge", "at", "mid", "seq", 0), "连点只算一次");
        assertEquals(4, once.path("stat").path("luck").asInt());
        roll(8);
        assertEquals(0, act("reroll", "at", "mid", "seq", 0).path("mid").path("nudges").asInt());
        // 新的一颗又从 0 数,不能当成前面那次的重发
        JsonNode again = act("nudge", "at", "mid", "seq", 0);
        assertEquals(15, again.path("mid").path("total").asInt());
        assertEquals(3, again.path("stat").path("luck").asInt());
        JsonNode won = act("nudge", "at", "mid", "seq", 1);
        assertTrue(won.path("mid").path("ok").asBoolean() && won.path("side").isObject());
        assertEquals(won, state());
        refused("DR_SETTLED", 409, () -> act("nudge", "at", "mid", "seq", 2));
        assertEquals(3, jdbc.queryForObject("select count(*) from topic_route_action where action_id like 'dr:nudge:%'", Integer.class));
    }

    @Test
    void aStopIsTouchedOnceAndTwoPhonesGetTheSameThing() {
        JsonNode before = started(14);
        assertTrue(before.path("canTouch").asBoolean());
        refused("DR_ORDER", 409, () -> act("touch", "stop", 2));
        refused("DR_BAD_REQUEST", 400, () -> act("touch"));
        roll(1, 4); // 这边先掷到体力,但另一台先登记,摸到小东西
        otherPhone = () -> act("touch", "stop", 1);
        JsonNode mine = act("touch", "stop", 1);
        assertEquals("[{\"stop\":1,\"got\":\"item\",\"id\":\"cake\"}]", mine.path("touched").toString());
        assertEquals(before.path("stat").path("luck").asInt() - 1, mine.path("stat").path("luck").asInt());
        assertEquals(mine, act("touch", "stop", 1));
        assertEquals(mine, state());
        assertFalse(mine.path("canTouch").asBoolean());
        JsonNode used = act("item", "do", "use", "stop", 1, "from", "touch");
        assertEquals("[]", used.path("items").toString());
        assertEquals(before.path("stat").path("sta").asInt() + 2, used.path("stat").path("sta").asInt());
    }

    // ---- 宠物挖到的零件 ----

    private static final String[] STAMP_THEN_NOTHING = {"'1':{'thing':'mailbox','part':'stamp','play':'toss','count':7}", "'2':{'thing':'gate'}", "'3':{'word':'剪刀','part':'coin'}"};

    private void publishParts(String... stops) {
        String config = dice(STORY);
        publish("BRANCH_GRAPH", config.substring(0, config.length() - 1) + ",'petStops':{" + String.join(",", stops) + "}}");
    }

    private int taken() { return jdbc.queryForObject("select count(*) from topic_route_action where action_id like 'dr:take:%'", Integer.class); }

    @Test
    void aPartGoesIntoTheBagOnceAndStaysThere() {
        publishParts(STAMP_THEN_NOTHING);
        JsonNode before = started(14);
        // 名字、图、别的代号都是手机自己写的,一概不看
        JsonNode got = act("take", "stop", 1, "id", "coin", "part", "coin", "name", "金子", "img", "x.png");
        assertEquals("[{\"stop\":1,\"from\":\"part\",\"id\":\"stamp\",\"part\":true,\"in\":\"bag\",\"name\":\"邮票\",\"stat\":null,\"d\":0}]", got.path("items").toString());
        for (String same : new String[]{"stat", "log", "deeds", "gifts", "passes", "tally", "next", "phase", "canRoll", "leg"}) assertEquals(before.path(same), got.path(same), same);
        assertEquals(got, act("take", "stop", 1), "重发回同一份");
        assertEquals(got, state());
        String stored = row().getStateJson();
        for (String what : new String[]{"use", "drop"}) refused("DR_ORDER", 409, () -> act("item", "do", what, "stop", 1, "from", "part"));
        assertEquals(got, act("item", "do", "take", "stop", 1, "from", "part"), "已经在背包里");
        assertEquals(stored, row().getStateJson());
        walk("LONG");
        JsonNode later = state();
        assertEquals(later, act("take", "stop", 1), "走过去了,断网那次重发照样认得");
        assertEquals(1, taken());
    }

    @Test
    void twoPhonesDiggingAtOnceGetOnePart() {
        publishParts(STAMP_THEN_NOTHING);
        started(14);
        JsonNode[] theirs = new JsonNode[1];
        otherPhone = () -> theirs[0] = act("take", "stop", 1);
        JsonNode mine = act("take", "stop", 1);
        assertEquals(theirs[0], mine);
        assertEquals(state(), mine);
        assertEquals(1, mine.path("items").size());
        assertEquals(1, taken());
    }

    @Test
    void aFullBagMakesThePartWait() {
        publishParts(STAMP_THEN_NOTHING);
        started(14);
        change(state -> {
            for (int stop = 11; stop <= 16; stop++) state.getDiceRun().withArray("items").addObject().put("stop", stop).put("id", "cake").put("in", "bag");
        });
        JsonNode got = act("take", "stop", 1);
        assertEquals("{\"stop\":1,\"from\":\"part\",\"id\":\"stamp\",\"part\":true,\"in\":\"wait\",\"name\":\"邮票\",\"stat\":null,\"d\":0,\"pending\":true}", got.path("items").path(6).toString());
        assertEquals(got, act("take", "stop", 1));
        refused("DR_BAG_FULL", 409, () -> act("item", "do", "take", "stop", 1, "from", "part"));
        refused("DR_ORDER", 409, () -> act("item", "do", "drop", "stop", 1, "from", "part"));
        act("item", "do", "drop", "stop", 11);
        JsonNode in = act("item", "do", "take", "stop", 1, "from", "part").path("items").path(5);
        assertEquals("bag", in.path("in").asText());
        assertTrue(in.path("part").asBoolean() && !in.has("pending"));
    }

    @Test
    void aPartIsOnlyForThisStopOfMyOwnOpenRun() {
        publishParts(STAMP_THEN_NOTHING);
        roll(14);
        act("start");
        refused("DR_ORDER", 409, () -> act("take", "stop", 1)); // 还没分点
        act("points", "hp", 4, "sta", 8, "luck", 2);
        long id = row().getId();
        String before = row().getStateJson();
        int version = row().getVersion();
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunAct(OTHER, TOPIC, null, id, "take", args("stop", 1)));
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunAct(OTHER, TOPIC, null, null, "take", args("stop", 1)));
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunAct(ME, TOPIC, 3L, id, "take", args("stop", 1)));
        refused("DR_LOGIN", 401, () -> runtime.diceRunAct(null, TOPIC, null, id, "take", args("stop", 1)));
        refused("DR_ORDER", 409, () -> act("take", "stop", 3)); // 还没走到
        for (Object bad : new Object[]{0, -1, 99, "1", 1.5}) refused("DR_BAD_REQUEST", 400, () -> act("take", "stop", bad));
        refused("DR_BAD_REQUEST", 400, () -> act("take"));
        assertEquals(before, row().getStateJson());
        assertEquals(version, row().getVersion());
        walk("LONG");
        refused("DR_ORDER", 409, () -> act("take", "stop", 1)); // 走过去了,当时没拿
        refused("DR_BAD_REQUEST", 400, () -> act("take", "stop", 2)); // 这一段没配零件
        List<CmsRegistration> all = new ArrayList<>(bought);
        walk("COMPLETED");
        bought.clear();
        refused("DR_ENDED", 409, () -> act("take", "stop", 3)); // 票没了
        bought.addAll(all);
        jdbc.update("update topic_route_session set status=2");
        refused("DR_ENDED", 409, () -> act("take", "stop", 3)); // 作废了
        assertEquals(0, taken());
    }

    @Test
    void theRoadIsOverAndNothingMoreIsDug() {
        publishParts("'3':{'word':'剪刀','part':'coin'}", "'4':{'thing':'gate','part':'key'}", "'5':{'thing':'gate','part':'ring'}");
        started(14);
        walk("SHORT");
        act("take", "stop", 3);
        walk("LEFT");
        walk("COMPLETED");
        assertTrue(state().path("road").path("over").asBoolean());
        String before = row().getStateJson();
        for (int stop = 1; stop <= STOPS.length; stop++) if (stop != 3) { int at = stop; refused("DR_ORDER", 409, () -> act("take", "stop", at)); }
        assertEquals(state(), act("take", "stop", 3), "拿过的那件重发还是同一份");
        assertEquals(before, row().getStateJson());
        roll(3);
        assertEquals("[{\"k\":\"hp\",\"n\":1}", act("roll", "at", "end").path("end").path("bonus").toString().substring(0, 17), "零件不进加成");
    }

    /** 以前开的局:快照里没有宠物模式,状态里没有背包。 */
    @Test
    void anOldRunWithoutAnyOfItIsLeftAlone() {
        JsonNode before = started(14);
        assertFalse(before.has("leg"));
        String stored = row().getStateJson();
        assertFalse(stored.contains("items"));
        refused("DR_BAD_REQUEST", 400, () -> act("take", "stop", 1));
        assertEquals(stored, row().getStateJson());
        assertEquals(before, state());
        change(state -> state.getDiceRun().putArray("items").addObject().put("stop", 1).put("id", "ticket").put("in", "wait"));
        assertEquals("[{\"stop\":1,\"id\":\"ticket\",\"in\":\"wait\",\"name\":\"旧车票\",\"stat\":null,\"d\":0}]", state().path("items").toString(), "老东西的样子不变");
        assertEquals("[]", act("item", "do", "drop", "stop", 1).path("items").toString());
    }

    @Test
    void deedIsPaidOnce() {
        JsonNode before = started(14);
        JsonNode after = act("deed", "stop", 1);
        assertEquals(before.path("stat").path("luck").asInt() + 1, after.path("stat").path("luck").asInt());
        assertEquals("[]", after.path("made").toString(), "没配宠物模式");
        assertEquals(after, act("deed", "stop", 1));
        refused("DR_ORDER", 409, () -> act("deed", "stop", 2));
        refused("DR_BAD_REQUEST", 400, () -> act("deed"));
    }

    @Test
    void nothingIsHintedBeforeItsTime() {
        String[] secrets = {"半张船票", "纸条", "登记簿", "把灯留着", "灯灭了", "车开走了", "路上这句", "结尾这句", "绕了一圈"};
        roll(5);
        String text = act("start").toString() + act("points", "hp", 1, "sta", 4, "luck", 1);
        walk("LONG");
        text += state();
        for (String secret : secrets) assertFalse(text.contains(secret), secret);
        walk("COMPLETED");
        assertEquals("路上这句", state().path("say").path("mid").asText());
        assertEquals("", state().path("say").path("end").asText());
        roll(3);
        act("roll", "at", "mid");
        JsonNode lost = act("accept", "at", "mid");
        assertEquals("阿蓬绕了一圈回来，什么也没找着。", lost.path("miss").asText());
        assertTrue(lost.get("clue").isNull());
        assertTrue(lost.get("side").isNull());
    }

    // ---- 两台手机、别人的局、停掉的局 ----

    @Test
    void theLaterPhoneGetsTheFirstResult() {
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        roll(20, 1); // 这边先掷出来 20,但另一台先登记
        otherPhone = () -> act("roll", "at", "end");
        JsonNode mine = act("roll", "at", "end");
        assertEquals(1, mine.path("end").path("n").asInt());
        assertEquals(state(), mine);
        assertEquals(1, jdbc.queryForObject("select count(*) from topic_route_action where action_id='dr:roll:end'", Integer.class));
    }

    @Test
    void twoDifferentStepsAtOnceAskTheLaterOneToReload() {
        started(14);
        walk("SHORT");
        String[] kept = new String[1];
        otherPhone = () -> kept[0] = act("deed", "stop", 1).toString();
        refused("DR_CONFLICT", 409, () -> act("deed", "stop", 3));
        assertEquals(kept[0], state().toString());
    }

    @Test
    void someoneElsesRunAndAMissingRunLookTheSame() {
        started(14);
        long id = row().getId();
        ServiceException theirs = assertThrows(ServiceException.class, () -> runtime.diceRunState(OTHER, TOPIC, null, id, null));
        ServiceException missing = assertThrows(ServiceException.class, () -> runtime.diceRunState(OTHER, TOPIC, null, 404L, null));
        assertEquals("DR_NOT_YOURS", theirs.getDetailMessage());
        assertEquals(missing.getDetailMessage() + missing.getMessage(), theirs.getDetailMessage() + theirs.getMessage());
        String before = row().getStateJson();
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunAct(OTHER, TOPIC, null, id, "points", args("hp", 5, "sta", 8, "luck", 1)));
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunAct(ME, TOPIC, 3L, id, "deed", args("stop", 1)));
        refused("DR_NOT_YOURS", 404, () -> runtime.diceRunState(ME, TOPIC + 1, null, id, null));
        refused("DR_LOGIN", 401, () -> runtime.diceRunState(null, TOPIC, null, id, null));
        assertEquals(before, row().getStateJson());
    }

    @Test
    void anEndedRunAndALostTicketStopWriting() {
        started(14);
        List<CmsRegistration> all = new ArrayList<>(bought);
        bought.clear();
        refused("DR_ENDED", 409, () -> act("deed", "stop", 1));
        bought.addAll(all);
        jdbc.update("update topic_route_session set status=2");
        refused("DR_ENDED", 409, () -> act("deed", "stop", 1));
        refused("DR_ENDED", 409, this::state);
    }

    @Test
    void theStopSwitchHidesUnfinishedRunsOnly() {
        started(14);
        when(config.selectConfigByKey(DiceRunHints.BYPASS_KEY)).thenReturn("true");
        assertFalse(state().path("enabled").asBoolean());
        refused("DR_OFF", 409, () -> act("deed", "stop", 1));
        when(config.selectConfigByKey(DiceRunHints.BYPASS_KEY)).thenThrow(new IllegalStateException("读不到"));
        assertTrue(state().path("enabled").asBoolean());

        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        roll(20);
        act("roll", "at", "end");
        org.mockito.Mockito.reset(config);
        when(config.selectConfigByKey(DiceRunHints.BYPASS_KEY)).thenReturn("true");
        assertEquals("DONE", state().path("phase").asText());
    }

    @Test
    void teamsDoNotRoll() {
        when(teams.querySharedRouteSnapshot(ME, TOPIC, 3L, null)).thenReturn(JSON.createObjectNode());
        assertEquals("{\"v\":1,\"enabled\":false}", runtime.diceRunState(ME, TOPIC, 3L, null, null).toString());
        refused("DR_OFF", 409, () -> runtime.diceRunAct(ME, TOPIC, 3L, null, "start", args()));
        assertEquals(0, count("topic_route_session"));
    }

    // ---- 加值、念头、优劣势、掷完打标签 ----

    /** 念头:掷过路上那一颗就想通第一个;第二个一直没有。 */
    private static final String ODDS = ",'thoughts':[{'key':'umbrella','name':'没人领的伞','when':[{'op':'HAS_TAG','value':'tag.lost_item_found'}],'doneWhen':[{'op':'HAS_TAG','value':'tag.lost_item_found'}]},"
            + "{'key':'tape','name':'磁带背面','need':900}]";

    private static String odds(String question) {
        return dice(question).replace("{'enabled':true,", "{'enabled':true,'bonusCap':6,'thoughtBonus':1,"
                + "'mods':[{'label':'收着那封信','value':1,'when':{'op':'HAS_TAG','value':'tag.kept_letter'}},{'label':'店主信你','value':1,'at':['end'],'when':{'op':'GTE','var':'relation.keeper','value':1}}],"
                + "'advantageIf':{'mid':[{'op':'NODE_COMPLETED','nodeId':40,'label':'登记簿翻过了'}]},"
                + "'disadvantageIf':{'end':[{'op':'HAS_TAG','value':'tag.lost_item_missed','label':'没找着'}]},"
                + "'outcomeTags':{'mid':{'ok':'tag.lost_item_found','no':'tag.lost_item_missed'},'end':{'ok':'tag.light_kept'}},") + ODDS;
    }

    /** 没配那六样的主题:整份回应一字不差,掷出 1 也一样。这几段字是加这些以前的代码回的。 */
    @Test
    void aTopicWithoutAnyOfItAnswersExactlyAsBefore() throws Exception {
        publish("BRANCH_GRAPH", dice(PICK));
        roll(1, 1);
        JsonNode start = act("start");
        act("points", "hp", 2, "sta", 4, "luck", 0);
        walk("LONG");
        walk("COMPLETED");
        String before = state().toString();
        String asked = act("roll", "at", "mid").toString();
        java.nio.file.Path pin = java.nio.file.Path.of(getClass().getResource("/dice/no-odds.json").toURI());
        assertEquals(java.nio.file.Files.readString(pin).trim(), "[" + start + ",\n" + before + ",\n" + asked + ",\n" + JSON.valueToTree(read(row())) + "]");
    }

    /** 没写封顶也只加到 6。改之前就掷过的那一颗不重算,再掷也沿用它当时的那份;还没掷的照新的算。 */
    @Test
    void aRouteWithoutACapStopsAtSixAndWhatWasRolledStays() throws Exception {
        publish("BRANCH_GRAPH", dice(STORY));
        roll(14);
        act("start");
        act("points", "hp", 5, "sta", 8, "luck", 1);
        walk("LONG");
        walk("COMPLETED");
        roll(3);
        JsonNode mid = act("roll", "at", "mid").path("mid");
        assertEquals("[{'k':'hp','n':1},{'k':'hp','n':1},{'k':'hp','n':1},{'k':'hp','n':1},{'k':'clue','n':2}]".replace('\'', '"'), mid.path("bonus").toString());
        assertEquals(9, mid.path("total").asInt());

        ObjectNode old = (ObjectNode) JSON.readTree(row().getStateJson());
        ObjectNode die = (ObjectNode) old.path("diceRun").path("mid");
        ((com.fasterxml.jackson.databind.node.ArrayNode) die.path("bonus")).insertObject(0).put("k", "hp").put("n", 1);
        die.put("total", 10);
        jdbc.update("update topic_route_session set state_json=? where id=?", old.toString(), row().getId());
        assertEquals(6, state().path("mid").path("bonus").size());
        assertEquals(10, state().path("mid").path("total").asInt());
        roll(9);
        assertEquals(16, act("reroll", "at", "mid", "seq", 0).path("mid").path("total").asInt());
    }

    @Test
    void whatIsShownBeforeTheRollIsWhatTheRollUses() {
        publish("BRANCH_GRAPH", odds(STORY));
        JsonNode first = started(14);
        assertFalse(first.has("ahead"), "还掷不了就不给");
        walk("LONG");
        walk("COMPLETED");
        JsonNode ahead = state().path("ahead");
        assertEquals("{\"bonus\":[{\"k\":\"hp\",\"n\":1},{\"k\":\"hp\",\"n\":1},{\"k\":\"hp\",\"n\":1},{\"k\":\"hp\",\"n\":1},{\"k\":\"clue\",\"n\":2}],"
                + "\"mode\":\"advantage\",\"why\":\"登记簿翻过了\"}", ahead.toString());
        roll(3, 12, 7);
        JsonNode view = act("roll", "at", "mid"), mid = view.path("mid");
        assertEquals("[3,12]", mid.path("rolls").toString());
        assertEquals(12, mid.path("n").asInt());
        assertEquals(18, mid.path("total").asInt());
        assertEquals(ahead.path("bonus"), mid.path("bonus"));
        assertEquals(view, act("roll", "at", "mid"), "重发不再掷");
        assertEquals(1, dice.size());
        assertFalse(view.has("ahead"));
        assertTrue(read(row()).getTags().containsAll(List.of("tag.lost_item_found", "thought.umbrella.done")), "标签和念头在这一笔里");
        assertFalse(view.toString().contains("tag.") || view.toString().contains("磁带背面"), "标签不下发,没想通的念头一个字都不说");
    }

    @Test
    void sideChoicesSettleTheirEffectsAndTrustOnce() {
        when(topics.selectCastConfigById(TOPIC)).thenReturn("{\"enabled\":true,\"cast\":[{\"id\":\"keeper\",\"name\":\"店主\"}]}");
        // 第二步能绕回第一步
        String loop = STORY.replace("'nextStepId':'s2'},{'id':'b'", "'nextStepId':'s2','effects':[{'op':'INC','var':'relation.keeper','value':1},{'op':'ADD_TAG','value':'tag.kept_letter'}],'trust':[{'castId':'keeper','delta':1}]},{'id':'b'")
                .replace("'label':'等它看完','nextStepId':'s3'}", "'label':'等它看完','nextStepId':'s3'},{'id':'d','label':'再看一眼','nextStepId':'s1'}");
        publish("BRANCH_GRAPH", odds(loop));
        started(14);
        walk("LONG");
        walk("COMPLETED");
        roll(20, 20);
        JsonNode open = act("roll", "at", "mid");
        assertFalse(open.toString().contains("effects") || open.toString().contains("castId"), "选了会怎样不下发");
        JsonNode one = act("side", "seq", 0, "payload", "{\"optionId\":\"a\"}");
        assertEquals(one, act("side", "seq", 0, "payload", "{\"optionId\":\"a\"}"));
        act("side", "seq", 1, "payload", "{\"optionId\":\"d\"}");
        act("side", "seq", 2, "payload", "{\"optionId\":\"a\"}");
        act("side", "seq", 3, "payload", "{\"optionId\":\"c\"}");
        TopicRouteEngine.State saved = read(row());
        assertEquals(1, saved.getVariables().get("relation.keeper").intValue(), "绕回来再选也只结一次");
        assertEquals(1, saved.getTrust().get("keeper"));
        assertTrue(saved.getTags().contains("tag.kept_letter"));

        walk("LEFT");
        walk("COMPLETED");
        // 心 4、支线 2、念头 1、两条加值,合计 9 裁到 6,先减心
        assertEquals("[{\"k\":\"hp\",\"n\":1},{\"k\":\"side\",\"n\":2},{\"k\":\"thought\",\"n\":1,\"key\":\"umbrella\",\"label\":\"没人领的伞\"},"
                + "{\"k\":\"mod\",\"n\":1,\"label\":\"收着那封信\"},{\"k\":\"mod\",\"n\":1,\"label\":\"店主信你\"}]", state().path("ahead").path("bonus").toString());
    }

    /** 没有支线效果的那道题照旧;没过要认了才打标签,两台手机一起认也只打一次;结尾读到就是劣势。 */
    @Test
    void losingWritesItsTagOnceAndTheNextRollReadsIt() {
        publish("BRANCH_GRAPH", odds(STORY));
        started(5 + 6);
        walk("LONG");
        walk("COMPLETED");
        roll(4, 5);
        JsonNode asked = act("roll", "at", "mid");
        assertTrue(asked.path("mid").path("canReroll").asBoolean());
        assertFalse(read(row()).getTags().contains("tag.lost_item_missed"), "还没定");
        otherPhone = () -> act("accept", "at", "mid");
        act("accept", "at", "mid");
        assertTrue(read(row()).getTags().contains("tag.lost_item_missed"));
        walk("LEFT");
        walk("COMPLETED");
        // 开局以后作者改了配置,这一局不变
        publish("BRANCH_GRAPH", dice(STORY));
        assertEquals("disadvantage", state().path("ahead").path("mode").asText());
        roll(19, 4);
        JsonNode end = act("roll", "at", "end").path("end");
        assertEquals(4, end.path("n").asInt());
        assertEquals("没找着", end.path("why").asText());
    }

    // ---- 掷输给的东西、结尾掷之前的两版台词 ----

    private static final String UMBRELLA = "{\"stop\":2,\"from\":\"mid\",\"id\":\"umbrella\",\"name\":\"还回来的伞\",\"stat\":null,\"d\":0,\"in\":\"bag\"}";
    private static final String POSTCARD = "{\"stop\":4,\"from\":\"end\",\"id\":\"postcard\",\"name\":\"对岸寄来的明信片\",\"stat\":null,\"d\":0,\"in\":\"bag\"}";

    private static String lose() {
        return dice(STORY).replace("'win':", "'loseGive':{'mid':{'id':'umbrella','name':'还回来的伞'},'end':{'id':'postcard','name':'对岸寄来的明信片'}},"
                + "'sayEndIf':{'ok':'那张纸条，我看了三遍呢。','no':'那把伞是我拖出来的，你记得吧。'},'win':");
    }

    private int accepted() { return jdbc.queryForObject("select count(*) from topic_route_action where action_id like 'dr:accept:%'", Integer.class); }

    /** 骰子那一站走完,停在要不要认的那一步。 */
    private void lostOnTheRoad() {
        started(14);
        walk("LONG");
        walk("COMPLETED");
        roll(9);
        assertTrue(act("roll", "at", "mid").path("mid").path("canReroll").asBoolean());
        assertEquals("[]", state().path("items").toString(), "还能再掷,不给");
        assertEquals("[]", run().path("items").isArray() ? run().path("items").toString() : "[]");
    }

    @Test
    void losingGivesTheThingOnceAndItStays() {
        publish("BRANCH_GRAPH", lose());
        lostOnTheRoad();
        JsonNode got = act("accept", "at", "mid");
        assertEquals("[" + UMBRELLA + "]", got.path("items").toString());
        String stored = row().getStateJson();
        assertEquals(got, act("accept", "at", "mid"), "重发回同一份");
        assertEquals(got, state());
        for (String what : new String[]{"use", "drop"}) refused("DR_ORDER", 409, () -> act("item", "do", what, "stop", 2, "from", "mid"));
        assertEquals(got, act("item", "do", "take", "stop", 2, "from", "mid"), "本来就在背包里");
        assertEquals(stored, row().getStateJson());
        // 开局以后作者改了配置,这一局不变
        publish("BRANCH_GRAPH", dice(STORY));
        assertEquals("", state().path("say").path("end").asText(), "没轮到结尾,不给看");
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("那把伞是我拖出来的，你记得吧。", state().path("say").path("end").asText());
        roll(6);
        assertFalse(act("roll", "at", "end").path("end").path("ok").asBoolean(), "没落在幸运面里");
        assertEquals("[" + UMBRELLA + "]", state().path("items").toString());
        assertEquals("[" + UMBRELLA + "," + POSTCARD + "]", act("accept", "at", "end").path("items").toString());
        assertEquals("[" + UMBRELLA + "," + POSTCARD + "]", act("accept", "at", "end").path("items").toString());
        assertEquals(2, accepted());
    }

    @Test
    void twoPhonesAcceptingTheLossAtOnceGetOneThing() {
        publish("BRANCH_GRAPH", lose());
        lostOnTheRoad();
        JsonNode[] theirs = new JsonNode[1];
        otherPhone = () -> theirs[0] = act("accept", "at", "mid");
        JsonNode mine = act("accept", "at", "mid");
        assertEquals(theirs[0], mine);
        assertEquals("[" + UMBRELLA + "]", mine.path("items").toString());
        assertEquals("[" + UMBRELLA + "]", state().path("items").toString());
        assertEquals(1, accepted());
    }

    /** 两台手机一台认、一台再掷:先到的算,另一台重新读,东西跟着那一颗走。 */
    @Test
    void acceptingAndRethrowingAtOnceStillGivesAtMostOne() {
        publish("BRANCH_GRAPH", lose());
        lostOnTheRoad();
        roll(20);
        otherPhone = () -> act("reroll", "at", "mid", "seq", 0);
        try { act("accept", "at", "mid"); } catch (ServiceException later) { assertEquals("DR_CONFLICT", later.getDetailMessage()); }
        assertTrue(state().path("mid").path("ok").asBoolean());
        assertEquals("[]", state().path("items").toString());
    }

    @Test
    void winningGivesNothingAndSaysTheOtherLine() {
        publish("BRANCH_GRAPH", lose());
        started(14);
        walk("LONG");
        walk("COMPLETED");
        roll(20);
        JsonNode won = act("roll", "at", "mid");
        assertEquals("[]", won.path("items").toString());
        assertFalse(won.toString().contains("还回来的伞"), "赢了不告诉他还有别的");
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("那张纸条，我看了三遍呢。", state().path("say").path("end").asText());
    }

    /** 绕过了骰子那一站:路上没掷过,结尾说原来那句,伞和两句都不出。 */
    @Test
    void neverRolledOnTheRoadKeepsTheOldLine() {
        publish("BRANCH_GRAPH", lose());
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("end", state().path("canRoll").asText());
        assertEquals("结尾这句", state().path("say").path("end").asText());
        publish("BRANCH_GRAPH", lose().replace("'sayEnd':'结尾这句',", ""));
        jdbc.update("delete from topic_route_session");
        started(14);
        walk("SHORT");
        walk("LEFT");
        walk("COMPLETED");
        assertFalse(state().path("say").has("end"), "原来就没写,还是没有这个字段");
    }

    /** 以前开的局:快照里没有这两栏。掷输照走,不给也不报错,之后主题配上了也一样。 */
    @Test
    void anOldRunLosesTheOldWay() {
        started(14);
        walk("LONG");
        walk("COMPLETED");
        publish("BRANCH_GRAPH", lose());
        roll(9, 3);
        act("roll", "at", "mid");
        assertEquals("[]", act("accept", "at", "mid").path("items").toString());
        walk("LEFT");
        walk("COMPLETED");
        assertEquals("结尾这句", state().path("say").path("end").asText());
        act("roll", "at", "end");
        assertEquals("[]", act("accept", "at", "end").path("items").toString());
        assertFalse(row().getStateJson().contains("\"from\":\"mid\""));
    }

    // ---- 写回那一条 SQL ----

    @Test
    void diceWriteReachesCompletedRunsAndOnlyTouchesTheState() {
        started(14);
        jdbc.update("update topic_route_session set status=1, completed_at='2026-12-23 20:15:00'");
        TopicRouteSession before = row();
        TopicRouteSession write = row();
        write.setStateJson("{\"diceRun\":{\"pet\":\"peng\"}}");
        write.setStatus(0); write.setCurrentNodeId(999L); write.setCompletedAt(null); write.setUpdateTime(new Date());
        assertEquals(1, table.updateDiceRunCas(write));
        TopicRouteSession after = row();
        assertEquals(write.getStateJson(), after.getStateJson());
        assertEquals(before.getVersion() + 1, after.getVersion());
        assertEquals(1, after.getStatus());
        assertEquals(before.getCompletedAt(), after.getCompletedAt());
        assertEquals(before.getCurrentNodeId(), after.getCurrentNodeId());
        assertEquals(0, table.updateStateCas(after), "旧的写回照旧碰不到走完的局");
    }

    @Test
    void diceWriteLosesWhenTheVersionMoved() {
        started(14);
        TopicRouteSession late = row();
        late.setVersion(late.getVersion() - 1);
        assertEquals(0, table.updateDiceRunCas(late));
        TopicRouteSession theirs = row();
        theirs.setMemberId(OTHER);
        assertEquals(0, table.updateDiceRunCas(theirs));
    }

    @Test
    void diceWriteNeverReachesOtherStatuses() {
        started(14);
        for (int status : new int[]{2, 3}) {
            jdbc.update("update topic_route_session set status=?", status);
            assertEquals(0, table.updateDiceRunCas(row()), "status=" + status);
        }
    }

    // ---- 工具 ----

    private static String edge(String id, long from, long to, String outcome) {
        return "{'id':'" + id + "','fromNodeId':" + from + ",'toNodeId':" + to + ",'trigger':{'type':'CHOICE','outcomeCode':'" + outcome + "'}}";
    }

    private static String dice(String question) {
        return "{'enabled':true,'afterStop':2,'lead':'{pet}，摇骰子','sayMid':'路上这句','sayEnd':'结尾这句','clue':'压着半张船票。',"
                + "'side':{'title':'规矩','lines':['纸条是写给{pet}的。'],'gift':'登记簿上添了一行：{pet}。','question':" + question + "},"
                + "'win':['{pet}把灯留着。'],'lose':['灯灭了。'],'bad':[{'endingId':'e1','lines':['车开走了。']}]}";
    }

    private static String rules(String diceRun) { return ("{'schemaVersion':1,'diceRun':" + diceRun + "}").replace('\'', '"'); }

    private void publish(String mode, String diceRun) {
        topic.setRouteMode(mode);
        topic.setJourneyRulesJson(diceRun == null ? null : rules(diceRun));
        topic.setRouteGraphJson("LINEAR".equals(mode) ? null : GRAPH.replace('\'', '"'));
        topic.setPublishedRouteGraphJson(runtime.freezePublication(topic, topic.getRouteGraphJson()));
        topic.setJourneyRulesJson(null); // 草稿后来怎么改都和已开的局无关
    }

    /** 发布过、没有发布快照的直线老主题:线上现有的主题都是这样。 */
    private void old(String diceRun) {
        topic.setRouteMode("LINEAR"); topic.setRouteGraphJson(null); topic.setPublishedRouteGraphJson(null);
        topic.setJourneyRulesJson(diceRun == null ? null : rules(diceRun));
    }

    private void roll(int... numbers) { for (int n : numbers) dice.add(n); }

    /** 开局加分点,停在第 1 站。 */
    private JsonNode started(int n) {
        roll(n);
        JsonNode suggest = act("start").path("suggest");
        return act("points", "hp", suggest.path("hp").asInt(), "sta", suggest.path("sta").asInt(), "luck", suggest.path("luck").asInt());
    }

    /** 走到第 3 站,路上掷出 20,支线摆在面前。 */
    private JsonNode side() {
        started(14);
        walk("LONG");
        walk("COMPLETED");
        roll(20);
        return act("roll", "at", "mid");
    }

    private JsonNode act(String op, Object... args) { return runtime.diceRunAct(ME, TOPIC, null, null, op, args(args)); }

    private JsonNode state() { return runtime.diceRunState(ME, TOPIC, null, null, null); }

    private static ObjectNode args(Object... pairs) {
        ObjectNode out = JSON.createObjectNode();
        for (int i = 0; i < pairs.length; i += 2) out.set((String) pairs[i], JSON.valueToTree(pairs[i + 1]));
        return out;
    }

    private void refused(String errorCode, int code, Executable step) {
        ServiceException refused = assertThrows(ServiceException.class, step);
        assertEquals(errorCode, refused.getDetailMessage());
        assertEquals(code, refused.getCode());
        assertFalse(refused.getMessage().isEmpty());
    }

    private TopicRouteSession row() { return table.selectCurrentByOwner(0L, TOPIC, ME); }

    private JsonNode run() { return read(row()).getDiceRun(); }

    private int count(String name) { return jdbc.queryForObject("select count(*) from " + name, Integer.class); }

    private static TopicRouteEngine.State read(TopicRouteSession session) {
        try {
            return JSON.readValue(session.getStateJson(), TopicRouteEngine.State.class);
        } catch (Exception broken) {
            throw new AssertionError(broken);
        }
    }

    private void change(java.util.function.Consumer<TopicRouteEngine.State> edit) {
        TopicRouteEngine.State state = read(row());
        edit.accept(state);
        jdbc.update("update topic_route_session set state_json=? where id=?", JSON.valueToTree(state).toString(), row().getId());
    }

    /** 正式的路线引擎走一站,再替 M2-d 记一次到站。终点站自己也要走一次才算走完。 */
    private void walk(String outcome) {
        TopicRouteSession session = row();
        TopicRouteEngine.State now = read(session);
        long from = now.getCurrentNodeId();
        TopicRouteEngine.State next = new TopicRouteEngine().advance(session.getConfigSnapshotJson(), now,
                new NodeOutcome(from, outcome, "walk-" + from), 1L).getState();
        int stop = 0;
        for (JsonNode one : next.getDiceRun().path("order")) { stop++; if (one.asLong() == from) break; }
        DiceRunEngine.Road road = ReflectionTestUtils.invokeMethod(runtime, "diceRoad", session, next, next.getDiceRun());
        DiceRunEngine.stop(DiceRunRules.frozen(session.getConfigSnapshotJson()), next.getDiceRun(), road, stop, "image", false, false);
        session.setStateJson(JSON.valueToTree(next).toString());
        session.setCurrentNodeId(next.getCurrentNodeId());
        if ("COMPLETED".equals(next.getStatus())) {
            session.setStatus(TopicRouteSession.STATUS_COMPLETED);
            session.setCompletedAt(new Date());
        }
        session.setUpdateTime(new Date());
        assertEquals(1, table.updateStateCas(session));
        assertNotEquals(from, next.getCurrentNodeId() == null ? 0L : next.getCurrentNodeId());
    }
}
