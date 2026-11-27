package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayAttemptLog;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.vo.PlayHelpViewVO;
import com.chengyinhub.business.domain.vo.PlayerRunReportVO;
import com.chengyinhub.business.domain.vo.PublicTopicListVO;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.GameRuntimeSessionMapper;
import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.PlayerRunSessionMapper;
import com.chengyinhub.business.mapper.ScopedLeaderboardMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IPlayJourneyReadService;
import com.chengyinhub.business.service.IPlayJourneyStoryService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl;
import com.chengyinhub.business.service.impl.NodeMerchantOverrideServiceImpl;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.business.service.support.AppMediaSchema;
import com.chengyinhub.business.service.support.PlayHelpRunQuotaApplication;
import com.chengyinhub.business.service.support.PlayHelpUsagePolicy;
import com.chengyinhub.business.util.AdvancedGamePublicProjection;
import com.chengyinhub.common.constant.PlayMode;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.web.controller.api.ApiMedalController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

/**
 * Wave 4 后端接线回归测试：
 * (1) corridorBeats 全字段透传 + subtitle→text 归一化 + /api/play/nodes 双源合并防剧透 + mistakeCooldownSec/remoteFallbackImage；
 * (2) /api/play/help 下发 hintChallenge（根层与免费层）；
 * (3) /api/medal/wall 与 /api/play/player-journey/report 下发主题 3D 金属通关勋章与结局金句；
 * (4) 首页发现列表下发 tier/difficulty、cityName、soloPlayable、averageRating。
 */
class Wave4BackendWiringTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    // ---------------------------------------------------------------- (1) corridorBeats

    @Test
    void corridorBeatsFullFieldsAndSubtitleFallbackSurvivePublicAndRuntimeProjection() throws Exception {
        String rawConfig = "{"
                + "\"schemaVersion\":1,"
                + "\"corridorBeats\":[{"
                + "\"id\":\"b1\","
                + "\"title\":\"外滩拱廊\","
                + "\"subtitle\":\"左手边就是海关大楼的铜钟\","
                + "\"speaker\":\"林晚\","
                + "\"fallbackText\":\"抬头看看面前的铜钟\","
                + "\"bgmCue\":\"bund_rain\","
                + "\"triggerType\":\"LANDMARK\","
                + "\"landmark\":\"海关大楼\","
                + "\"radiusM\":42,"
                + "\"bearing\":135.5,"
                + "\"bearingTolerance\":45,"
                + "\"dwellSec\":30,"
                + "\"progressMin\":0.25,"
                + "\"lat\":31.2397,"
                + "\"lng\":121.4903,"
                + "\"audioUrl\":\"https://www.chengyinhub.com/prod-api/profile/corridor-audio/bund-01.mp3\","
                + "\"voice\":\"/audio/merchant-games/rhythm-one.mp3\","
                + "\"secretSpoiler\":\"DO_NOT_LEAK\""
                + "}]}";

        // 1) AdvancedGamePublicProjection
        String safeJson = AdvancedGamePublicProjection.safeConfigJson(rawConfig);
        JsonNode beat = JSON.readTree(safeJson).path("corridorBeats").get(0);
        assertEquals("b1", beat.path("id").asText());
        assertEquals("左手边就是海关大楼的铜钟", beat.path("subtitle").asText());
        assertEquals("左手边就是海关大楼的铜钟", beat.path("text").asText(), "blank text must normalize from subtitle");
        assertEquals("林晚", beat.path("speaker").asText());
        assertEquals("抬头看看面前的铜钟", beat.path("fallbackText").asText());
        assertEquals("bund_rain", beat.path("bgmCue").asText());
        assertEquals("LANDMARK", beat.path("triggerType").asText());
        assertEquals("海关大楼", beat.path("landmark").asText());
        assertEquals(42L, beat.path("radiusM").asLong());
        assertEquals(135.5, beat.path("bearing").asDouble(), 0.001);
        assertEquals(45L, beat.path("bearingTolerance").asLong());
        assertEquals(30L, beat.path("dwellSec").asLong());
        assertEquals(0.25, beat.path("progressMin").asDouble(), 0.001);
        assertFalse(beat.has("secretSpoiler"), "unknown fields must still be stripped");

        // 2) AdvancedGameRuntimeServiceImpl.putExperienceMetadata
        AdvancedGameRuntimeServiceImpl runtime = new AdvancedGameRuntimeServiceImpl();
        AppMediaReferenceGuard guard = new AppMediaReferenceGuard();
        ReflectionTestUtils.setField(runtime, "mediaReferences", guard);
        Map<String, Object> runtimeView = new LinkedHashMap<>();
        Method putExp = AdvancedGameRuntimeServiceImpl.class.getDeclaredMethod(
                "putExperienceMetadata", Map.class, JsonNode.class, Long.class, boolean.class);
        putExp.setAccessible(true);
        putExp.invoke(runtime, runtimeView, JSON.readTree(rawConfig), 99L, true);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> runtimeBeats = (List<Map<String, Object>>) runtimeView.get("corridorBeats");
        assertNotNull(runtimeBeats);
        assertEquals(1, runtimeBeats.size());
        Map<String, Object> rb = runtimeBeats.get(0);
        assertEquals("左手边就是海关大楼的铜钟", rb.get("text"));
        assertEquals("林晚", rb.get("speaker"));
        assertEquals("抬头看看面前的铜钟", rb.get("fallbackText"));
        assertEquals("bund_rain", rb.get("bgmCue"));
        assertEquals("LANDMARK", rb.get("triggerType"));
        assertEquals("海关大楼", rb.get("landmark"));
        assertEquals(42L, rb.get("radiusM"));
        assertEquals(135.5, ((Number) rb.get("bearing")).doubleValue(), 0.001);
        assertEquals(45L, rb.get("bearingTolerance"));
        assertEquals("https://www.chengyinhub.com/prod-api/profile/corridor-audio/bund-01.mp3", rb.get("audioUrl"));
        assertEquals("/audio/merchant-games/rhythm-one.mp3", rb.get("voice"));
        assertFalse(rb.containsKey("secretSpoiler"));
        assertTrue(AppMediaSchema.isOfficialStaticAudio(
                "https://www.chengyinhub.com/prod-api/profile/corridor-audio/bund-01.mp3"));
    }

    @Test
    void playNodesDeliversMergedCorridorBeatsWithoutLeakingSpoilersAndExposesCooldownAndFallback() {
        PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        ICmsTopicChapterService chapterService = mock(ICmsTopicChapterService.class);
        ICmsMemberTemplateService templateService = mock(ICmsMemberTemplateService.class);
        IPlayerNodeProgressService progressService = mock(IPlayerNodeProgressService.class);
        GameRuntimeSessionMapper gameSessionMapper = mock(GameRuntimeSessionMapper.class);
        AppMediaReferenceGuard mediaGuard = mock(AppMediaReferenceGuard.class);

        ReflectionTestUtils.setField(query, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(query, "cmsTopicChapterService", chapterService);
        ReflectionTestUtils.setField(query, "cmsMemberTemplateService", templateService);
        ReflectionTestUtils.setField(query, "playerNodeProgressService", progressService);
        ReflectionTestUtils.setField(query, "gameRuntimeSessionMapper", gameSessionMapper);
        ReflectionTestUtils.setField(query, "nodeMerchantOverrideService",
                new NodeMerchantOverrideServiceImpl(mock(com.chengyinhub.business.service.ICmsRegistrationMerchantService.class)));
        ReflectionTestUtils.setField(query, "mediaReferences", mediaGuard);

        when(mediaGuard.visibleUrl("media-asset:701", 55L)).thenReturn("https://cdn.chengyinhub.com/signed/fallback.jpg");
        when(mediaGuard.visibleUrl("media-asset:801", 55L)).thenReturn("https://cdn.chengyinhub.com/signed/beat1.mp3");
        when(mediaGuard.visibleUrl("media-asset:802", 55L)).thenReturn("https://cdn.chengyinhub.com/signed/beat2.mp3");

        CmsTopic topic = new CmsTopic();
        topic.setId(900L);
        topic.setName("外滩夜航");
        topic.setProductType(ProductType.ORIENTEERING);
        topic.setJourneyStoryJson("{"
                + "\"schemaVersion\":1,"
                + "\"corridorBeats\":["
                + "  {\"id\":\"beat_shared\",\"subtitle\":\"故事里的过场提示\",\"speaker\":\"旁白\",\"radiusM\":38,\"bearing\":90,\"bearingTolerance\":50,\"audioUrl\":\"media-asset:801\"}"
                + "],"
                + "\"ending\":{\"endings\":[{\"code\":\"true_end\",\"title\":\"剧透真结局\",\"summary\":\"TOP_SECRET_ENDING_SPOILER\",\"fallback\":true}],"
                + "\"exhibits\":[{\"text\":\"TOP_SECRET_EXHIBIT_SPOILER\"}]}"
                + "}");
        when(topicService.selectCmsTopicById(900L)).thenReturn(topic);

        CmsTopicChapter ch = new CmsTopicChapter();
        ch.setId(10L);
        ch.setTopicId(900L);
        ch.setName("第一章");
        ch.setSortId(1L);
        when(chapterService.selectCmsTopicChapterList(any())).thenReturn(Collections.singletonList(ch));

        CmsTopicNode node = new CmsTopicNode();
        node.setId(101L);
        node.setTopicId(900L);
        node.setChapterId(10L);
        node.setTemplateId(201L);
        node.setSortId(1L);
        node.setName("海关大楼外");

        CmsMemberTemplate tpl = new CmsMemberTemplate();
        tpl.setId(201L);
        tpl.setValidationMethod(1);
        tpl.setAdvancedConfigJson("{"
                + "\"schemaVersion\":1,"
                + "\"mistakeCooldownSec\":7,"
                + "\"remoteFallbackImage\":\"media-asset:701\","
                + "\"corridorBeats\":["
                + "  {\"id\":\"beat_shared\",\"text\":\"重复ID应被去重\"},"
                + "  {\"id\":\"beat_tpl\",\"text\":\"模板补充的转角播报\",\"speaker\":\"老周\",\"fallbackText\":\"注意街角牌匾\",\"bgmCue\":\"alley_jazz\",\"triggerType\":\"LANDMARK\",\"landmark\":\"邮电大楼\",\"radiusM\":30,\"voice\":\"media-asset:802\"}"
                + "]}");
        when(templateService.selectCmsMemberTemplateById(201L)).thenReturn(tpl);
        when(gameSessionMapper.selectStateJsonsByTopic(anyLong(), anyLong(), anyLong())).thenReturn(Collections.emptyList());
        when(gameSessionMapper.selectPlayerSessionsByTopic(anyLong(), anyLong(), anyLong())).thenReturn(Collections.emptyList());

        PlayNodeQueryApplication.NodeProjection read = new PlayNodeQueryApplication.NodeProjection(
                55L, true, 900L, 0L, null, true, false, null,
                Collections.singletonList(node), new ArrayList<>(), new HashMap<>(), new HashMap<>(),
                new HashSet<>(), 0, new HashSet<>(), new ArrayList<>(), null,
                PlayMode.LINEAR_ORIENTEERING, topic, false, null);
        read.puzzleHintLevelByNode = new HashMap<>();
        read.playableNodeIds = new HashSet<>();
        read.nodeXpCache = new HashMap<>();
        read.firstStationId = 101L;

        PlayNodeQueryApplication.NodeTask task = query.projectNodeBeforeRuntime(read, node, null);
        query.projectFrozenTemplate(read, task, null);
        query.finishNode(read, task, node);
        Map<String, Object> data = query.finishNodes(read);

        // Node fields: mistakeCooldownSec + projected remoteFallbackImage
        assertEquals(1, read.nodes.size());
        assertEquals(7, read.nodes.get(0).get("mistakeCooldownSec"));
        assertEquals("https://cdn.chengyinhub.com/signed/fallback.jpg", read.nodes.get(0).get("remoteFallbackImage"));

        // corridorBeats at top-level AND chapters[0], deduplicated by id
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> topBeats = (List<Map<String, Object>>) data.get("corridorBeats");
        assertNotNull(topBeats);
        assertEquals(2, topBeats.size());
        assertEquals("beat_shared", topBeats.get(0).get("id"));
        assertEquals("故事里的过场提示", topBeats.get(0).get("text"));
        assertEquals("https://cdn.chengyinhub.com/signed/beat1.mp3", topBeats.get(0).get("audioUrl"));
        assertEquals(38L, topBeats.get(0).get("radiusM"));
        assertEquals("beat_tpl", topBeats.get(1).get("id"));
        assertEquals("老周", topBeats.get(1).get("speaker"));
        assertEquals("https://cdn.chengyinhub.com/signed/beat2.mp3", topBeats.get(1).get("voice"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> chapters = (List<Map<String, Object>>) data.get("chapters");
        assertEquals(topBeats, chapters.get(0).get("corridorBeats"), "chapters[0] must also carry corridorBeats");

        // Never leak ending / exhibits spoilers from journey_story_json
        String serialized = data.toString();
        assertFalse(serialized.contains("TOP_SECRET_ENDING_SPOILER"));
        assertFalse(serialized.contains("TOP_SECRET_EXHIBIT_SPOILER"));
    }

    // ---------------------------------------------------------------- (2) /api/play/help hintChallenge

    @Test
    void playHelpDeliversAuthoredHintChallengeAtRootAndOnFreeLevelsOnly() {
        PlayHelpApplication app = new PlayHelpApplication();
        TopicRouteSessionMapper sessionMapper = mock(TopicRouteSessionMapper.class);
        CmsTopicNodeMapper nodeMapper = mock(CmsTopicNodeMapper.class);
        PlayAttemptLogMapper attemptMapper = mock(PlayAttemptLogMapper.class);
        PlayNodeContext playNodeContext = mock(PlayNodeContext.class);
        PlayHelpRunQuotaApplication quotaApplication = mock(PlayHelpRunQuotaApplication.class);

        ReflectionTestUtils.setField(app, "topicRouteSessionMapper", sessionMapper);
        ReflectionTestUtils.setField(app, "cmsTopicNodeMapper", nodeMapper);
        ReflectionTestUtils.setField(app, "playAttemptLogMapper", attemptMapper);
        ReflectionTestUtils.setField(app, "playNodeContext", playNodeContext);
        ReflectionTestUtils.setField(app, "playHelpRunQuotaApplication", quotaApplication);
        ReflectionTestUtils.setField(app, "objectMapper", JSON);

        String snapshot = "{\"nodeConfigs\":{\"31\":{"
                + "\"hintFreeUsesPerRun\":1,"
                + "\"hintChallenge\":{\"enabled\":true,\"kind\":\"shake\",\"target\":8,\"prompt\":\"摇晃手机 8 下唤醒提示灯\",\"secret\":\"ignore\"},"
                + "\"hintLadder\":["
                + "{\"level\":1,\"type\":\"TEXT\",\"payload\":\"抬头看钟楼\",\"cost\":{\"points\":30},\"freeQuota\":0},"
                + "{\"level\":2,\"type\":\"ANSWER\",\"cost\":{\"points\":60},\"freeQuota\":0},"
                + "{\"level\":3,\"type\":\"SKIP\"}"
                + "]}}}";
        TopicRouteSession session = new TopicRouteSession();
        session.setId(5001L);
        session.setMemberId(77L);
        session.setTopicId(90L);
        session.setPlayInstanceId("inst-hc1");
        session.setStatus(TopicRouteSession.STATUS_RUNNING);
        session.setConfigSnapshotJson(snapshot);
        when(sessionMapper.selectAccessibleById(5001L, 77L)).thenReturn(session);

        CmsTopicNode node = new CmsTopicNode();
        node.setId(31L);
        node.setTopicId(90L);
        when(nodeMapper.selectCmsTopicNodeById(31L)).thenReturn(node);

        PlayNodeContext.PlayCtx ctx = new PlayNodeContext.PlayCtx();
        ctx.actId = 0L;
        ctx.topicId = 90L;
        when(playNodeContext.resolveCtx(77L, null, "90", node)).thenReturn(ctx);
        when(attemptMapper.selectByIdempotencyKey(any())).thenReturn((PlayAttemptLog) null);
        when(quotaApplication.remainingFreeUses(anyLong(), any(), any())).thenReturn(1);

        PlayHelpViewVO view = app.view(77L, "5001", "31");

        assertTrue(view.enabled());
        assertNotNull(view.hintChallenge());
        assertEquals(Boolean.TRUE, view.hintChallenge().get("enabled"));
        assertEquals("shake", view.hintChallenge().get("kind"));
        assertEquals(8, view.hintChallenge().get("target"));
        assertEquals(8, view.hintChallenge().get("targetTaps"));
        assertEquals("摇晃手机 8 下唤醒提示灯", view.hintChallenge().get("prompt"));
        assertFalse(view.hintChallenge().containsKey("secret"));

        // Free layers receive hintChallenge; SKIP never does
        assertEquals(view.hintChallenge(), view.layers().get(0).hintChallenge());
        assertEquals(view.hintChallenge(), view.layers().get(1).hintChallenge());
        assertNull(view.layers().get(2).hintChallenge(), "SKIP layer must not attach hintChallenge");

        // When free quota exhausted, paid layers do not receive hintChallenge
        when(quotaApplication.remainingFreeUses(anyLong(), any(), any())).thenReturn(0);
        PlayHelpViewVO paid = app.view(77L, "5001", "31");
        assertNotNull(paid.hintChallenge(), "root hintChallenge stays available as metadata");
        assertNull(paid.layers().get(0).hintChallenge(), "paid layer must not attach hintChallenge");
        assertNull(paid.layers().get(1).hintChallenge(), "paid layer must not attach hintChallenge");
    }

    // ---------------------------------------------------------------- (3) Medal Wall & Report

    @Test
    void medalWallUnionsCompletedTopic3DMedalsAndProjectsMedia() {
        IPlayerNodeProgressService progressService = mock(IPlayerNodeProgressService.class);
        ICmsTopicNodeService nodeService = mock(ICmsTopicNodeService.class);
        ICmsMemberTemplateService templateService = mock(ICmsMemberTemplateService.class);
        PlayerBadgeMapper badgeMapper = mock(PlayerBadgeMapper.class);
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        TopicRouteSessionMapper routeSessionMapper = mock(TopicRouteSessionMapper.class);
        AppMediaReferenceGuard mediaGuard = mock(AppMediaReferenceGuard.class);

        ApiMedalController controller = spy(new ApiMedalController());
        doReturn(42L).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "playerNodeProgressService", progressService);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", nodeService);
        ReflectionTestUtils.setField(controller, "cmsMemberTemplateService", templateService);
        ReflectionTestUtils.setField(controller, "playerBadgeMapper", badgeMapper);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "topicRouteSessionMapper", routeSessionMapper);
        ReflectionTestUtils.setField(controller, "mediaReferences", mediaGuard);

        // Topic 100: all 2 active nodes completed via player_node_progress (status=1, del_flag=0)
        PlayerNodeProgress p1 = new PlayerNodeProgress();
        p1.setTopicId(100L); p1.setNodeId(1L); p1.setStatus(1); p1.setDelFlag(0); p1.setCheckinTime(new Date(1_700_000_000_000L));
        PlayerNodeProgress p2 = new PlayerNodeProgress();
        p2.setTopicId(100L); p2.setNodeId(2L); p2.setStatus(1); p2.setDelFlag(0); p2.setCheckinTime(new Date(1_700_000_600_000L));
        // Topic 200: only 1 of 2 nodes completed -> must NOT earn finish medal
        PlayerNodeProgress p3 = new PlayerNodeProgress();
        p3.setTopicId(200L); p3.setNodeId(3L); p3.setStatus(1); p3.setDelFlag(0);
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Arrays.asList(p1, p2, p3));

        CmsTopicNode n1 = new CmsTopicNode(); n1.setId(1L); n1.setTopicId(100L);
        CmsTopicNode n2 = new CmsTopicNode(); n2.setId(2L); n2.setTopicId(100L);
        CmsTopicNode n3 = new CmsTopicNode(); n3.setId(3L); n3.setTopicId(200L);
        CmsTopicNode n4 = new CmsTopicNode(); n4.setId(4L); n4.setTopicId(200L);
        when(nodeService.selectCmsTopicNodeList(any())).thenAnswer(inv -> {
            CmsTopicNode q = inv.getArgument(0);
            if (Long.valueOf(100L).equals(q.getTopicId())) return Arrays.asList(n1, n2);
            if (Long.valueOf(200L).equals(q.getTopicId())) return Arrays.asList(n3, n4);
            return Collections.emptyList();
        });

        // Topic 300: completed via journey session (topic_route_session.status=1)
        TopicRouteSession completedJourney = new TopicRouteSession();
        completedJourney.setTopicId(300L);
        completedJourney.setStatus(TopicRouteSession.STATUS_COMPLETED);
        completedJourney.setCompletedAt(new Date(1_700_001_000_000L));
        when(routeSessionMapper.selectCompletedByMember(42L)).thenReturn(Collections.singletonList(completedJourney));

        CmsTopic t100 = new CmsTopic();
        t100.setId(100L); t100.setName("预制人生"); t100.setDelFlag(0);
        t100.setFinishMedalName("预制人生 · 抬头见天");
        t100.setFinishMedalImg("https://www.chengyinhub.com/prod-api/profile/medals/prefab-life.png");
        CmsTopic t300 = new CmsTopic();
        t300.setId(300L); t300.setName("外滩夜影"); t300.setDelFlag(0);
        t300.setFinishMedalName("外滩夜影 · 铜钟印");
        t300.setFinishMedalImg("media-asset:3001");
        when(topicService.selectCmsTopicById(100L)).thenReturn(t100);
        when(topicService.selectCmsTopicById(300L)).thenReturn(t300);

        when(mediaGuard.visibleUrl("https://www.chengyinhub.com/prod-api/profile/medals/prefab-life.png", 42L))
                .thenReturn("https://www.chengyinhub.com/prod-api/profile/medals/prefab-life.png");
        when(mediaGuard.visibleUrl("media-asset:3001", 42L))
                .thenReturn("https://cdn.chengyinhub.com/signed/medal-300.png");
        when(badgeMapper.selectListByMember(42L)).thenReturn(Collections.emptyList());

        AjaxResult res = controller.wall();
        assertEquals(200, res.get("code"));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) res.get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(2, medals.size(), "only fully completed topics 100 and 300 should appear");

        assertEquals("预制人生 · 抬头见天", medals.get(0).get("finishMedalName"));
        assertEquals("https://www.chengyinhub.com/prod-api/profile/medals/prefab-life.png", medals.get(0).get("finishMedalImg"));
        assertEquals("https://www.chengyinhub.com/prod-api/profile/medals/prefab-life.png", medals.get(0).get("medalImg"));
        assertEquals("enamel", medals.get(0).get("style"), "3D turntable CTA requires style=enamel");
        assertEquals("topic_finish", medals.get(0).get("kind"));

        assertEquals("外滩夜影 · 铜钟印", medals.get(1).get("finishMedalName"));
        assertEquals("https://cdn.chengyinhub.com/signed/medal-300.png", medals.get(1).get("finishMedalImg"));
        assertEquals("enamel", medals.get(1).get("style"), "3D turntable CTA requires style=enamel");
    }

    @Test
    void playerJourneyReportIncludesFinishMedalAndEndingQuoteOnlyWhenCompleted() {
        PlayerRunReportApplication app = new PlayerRunReportApplication();
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        ICmsActivityService activityService = mock(ICmsActivityService.class);
        ICmsTopicNodeService nodeService = mock(ICmsTopicNodeService.class);
        IPlayerNodeProgressService progressService = mock(IPlayerNodeProgressService.class);
        TopicRouteSessionMapper routeMapper = mock(TopicRouteSessionMapper.class);
        PlayerRunSessionMapper runSessionMapper = mock(PlayerRunSessionMapper.class);
        ScopedLeaderboardMapper leaderboardMapper = mock(ScopedLeaderboardMapper.class);
        PlayCompletionFacts completionFacts = mock(PlayCompletionFacts.class);
        PlayNodeContext nodeContext = mock(PlayNodeContext.class);
        ICmsMemberTemplateService templateService = mock(ICmsMemberTemplateService.class);
        IPlayJourneyReadService journeyReadService = mock(IPlayJourneyReadService.class);
        IPlayJourneyStoryService journeyStoryService = mock(IPlayJourneyStoryService.class);
        AppMediaReferenceGuard mediaGuard = mock(AppMediaReferenceGuard.class);

        ReflectionTestUtils.setField(app, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(app, "cmsActivityService", activityService);
        ReflectionTestUtils.setField(app, "cmsTopicNodeService", nodeService);
        ReflectionTestUtils.setField(app, "playerNodeProgressService", progressService);
        ReflectionTestUtils.setField(app, "topicRouteSessionMapper", routeMapper);
        ReflectionTestUtils.setField(app, "playerRunSessionMapper", runSessionMapper);
        ReflectionTestUtils.setField(app, "scopedLeaderboardMapper", leaderboardMapper);
        ReflectionTestUtils.setField(app, "playCompletionFacts", completionFacts);
        ReflectionTestUtils.setField(app, "playNodeContext", nodeContext);
        ReflectionTestUtils.setField(app, "cmsMemberTemplateService", templateService);
        ReflectionTestUtils.setField(app, "playJourneyReadService", journeyReadService);
        ReflectionTestUtils.setField(app, "playJourneyStoryService", journeyStoryService);
        ReflectionTestUtils.setField(app, "mediaReferences", mediaGuard);

        CmsTopic topic = new CmsTopic();
        topic.setId(7L);
        topic.setName("预制人生");
        topic.setFinishMedalName("预制人生 · 抬头见天");
        topic.setFinishMedalImg("media-asset:777");
        when(topicService.selectCmsTopicById(7L)).thenReturn(topic);
        when(mediaGuard.visibleUrl("media-asset:777", 11L)).thenReturn("https://cdn.chengyinhub.com/signed/medal-777.png");
        when(completionFacts.topicHistoryBlocked(any())).thenReturn(false);
        CmsTopicNode n1 = new CmsTopicNode(); n1.setId(1L); n1.setTopicId(7L);
        when(nodeService.selectCmsTopicNodeList(any())).thenReturn(Collections.singletonList(n1));
        when(nodeContext.resolveMode(anyLong(), anyLong())).thenReturn(PlayMode.LINEAR_ORIENTEERING);
        when(journeyReadService.backpack(anyLong(), anyLong(), any())).thenReturn(Collections.emptyMap());

        PlayerNodeProgress done = new PlayerNodeProgress();
        done.setMemberId(11L); done.setTopicId(7L); done.setNodeId(1L); done.setStatus(1);
        done.setPlayInstanceId("run-1"); done.setPuzzleScore(100); done.setCompletionMode("SOLVED");
        when(progressService.selectPlayerNodeProgressList(any())).thenReturn(Collections.singletonList(done));

        TopicRouteSession completed = new TopicRouteSession();
        completed.setId(88L);
        completed.setMemberId(11L);
        completed.setTopicId(7L);
        completed.setPlayInstanceId("run-1");
        completed.setStatus(TopicRouteSession.STATUS_COMPLETED);
        completed.setConfigSnapshotJson("{\"legacyRun\":true}");
        when(routeMapper.selectCurrentByOwner(0L, 7L, 11L)).thenReturn(completed);
        when(journeyStoryService.ending(11L, 7L, null))
                .thenReturn(Map.of("title", "真结局 · 彻底觉醒", "summary", "你第一次用自己的眼睛接住了上海真实的天空。"));

        PlayerRunReportVO vo = (PlayerRunReportVO) app.report(11L, null, 7L).get(AjaxResult.DATA_TAG);
        assertEquals("https://cdn.chengyinhub.com/signed/medal-777.png", vo.getFinishMedalImg());
        assertEquals("预制人生 · 抬头见天", vo.getFinishMedalName());
        assertEquals("你第一次用自己的眼睛接住了上海真实的天空。", vo.getEndingQuote());

        // In-progress run must NOT award/display finishMedal or leak endingQuote
        completed.setStatus(TopicRouteSession.STATUS_RUNNING);
        PlayerRunReportVO inProgress = (PlayerRunReportVO) app.report(11L, null, 7L).get(AjaxResult.DATA_TAG);
        assertNull(inProgress.getFinishMedalName(), "in-progress report must not display finishMedalName");
        assertNull(inProgress.getFinishMedalImg(), "in-progress report must not display finishMedalImg");
        assertNull(inProgress.getEndingQuote(), "in-progress report must not leak endingQuote");

        // Uncompleted ENDED run must NOT award/display finishMedal or leak endingQuote
        completed.setStatus(TopicRouteSession.STATUS_ENDED);
        PlayerRunReportVO ended = (PlayerRunReportVO) app.report(11L, null, 7L).get(AjaxResult.DATA_TAG);
        assertNull(ended.getFinishMedalName(), "ENDED uncompleted report must not display finishMedalName");
        assertNull(ended.getFinishMedalImg(), "ENDED uncompleted report must not display finishMedalImg");
        assertNull(ended.getEndingQuote(), "ENDED uncompleted report must not leak endingQuote");
    }

    @Test
    void extendedPlaykitsProjectExperienceMetadataAndMirrorTargetTapsAcrossAllPaths() throws Exception {
        Map<String, String> sectionSamples = new LinkedHashMap<>();
        sectionSamples.put("barter", "{"
                + "\"schemaVersion\":1,"
                + "\"barter\":{\"enabled\":true,\"title\":\"集市以物换物\","
                + "\"items\":[{\"id\":\"a\",\"name\":\"旧车票\"},{\"id\":\"b\",\"name\":\"铜钥匙\"}],"
                + "\"start\":[\"a\"],"
                + "\"goals\":[{\"id\":\"g1\",\"label\":\"换到铜钥匙\",\"need\":\"b\"}],"
                + "\"offers\":[{\"id\":\"o1\",\"key\":\"A\",\"give\":\"a\",\"get\":\"b\",\"fb\":\"secret-fb\"}],"
                + "\"mistakeCooldownSec\":6,"
                + "\"remoteFallbackImage\":\"https://cdn.chengyinhub.com/fallback/barter.jpg\","
                + "\"hintChallenge\":{\"enabled\":true,\"kind\":\"tap\",\"targetTaps\":9,\"prompt\":\"连点 9 下唤醒集市线索\"}"
                + "}}");
        sectionSamples.put("mixer", "{"
                + "\"schemaVersion\":1,"
                + "\"mixer\":{\"enabled\":true,\"title\":\"外滩混音台\","
                + "\"tracks\":[{\"id\":\"t1\",\"label\":\"雨声\",\"muted\":true},{\"id\":\"t2\",\"label\":\"钟声\",\"muted\":false}],"
                + "\"answer\":\"t1\",\"wrongReply\":\"secret-wrong\","
                + "\"mistakeCooldownSec\":7,"
                + "\"remoteFallbackImage\":\"https://cdn.chengyinhub.com/fallback/mixer.jpg\","
                + "\"hintChallenge\":{\"enabled\":true,\"kind\":\"shake\",\"target\":5,\"prompt\":\"摇动 5 下听清人声轨\"}"
                + "}}");
        sectionSamples.put("hangman", "{"
                + "\"schemaVersion\":1,"
                + "\"hangman\":{\"enabled\":true,\"answer\":\"BUND\",\"format\":[\"B\",\"\",\"\",\"D\"],"
                + "\"mistakeCooldownSec\":8,"
                + "\"remoteFallbackImage\":\"https://cdn.chengyinhub.com/fallback/hangman.jpg\","
                + "\"hintChallenge\":{\"enabled\":true,\"kind\":\"tap\",\"targetTaps\":7,\"prompt\":\"点按 7 下擦亮字母\"}"
                + "}}");
        sectionSamples.put("blindTaste", "{"
                + "\"schemaVersion\":1,"
                + "\"blindTaste\":{\"enabled\":true,\"title\":\"盲品老汽水\","
                + "\"options\":[{\"key\":\"k1\",\"label\":\"盐汽水\"},{\"key\":\"k2\",\"label\":\"橘子水\"}],"
                + "\"answerKey\":\"k1\","
                + "\"mistakeCooldownSec\":9,"
                + "\"remoteFallbackImage\":\"https://cdn.chengyinhub.com/fallback/blind.jpg\","
                + "\"hintChallenge\":{\"enabled\":true,\"kind\":\"steps\",\"target\":11,\"prompt\":\"走 11 步唤醒味觉提示\"}"
                + "}}");

        // 1) AdvancedGamePublicProjection + AdvancedGameRuntimeServiceImpl.putExperienceMetadata target <-> targetTaps parity
        AdvancedGameRuntimeServiceImpl runtime = new AdvancedGameRuntimeServiceImpl();
        ReflectionTestUtils.setField(runtime, "mediaReferences", new AppMediaReferenceGuard());
        Method putExp = AdvancedGameRuntimeServiceImpl.class.getDeclaredMethod(
                "putExperienceMetadata", Map.class, JsonNode.class, Long.class, boolean.class);
        putExp.setAccessible(true);

        PlayNodeQueryApplication query = new PlayNodeQueryApplication();
        Method attachMeta = PlayNodeQueryApplication.class.getDeclaredMethod(
                "attachNodeExperienceMetadata", PlayNodeQueryApplication.NodeProjection.class, Map.class, String.class);
        attachMeta.setAccessible(true);

        Method extractHc = PlayHelpApplication.class.getDeclaredMethod("extractHintChallenge", JsonNode.class);
        extractHc.setAccessible(true);

        int expectedCooldown = 6;
        int[] expectedTargets = {9, 5, 7, 11};
        int idx = 0;
        for (Map.Entry<String, String> entry : sectionSamples.entrySet()) {
            String section = entry.getKey();
            String raw = entry.getValue();
            int expectedTarget = expectedTargets[idx++];

            // Public projection
            String safeJson = AdvancedGamePublicProjection.safeConfigJson(raw);
            JsonNode secNode = JSON.readTree(safeJson).path(section);
            assertEquals(expectedCooldown, secNode.path("mistakeCooldownSec").asInt(), section);
            assertEquals("https://cdn.chengyinhub.com/fallback/" + (section.equals("blindTaste") ? "blind" : section) + ".jpg",
                    secNode.path("remoteFallbackImage").asText(), section);
            assertEquals(expectedTarget, secNode.path("hintChallenge").path("target").asInt(), section + " target mirror");
            assertEquals(expectedTarget, secNode.path("hintChallenge").path("targetTaps").asInt(), section + " targetTaps mirror");

            // Runtime putExperienceMetadata target <-> targetTaps mirror
            Map<String, Object> runtimeView = new LinkedHashMap<>();
            putExp.invoke(runtime, runtimeView, JSON.readTree(raw).path(section), 99L, false);
            @SuppressWarnings("unchecked")
            Map<String, Object> runtimeHc = (Map<String, Object>) runtimeView.get("hintChallenge");
            assertNotNull(runtimeHc, section);
            assertEquals(expectedTarget, runtimeHc.get("target"), section + " runtime target");
            assertEquals(expectedTarget, runtimeHc.get("targetTaps"), section + " runtime targetTaps");

            // PlayNodeQueryApplication EXPERIENCE_SECTIONS extraction
            PlayNodeQueryApplication.NodeProjection read = new PlayNodeQueryApplication.NodeProjection(
                    55L, true, 900L, 0L, null, true, false, null,
                    Collections.emptyList(), new ArrayList<>(), new HashMap<>(), new HashMap<>(),
                    new HashSet<>(), 0, new HashSet<>(), new ArrayList<>(), null,
                    PlayMode.LINEAR_ORIENTEERING, new CmsTopic(), false, null);
            Map<String, Object> nodeView = new LinkedHashMap<>();
            attachMeta.invoke(query, read, nodeView, safeJson);
            assertEquals(expectedCooldown, nodeView.get("mistakeCooldownSec"), section + " node cooldown");
            assertEquals("https://cdn.chengyinhub.com/fallback/" + (section.equals("blindTaste") ? "blind" : section) + ".jpg",
                    nodeView.get("remoteFallbackImage"), section + " node fallback image");

            // PlayHelpApplication HINT_CHALLENGE_SECTIONS extraction
            @SuppressWarnings("unchecked")
            Map<String, Object> helpHc = (Map<String, Object>) extractHc.invoke(null, JSON.readTree(raw));
            assertNotNull(helpHc, section + " help hintChallenge");
            assertEquals(expectedTarget, helpHc.get("target"), section + " help target");
            assertEquals(expectedTarget, helpHc.get("targetTaps"), section + " help targetTaps");

            expectedCooldown++;
        }
    }

    // ---------------------------------------------------------------- (4) Home Discovery Fields

    @Test
    void homeDiscoveryTopicListExposesDeterministicTierDifficultyCityNameSoloPlayableAndAverageRating() throws Exception {
        CmsTopic shanghaiHard = new CmsTopic();
        shanghaiHard.setId(1L);
        shanghaiHard.setName("预制人生");
        shanghaiHard.setSubtitle("★★★ 元叙事觉醒 · 人民广场至南京东路");
        shanghaiHard.setCityCode("310100");
        shanghaiHard.setSelfPlay(1);
        shanghaiHard.setRating(4.9);
        shanghaiHard.setProductType(ProductType.ORIENTEERING);

        PublicTopicListVO hardVo = PublicTopicListVO.from(shanghaiHard);
        assertEquals("hardcore", hardVo.getTier());
        assertEquals("hard", hardVo.getDifficulty());
        assertEquals("310100", hardVo.getCityCode());
        assertEquals("上海", hardVo.getCityName());
        assertEquals(Boolean.TRUE, hardVo.getSoloPlayable());
        assertEquals(Double.valueOf(4.9), hardVo.getAverageRating());

        String wire = JSON.writeValueAsString(hardVo);
        assertTrue(wire.contains("\"tier\":\"hardcore\""));
        assertTrue(wire.contains("\"difficulty\":\"hard\""));
        assertTrue(wire.contains("\"cityName\":\"上海\""));
        assertTrue(wire.contains("\"soloPlayable\":true"));
        assertTrue(wire.contains("\"averageRating\":4.9"));

        // JourneyRules difficulty precedence & FREE_EXPLORE light tier
        CmsTopic lightTopic = new CmsTopic();
        lightTopic.setId(2L);
        lightTopic.setCityCode("110100");
        lightTopic.setSelfPlay(0);
        lightTopic.setProductType(ProductType.FREE_EXPLORE);
        PublicTopicListVO lightVo = PublicTopicListVO.from(lightTopic);
        assertEquals("light", lightVo.getTier());
        assertEquals("easy", lightVo.getDifficulty());
        assertEquals("北京", lightVo.getCityName());
        assertEquals(Boolean.FALSE, lightVo.getSoloPlayable());

        // JourneyRules explicit standard -> movie / medium
        CmsTopic movieTopic = new CmsTopic();
        movieTopic.setId(3L);
        movieTopic.setJourneyRulesJson("{\"schemaVersion\":1,\"difficulty\":\"standard\"}");
        PublicTopicListVO movieVo = PublicTopicListVO.from(movieTopic);
        assertEquals("movie", movieVo.getTier());
        assertEquals("medium", movieVo.getDifficulty());
        assertNull(movieVo.getCityName(), "null cityCode must stay null");
    }
}
