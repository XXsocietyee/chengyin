package com.chengyinhub.web.service.play;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.vo.PlayerRunReportVO;
import com.chengyinhub.business.domain.vo.PublicContentCatalogItemVO;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IPublicContentCatalogService;
import com.chengyinhub.business.service.impl.PlayJourneyStoryServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** r17 L12 完局循环:评级、无剧透战绩格、结局图鉴(≥30 才给占比)、下一条路线(排除已有/已走)。 */
class R17L12FinishLoopProjectionTest {

    private static PlayerRunReportVO.Score score(int sum, int nodes) {
        PlayerRunReportVO.Score s = new PlayerRunReportVO.Score();
        s.setState(PlayerRunReportVO.SCORE_SCORED);
        s.setScore(sum);
        s.setScoredNodes(nodes);
        return s;
    }

    private static PlayerRunReportVO.NodeScore node(String mode, Integer score) {
        PlayerRunReportVO.NodeScore n = new PlayerRunReportVO.NodeScore();
        n.setNodeId(1L);
        n.setName("站名不能出现在分享里");
        n.setCompletionMode(mode);
        n.setScore(score);
        return n;
    }

    @Test
    void ratingFollowsPersistedScore() {
        assertEquals("S", FinishLoopProjection.rating(score(270, 3), true).get("grade"));
        assertEquals("A", FinishLoopProjection.rating(score(270, 3), false).get("grade"), "看过答案封顶 A");
        assertEquals("A", FinishLoopProjection.rating(score(210, 3), true).get("grade"));
        assertEquals("B", FinishLoopProjection.rating(score(120, 3), true).get("grade"));
        PlayerRunReportVO.Score none = new PlayerRunReportVO.Score();
        none.setState(PlayerRunReportVO.SCORE_NOT_SCORED);
        assertNull(FinishLoopProjection.rating(none, true), "没有权威分不出评级");
    }

    @Test
    void shareGridIsSpoilerFreeAndUnrewarded() {
        PlayerRunReportVO vo = new PlayerRunReportVO();
        vo.setNodes(List.of(node("SOLVED", 100), node("SOLVED", 70), node("REVEALED", 0), node("SKIPPED", 0), node("SOLVED", null)));
        vo.setCompletedNodes(5);
        vo.setTotalNodes(5);
        vo.setElapsedSeconds(3900);
        vo.setRating(Map.of("grade", "B"));
        Map<String, Object> grid = FinishLoopProjection.shareGrid("测试路线", vo);
        assertEquals(List.of("PERFECT", "HINTED", "REVEALED", "SKIPPED", "DONE"), grid.get("cells"));
        String text = (String) grid.get("text");
        assertEquals("城瘾 · 测试路线\n🟩🟨🟧⬜🟦\n5/5 站 · 用时 1 小时 5 分 · 评级 B", text);
        assertFalse(text.contains("站名"));
        assertEquals(Boolean.FALSE, grid.get("rewarded"));
    }

    @Test
    void galleryHidesUnachievedTitlesAndSharesBelowSample() {
        FinishLoopProjection p = new FinishLoopProjection();
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(p, "routeSessions", routes);
        CmsTopic topic = new CmsTopic();
        topic.setId(5L);
        topic.setPublishedThemeRuntimeConfigJson("{\"endings\":[{\"id\":\"good\",\"title\":\"好结局\"},{\"id\":\"bad\",\"title\":\"坏结局\"}]}");
        when(routes.selectEndingResults(9L, 5L)).thenReturn(List.of("{\"endingId\":\"good\"}"));
        when(routes.countEndingPlayers(5L)).thenReturn(29);
        when(routes.selectEndingShares(5L)).thenReturn(new ArrayList<>());
        Map<String, Object> g = p.endingGallery(9L, topic, null, new Date());
        List<?> items = (List<?>) g.get("items");
        assertEquals("好结局", ((Map<?, ?>) items.get(0)).get("title"));
        assertNull(((Map<?, ?>) items.get(1)).get("title"), "未达成只给剪影");
        assertEquals(Boolean.FALSE, g.get("sampleShown"));
        assertFalse(((Map<?, ?>) items.get(0)).containsKey("sharePercent"));
    }

    /** 线上 20 条城市路线里 19 条有剧情结局、没有玩法配置:终态不存 endingId,图鉴要和结局页取到同一个结局。 */
    @Test
    void galleryCountsStoryEndingsWithoutThemeConfig() {
        FinishLoopProjection p = new FinishLoopProjection();
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(p, "routeSessions", routes);
        ReflectionTestUtils.setField(p, "journeyStories", new PlayJourneyStoryServiceImpl(null, null, null, routes, null, null));
        CmsTopic topic = new CmsTopic();
        topic.setId(7L);
        topic.setJourneyStoryJson("{\"schemaVersion\":1,\"ending\":{\"endings\":["
                + "{\"code\":\"e1\",\"title\":\"结局一\",\"when\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.kept\"}]},"
                + "{\"code\":\"e2\",\"title\":\"结局二\",\"fallback\":true},"
                + "{\"code\":\"e3\",\"title\":\"结局三\",\"when\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.never\"}]}]}}");
        when(routes.selectEndingResults(9L, 7L)).thenReturn(List.of());
        when(routes.selectHistoryPage(9L, 7L, null, FinishLoopProjection.GALLERY_OWN_RUNS)).thenReturn(List.of(
                run(TopicRouteSession.STATUS_RUNNING, "{\"tags\":[\"tag.never\"]}"),
                run(TopicRouteSession.STATUS_COMPLETED, "{\"tags\":[\"tag.kept\"]}"),
                run(TopicRouteSession.STATUS_COMPLETED, "不是 JSON"),
                run(TopicRouteSession.STATUS_COMPLETED, "{}")));
        Map<String, Object> g = p.endingGallery(9L, topic, null, new Date());
        assertEquals(2, g.get("achieved"));
        assertEquals(3, g.get("total"));
        List<?> items = (List<?>) g.get("items");
        assertEquals("结局一", ((Map<?, ?>) items.get(0)).get("title"));
        assertEquals("结局二", ((Map<?, ?>) items.get(1)).get("title"));
        assertNull(((Map<?, ?>) items.get(2)).get("title"), "进行中的局不算达成");
    }

    /** 圣诞等有玩法配置的路线:终态已存 endingId,以存档为准 —— 不现算、不多算。 */
    @Test
    void galleryKeepsStoredEndingOnThemeConfigRoutes() {
        FinishLoopProjection p = new FinishLoopProjection();
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(p, "routeSessions", routes);
        CmsTopic topic = new CmsTopic();
        topic.setId(8L);
        topic.setJourneyStoryJson("{\"schemaVersion\":1,\"ending\":{\"endings\":["
                + "{\"code\":\"xmas_future\",\"title\":\"结局一\",\"when\":[{\"op\":\"HAS_TAG\",\"value\":\"tag.xmas_future\"}]},"
                + "{\"code\":\"xmas_past\",\"title\":\"结局二\",\"fallback\":true}]}}");
        when(routes.selectEndingResults(9L, 8L)).thenReturn(List.of("{\"endingId\":\"xmas_future\"}"));
        // 状态里没有标签:若现算会落到兜底的结局二,存档说的是结局一。
        when(routes.selectHistoryPage(9L, 8L, null, FinishLoopProjection.GALLERY_OWN_RUNS)).thenReturn(List.of(
                run(TopicRouteSession.STATUS_COMPLETED, "{\"themeRuntime\":{\"result\":{\"endingId\":\"xmas_future\"}}}")));
        Date now = new Date();
        Map<String, Object> before = p.endingGallery(9L, topic, null, now);
        ReflectionTestUtils.setField(p, "journeyStories", new PlayJourneyStoryServiceImpl(null, null, null, routes, null, null));
        assertEquals(before, p.endingGallery(9L, topic, null, now));
        assertEquals(1, before.get("achieved"));
        assertNull(((Map<?, ?>) ((List<?>) before.get("items")).get(1)).get("title"));
    }

    private static TopicRouteSession run(int status, String state) {
        TopicRouteSession s = new TopicRouteSession();
        s.setStatus(status);
        s.setStateJson(state);
        return s;
    }

    @Test
    void galleryGivesSharesAtThirty() {
        FinishLoopProjection p = new FinishLoopProjection();
        TopicRouteSessionMapper routes = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(p, "routeSessions", routes);
        CmsTopic topic = new CmsTopic();
        topic.setId(6L);
        topic.setPublishedThemeRuntimeConfigJson("{\"endings\":[{\"id\":\"good\"},{\"id\":\"bad\"}]}");
        when(routes.selectEndingResults(9L, 6L)).thenReturn(List.of());
        when(routes.countEndingPlayers(6L)).thenReturn(40);
        when(routes.selectEndingShares(6L)).thenReturn(List.of(Map.of("endingId", "good", "players", 10L)));
        Map<String, Object> g = p.endingGallery(9L, topic, null, new Date());
        assertEquals(Boolean.TRUE, g.get("sampleShown"));
        assertEquals(25, ((Map<?, ?>) ((List<?>) g.get("items")).get(0)).get("sharePercent"));
    }

    @Test
    void nextRouteSkipsOwnedFinishedCarolAndCurrent() {
        FinishLoopProjection p = new FinishLoopProjection();
        IPublicContentCatalogService catalog = mock(IPublicContentCatalogService.class);
        PlayCompletionFacts facts = mock(PlayCompletionFacts.class);
        ReflectionTestUtils.setField(p, "catalog", catalog);
        ReflectionTestUtils.setField(p, "completionFacts", facts);
        when(catalog.list(any())).thenReturn(List.of(row(5L), row(9920101L), row(7L), row(8L)));
        when(facts.hasSelfPlayRegistration(9L, 7L)).thenReturn(true);
        CmsTopic topic = new CmsTopic();
        topic.setId(5L);
        topic.setCityCode("310100");
        Map<String, Object> next = p.nextRoute(9L, topic, new Date());
        assertEquals(8L, next.get("topicId"));
        assertFalse(next.containsKey("offer"), "没有优惠读侧时不编造折扣");
    }

    private static PublicContentCatalogItemVO row(long id) {
        PublicContentCatalogItemVO v = new PublicContentCatalogItemVO();
        v.setId(id);
        v.setName("路线" + id);
        v.setSaleState("ON_SALE");
        v.setPriceUnit("SELF_PLAY_PASS");
        v.setPriceFrom(new BigDecimal("29"));
        return v;
    }
}
