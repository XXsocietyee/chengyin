package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.access.club.ClubPermission;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerNodeProgressMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsTopicChapterService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * r17 L15 组队社交层:队友进度 / 团队指认 / 内鬼模式 / 导演台接管。Redis 用内存表替身
 * (compareAndSet 按真实语义比对旧值,模拟并发写失败时的重试)。
 */
class TeamSocialServiceImplTest {

    private static final Long ACT = 11L, TEAM = 660L, CLUB = 5L, TOPIC = 81L;
    private static final Long LEADER = 71L, B = 72L, C = 73L, OUTSIDER = 99L, DIRECTOR = 500L;

    private final Map<String, Object> strings = new HashMap<>();
    private final Map<String, Map<String, Object>> hashes = new HashMap<>();
    private final AtomicLong now = new AtomicLong(1_000_000L);
    private TeamSocialServiceImpl service;
    private PlayTeamMapper teams;
    private PlayTeam team;
    private CmsActivity activity;
    private List<PlayTeamMember> members;
    private IClubAccessService access;
    private CmsTopic topic;
    private CmsMemberTemplate template;
    private ITopicRouteRuntimeService runtime;
    private final List<PlayerNodeProgress> progress = new ArrayList<>();
    private final List<TopicRouteSession> runs = new ArrayList<>();

    @BeforeEach
    void setUp() {
        RedisCache redis = mock(RedisCache.class);
        when(redis.getCacheObject(anyString())).thenAnswer(inv -> strings.get(inv.<String>getArgument(0)));
        when(redis.setIfAbsent(anyString(), any(), anyInt(), any(TimeUnit.class))).thenAnswer(inv ->
                strings.putIfAbsent(inv.getArgument(0), inv.getArgument(1)) == null);
        when(redis.compareAndSet(anyString(), any(), any(), anyInt(), any(TimeUnit.class))).thenAnswer(inv -> {
            String key = inv.getArgument(0);
            if (!inv.getArgument(1).equals(strings.get(key))) return false;
            strings.put(key, inv.getArgument(2));
            return true;
        });
        doAnswer(inv -> { hashes.computeIfAbsent(inv.getArgument(0), k -> new LinkedHashMap<>()).put(inv.getArgument(1), inv.getArgument(2)); return null; })
                .when(redis).setCacheMapValue(anyString(), anyString(), any());
        when(redis.getCacheMap(anyString())).thenAnswer(inv -> {
            Map<String, Object> h = hashes.get(inv.<String>getArgument(0));
            return h == null ? new HashMap<>() : new LinkedHashMap<>(h);
        });
        when(redis.expire(anyString(), anyLong(), any(TimeUnit.class))).thenReturn(true);

        team = new PlayTeam();
        team.setId(TEAM);
        team.setOwnerType(2);
        team.setOwnerId(ACT);
        team.setStatus(PlayTeam.STATUS_STARTED);
        team.setLeaderMemberId(LEADER);
        team.setJoinMode(1);
        team.setTitle("夜行队");
        members = new ArrayList<>(Arrays.asList(member(LEADER, "甲"), member(B, "乙"), member(C, "丙")));
        teams = mock(PlayTeamMapper.class);
        for (Long id : Arrays.asList(LEADER, B, C)) when(teams.selectMyTeams(id)).thenReturn(Collections.singletonList(team));
        when(teams.selectMyTeams(OUTSIDER)).thenReturn(Collections.emptyList());
        when(teams.selectActiveMembers(TEAM)).thenAnswer(inv -> new ArrayList<>(members));
        when(teams.selectPlayTeamById(TEAM)).thenReturn(team);
        when(teams.selectActivityTeams(ACT)).thenReturn(Collections.singletonList(team));

        activity = new CmsActivity();
        activity.setId(ACT);
        activity.setTopicId(TOPIC);
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        when(activities.selectCmsActivityById(ACT)).thenReturn(activity);

        ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
        List<CmsTopicNode> route = new ArrayList<>();
        // 章节顺序是 9 → 8;站点 id 与游玩顺序故意相反
        for (Object[] row : new Object[][]{{104L, 9L, "外滩", TOPIC}, {102L, 8L, "钟楼", TOPIC}, {101L, 8L, "车站", TOPIC}, {103L, 7L, "别处", 999L}}) {
            CmsTopicNode node = new CmsTopicNode();
            node.setId((Long) row[0]);
            node.setChapterId((Long) row[1]);
            node.setName((String) row[2]);
            node.setTopicId((Long) row[3]);
            node.setSortId(200L - node.getId());
            node.setTemplateId(5L);
            when(nodes.selectCmsTopicNodeById(node.getId())).thenReturn(node);
            if (TOPIC.equals(node.getTopicId())) route.add(node);
        }
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(route);
        ICmsTopicChapterService chapters = mock(ICmsTopicChapterService.class);
        when(chapters.selectCmsTopicChapterList(any())).thenReturn(Arrays.asList(chapter(8L, 2L, "第二章"), chapter(9L, 1L, "第一章")));

        topic = new CmsTopic();
        topic.setId(TOPIC);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
        template = new CmsMemberTemplate();
        template.setAdvancedConfigJson("{\"accusation\":{\"enabled\":true,\"teamVote\":true}}");
        CmsMemberTemplateMapper templates = mock(CmsMemberTemplateMapper.class);
        when(templates.selectCmsMemberTemplateById(5L)).thenReturn(template);
        runtime = mock(ITopicRouteRuntimeService.class);
        PlayerNodeProgressMapper progressMapper = mock(PlayerNodeProgressMapper.class);
        when(progressMapper.selectTeamProgress(eq(ACT), eq(TOPIC), any())).thenReturn(progress);
        TopicRouteSessionMapper runMapper = mock(TopicRouteSessionMapper.class);
        when(runMapper.selectTeamRuns(eq(ACT), eq(TOPIC), any())).thenReturn(runs);

        access = mock(IClubAccessService.class);
        doThrow(new ServiceException("无权限")).when(access).require(eq(LEADER), any(), any(), any());

        service = new TeamSocialServiceImpl();
        ReflectionTestUtils.setField(service, "redisCache", redis);
        ReflectionTestUtils.setField(service, "playTeamMapper", teams);
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "topicNodeService", nodes);
        ReflectionTestUtils.setField(service, "clubAccessService", access);
        ReflectionTestUtils.setField(service, "topicChapterService", chapters);
        ReflectionTestUtils.setField(service, "topicMapper", topics);
        ReflectionTestUtils.setField(service, "templateMapper", templates);
        ReflectionTestUtils.setField(service, "topicRouteRuntimeService", runtime);
        ReflectionTestUtils.setField(service, "progressMapper", progressMapper);
        ReflectionTestUtils.setField(service, "routeSessionMapper", runMapper);
        service.clock = now::get;
        service.random = new Random(7);
    }

    private static CmsTopicChapter chapter(Long id, Long sort, String name) {
        CmsTopicChapter c = new CmsTopicChapter();
        c.setId(id);
        c.setSortId(sort);
        c.setName(name);
        return c;
    }

    private void imposterConfigured() {
        topic.setJourneyRulesJson("{\"schemaVersion\":1,\"teamImposter\":true}");
    }

    private void row(Long who, Long nodeId, int status, Integer arrivedMinute, String mode) {
        PlayerNodeProgress p = new PlayerNodeProgress();
        p.setMemberId(who);
        p.setNodeId(nodeId);
        p.setStatus(status);
        if (arrivedMinute != null) p.setCheckinTime(new Date(arrivedMinute * 60_000L));
        p.setCompletionMode(mode);
        progress.add(p);
    }

    private void run(Long who, int status, Long currentNodeId) {
        TopicRouteSession r = new TopicRouteSession();
        r.setMemberId(who);
        r.setStatus(status);
        r.setCurrentNodeId(currentNodeId);
        runs.add(r);
    }

    private Map<String, Object> progressOf(Long viewer, int seat) {
        return map(((List<?>) service.state(viewer, ACT, true).get("members")).get(seat));
    }

    private static PlayTeamMember member(Long id, String name) {
        PlayTeamMember m = new PlayTeamMember();
        m.setTeamId(TEAM);
        m.setMemberId(id);
        m.setMemberName(name);
        m.setMemberAvatar("https://img.example/" + id + ".png");
        m.setStatus(PlayTeamMember.STATUS_JOINED);
        return m;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return (Map<String, Object>) value;
    }

    private static Map<String, Object> option(String id, String label) {
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("id", id);
        o.put("label", label);
        return o;
    }

    private Long imposterOf() {
        for (Long id : Arrays.asList(LEADER, B, C)) {
            if ("IMPOSTER".equals(map(service.state(id, ACT, true).get("imposter")).get("role"))) return id;
        }
        return null;
    }

    @Test
    void outsiderAndSoloSeeNothing() {
        assertEquals(Boolean.FALSE, service.state(OUTSIDER, ACT, false).get("available"));
        members.subList(1, 3).clear();
        assertEquals(Boolean.FALSE, service.state(LEADER, ACT, false).get("available"));
        assertEquals(1, service.state(LEADER, ACT, true).size(), "不在队伍里只回 available");
    }

    /** 业主 12-22:看得到队友的进度。每人一行,当前章 / 站、已到 / 在路上 / 未出发 / 已走完、做完几站。 */
    @Test
    void membersShowWhereEachTeammateIs() {
        run(LEADER, TopicRouteSession.STATUS_RUNNING, 102L);
        row(LEADER, 104L, 1, 1, null);
        row(LEADER, 102L, 0, 5, null);
        run(B, TopicRouteSession.STATUS_RUNNING, 102L);
        row(B, 104L, 1, 1, null);
        run(C, TopicRouteSession.STATUS_RUNNING, 104L);   // 只打开过游玩页
        Map<String, Object> a = progressOf(B, 0), b = progressOf(B, 1), c = progressOf(B, 2);
        assertEquals("甲", a.get("name"));
        assertEquals("https://img.example/71.png", a.get("avatar"));
        assertEquals(Boolean.TRUE, a.get("leader"));
        assertEquals(Boolean.FALSE, a.get("me"));
        assertEquals("ARRIVED", a.get("status"));
        assertEquals("第二章", a.get("chapter"));
        assertEquals("钟楼", a.get("station"));
        assertEquals(1, a.get("done"));
        assertEquals("MOVING", b.get("status"));
        assertEquals("钟楼", b.get("station"));
        assertEquals(Boolean.TRUE, b.get("me"));
        assertEquals("NOT_STARTED", c.get("status"));
        assertFalse(c.containsKey("station"));
        assertEquals(0, c.get("done"));
        for (Map<String, Object> m : Arrays.asList(a, b, c)) assertFalse(m.containsKey("memberId"), "不下发成员 id");
        assertFalse(service.state(B, ACT, false).containsKey("members"), "面板没打开就不查进度");
    }

    @Test
    void progressWithoutARunFollowsPlayOrderAndSkippingIsNotStarting() {
        row(LEADER, 104L, 1, null, "SKIPPED");
        row(B, 102L, 0, 3, null);
        row(B, 101L, 0, 9, null);   // 自由探索:最近到的那一站
        row(C, 104L, 1, 1, null);
        assertEquals("NOT_STARTED", progressOf(B, 0).get("status"), "只跳过不算出发");
        assertEquals("车站", progressOf(B, 1).get("station"));
        assertEquals("ARRIVED", progressOf(B, 1).get("status"));
        assertEquals("钟楼", progressOf(B, 2).get("station"), "章节顺序 → 站序,不看 id");
        assertEquals("MOVING", progressOf(B, 2).get("status"));
        row(C, 102L, 1, 2, null);
        row(C, 101L, 1, 3, null);
        assertEquals("DONE", progressOf(B, 2).get("status"));
        assertEquals(3, progressOf(B, 2).get("done"));
        // 有局:以局为准,走完一条支线就是走完,不要求每站都做
        run(B, TopicRouteSession.STATUS_COMPLETED, 101L);
        assertEquals("DONE", progressOf(LEADER, 1).get("status"));
        assertFalse(progressOf(LEADER, 1).containsKey("station"));
    }

    /** 投票只在这一站的指认配了 teamVote 才有;本局冻结的配置优先于当前模板。 */
    @Test
    void accuseVoteNeedsTheStationToBeConfigured() throws Exception {
        List<Map<String, Object>> options = Arrays.asList(option("s1", "管家"), option("s2", "厨师"));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", null, options));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 103L, options), "别的路线的站");
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        when(runtime.nodeRuntimeConfig(LEADER, TOPIC, 102L, ACT)).thenReturn(json.readTree("{\"accusation\":{\"enabled\":true}}"));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 102L, options), "本局冻结时没开");
        template.setAdvancedConfigJson("{\"accusation\":{\"enabled\":true}}");
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 104L, options));
        assertFalse(service.state(B, ACT, false).containsKey("vote"));
        when(runtime.nodeRuntimeConfig(LEADER, TOPIC, 102L, ACT)).thenReturn(json.readTree("{\"accusation\":{\"enabled\":true,\"teamVote\":true}}"));
        assertTrue(service.openVote(LEADER, ACT, "ACCUSE", 102L, options).containsKey("vote"));
        assertThrows(ServiceException.class, () -> service.openVote(B, ACT, "ACCUSE", 102L, options), "只有领队能发起");
    }

    /** 路线没配内鬼:没有身份、不能开会,导演台也没有这一块。 */
    @Test
    void imposterNeedsTheThemeToBeConfigured() {
        activity.setClubId(CLUB);
        for (String rules : Arrays.asList(null, "{\"schemaVersion\":1}", "{\"schemaVersion\":1,\"teamImposter\":false}", "{\"teamImposter\":true}")) {
            topic.setJourneyRulesJson(rules);
            assertNull(imposterOf(), String.valueOf(rules));
            assertEquals(Boolean.FALSE, map(service.state(LEADER, ACT, false).get("imposter")).get("on"));
            assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "IMPOSTER", null, null));
            assertThrows(ServiceException.class, () -> service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "ON", null, null));
            assertTrue(((List<?>) service.directorView(DIRECTOR, CLUB, ACT).get("teams")).isEmpty());
        }
        imposterConfigured();
        activity.setStartDate(new Date(now.get() + 1));
        assertNull(imposterOf(), "没开场先不指定");
        now.addAndGet(1);
        assertTrue(imposterOf() != null);
        assertEquals(1, ((List<?>) service.directorView(DIRECTOR, CLUB, ACT).get("teams")).size());
        // 导演台关掉之后不会又自动指定
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "OFF", null, null);
        assertNull(imposterOf());
    }

    @Test
    void accuseVoteRevealsBallotsOnlyAfterEveryoneVoted() {
        Map<String, Object> opened = service.openVote(LEADER, ACT, "ACCUSE", 102L,
                Arrays.asList(option("s1", "管家"), option("s2", "厨师")));
        String voteId = (String) map(opened.get("vote")).get("id");
        service.castVote(LEADER, ACT, voteId, "s1");
        Map<String, Object> mid = map(service.castVote(B, ACT, voteId, "s2").get("vote"));
        assertEquals(Boolean.FALSE, mid.get("closed"));
        assertEquals(2, mid.get("voted"));
        assertEquals("s2", mid.get("myChoice"));
        assertFalse(mid.containsKey("result"));   // 公布前看不到谁投了谁
        // 改票
        service.castVote(B, ACT, voteId, "s1");
        Map<String, Object> done = map(service.castVote(C, ACT, voteId, "s2").get("vote"));
        assertEquals(Boolean.TRUE, done.get("closed"));
        Map<String, Object> result = map(done.get("result"));
        assertEquals("s1", result.get("choice"));
        assertEquals("管家", result.get("label"));
        assertEquals(Boolean.FALSE, result.get("tie"));
        assertEquals(3, ((List<?>) result.get("ballots")).size());
        assertEquals(1, ((List<?>) service.state(C, ACT, false).get("recap")).size());
        assertThrows(ServiceException.class, () -> service.castVote(B, ACT, voteId, "s2"));
    }

    @Test
    void tieAndTimeoutGiveNoConsensus() {
        String voteId = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 102L,
                Arrays.asList(option("a", "甲"), option("b", "乙"))).get("vote")).get("id");
        service.castVote(LEADER, ACT, voteId, "a");
        service.castVote(B, ACT, voteId, "b");
        now.addAndGet(TeamSocialServiceImpl.VOTE_MS + 1);
        Map<String, Object> vote = map(service.state(C, ACT, false).get("vote"));
        assertEquals(Boolean.TRUE, vote.get("closed"));
        assertEquals(Boolean.TRUE, map(vote.get("result")).get("tie"));
        assertNull(map(vote.get("result")).get("choice"));
    }

    @Test
    void badOptionsAreRejected() {
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 102L,
                Collections.singletonList(option("a", "甲"))));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 102L,
                Arrays.asList(option("a b", "甲"), option("c", "乙"))));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "OTHER", null, null));
    }

    @Test
    void imposterIsSecretUntilTheVoteAndOnlyForFriendOrClubTeams() {
        imposterConfigured();
        Long imposter = imposterOf();
        assertTrue(Arrays.asList(LEADER, B, C).contains(imposter));
        int imposters = 0;
        for (Long id : Arrays.asList(LEADER, B, C)) {
            Map<String, Object> imp = map(service.state(id, ACT, true).get("imposter"));
            if ("IMPOSTER".equals(imp.get("role"))) {
                imposters++;
                assertTrue(TeamSocialServiceImpl.DEFAULT_GOALS.contains(imp.get("goal")));
            } else {
                assertEquals("CREW", imp.get("role"));
                assertFalse(imp.containsKey("goal"));
            }
        }
        assertEquals(1, imposters);

        Map<String, Object> vote = map(service.openVote(LEADER, ACT, "IMPOSTER", null, null).get("vote"));
        List<?> options = (List<?>) vote.get("options");
        assertEquals(3, options.size());
        assertFalse(map(options.get(0)).containsKey("m"));   // 选项不带成员 id
        int seat = Arrays.asList(LEADER, B, C).indexOf(imposter);
        String voteId = (String) vote.get("id");
        for (Long id : Arrays.asList(LEADER, B, C)) service.castVote(id, ACT, voteId, "s" + seat);
        Map<String, Object> reveal = map(map(map(service.state(B, ACT, false).get("vote")).get("result")).get("imposter"));
        assertEquals(Boolean.TRUE, reveal.get("caught"));
        assertEquals(Arrays.asList("甲", "乙", "丙").get(seat), reveal.get("name"));
        assertEquals(Boolean.TRUE, map(service.state(B, ACT, false).get("imposter")).get("revealed"));

        // 公开招募的陌生人队不开;俱乐部活动可以
        hashes.clear();
        strings.clear();
        team.setJoinMode(2);
        assertNull(imposterOf());
        activity.setClubId(CLUB);
        assertTrue(imposterOf() != null);
    }

    @Test
    void imposterWhoLeavesIsReplaced() {
        imposterConfigured();
        Long imposter = imposterOf();
        members.removeIf(m -> m.getMemberId().equals(imposter));
        members.add(member(OUTSIDER, "丁"));
        when(teams.selectMyTeams(OUTSIDER)).thenReturn(Collections.singletonList(team));
        Long next = imposterOf();
        if (next == null) next = "IMPOSTER".equals(map(service.state(OUTSIDER, ACT, true).get("imposter")).get("role")) ? OUTSIDER : null;
        assertTrue(next != null && !next.equals(imposter));
    }

    @Test
    void directorTakesOverAndLeaderCanNoLongerChangeIt() {
        activity.setClubId(CLUB);
        imposterConfigured();
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "ASSIGN", C, null);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "GOAL", null, "让大家在钟楼选错门");
        Map<String, Object> mine = map(service.state(C, ACT, false).get("imposter"));
        assertEquals("IMPOSTER", mine.get("role"));
        assertEquals("让大家在钟楼选错门", mine.get("goal"));
        assertEquals(Boolean.TRUE, mine.get("managed"));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "IMPOSTER", null, null));

        Map<String, Object> board = service.directorView(DIRECTOR, CLUB, ACT);
        Map<String, Object> row = map(((List<?>) board.get("teams")).get(0));
        assertEquals("丙", map(row.get("imposter")).get("name"));

        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "OPEN_VOTE", null, null);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "CLOSE_VOTE", null, null);
        Map<String, Object> result = map(map(service.state(B, ACT, false).get("vote")).get("result"));
        assertEquals(Boolean.FALSE, map(result.get("imposter")).get("caught"));   // 没人投 = 内鬼逃脱

        // 不属于本俱乐部的场次、没有 EVENT_OPERATE 的人都进不来
        assertThrows(ServiceException.class, () -> service.directorView(DIRECTOR, 6L, ACT));
        assertThrows(ServiceException.class, () -> service.directorView(LEADER, CLUB, ACT));
        assertThrows(ServiceException.class, () -> service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "ASSIGN", OUTSIDER, null));
    }

    @Test
    void directorPermissionIsEventOperate() {
        activity.setClubId(CLUB);
        service.directorView(DIRECTOR, CLUB, ACT);
        org.mockito.Mockito.verify(access).require(DIRECTOR, CLUB, ACT, ClubPermission.EVENT_OPERATE);
    }

    @Test
    void rendezvousRemembersTheFirstArrival() {
        assertEquals(1_000_000L, service.rendezvousSince(TEAM, 102L));
        now.addAndGet(5_000L);
        assertEquals(1_000_000L, service.rendezvousSince(TEAM, 102L));
    }

    /** 2:连点两次「全队投票」/「开会」是同一轮,已投的票不丢。 */
    @Test
    void openingTheSameVoteTwiceKeepsTheRoundAndItsBallots() {
        List<Map<String, Object>> options = Arrays.asList(option("s1", "管家"), option("s2", "厨师"));
        String id = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 102L, options).get("vote")).get("id");
        service.castVote(B, ACT, id, "s2");
        now.addAndGet(300L);
        Map<String, Object> again = map(service.openVote(LEADER, ACT, "ACCUSE", 102L, options).get("vote"));
        assertEquals(id, again.get("id"));
        assertEquals(1, again.get("voted"));
        assertEquals("s2", map(service.state(B, ACT, false).get("vote")).get("myChoice"));
        assertEquals(0, ((List<?>) service.state(B, ACT, false).get("recap")).size());
        // 换一站 / 上一轮已公布 / 上一轮已超时:都是新的一轮
        String other = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id");
        assertFalse(id.equals(other));
        service.closeVote(LEADER, ACT, other);
        String next = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id");
        assertFalse(other.equals(next));
        now.addAndGet(TeamSocialServiceImpl.VOTE_MS);
        assertFalse(next.equals(map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id")));

        activity.setClubId(CLUB);
        imposterConfigured();
        assertTrue(imposterOf() != null);
        String meeting = (String) map(service.openVote(LEADER, ACT, "IMPOSTER", null, null).get("vote")).get("id");
        service.castVote(B, ACT, meeting, "s0");
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "OPEN_VOTE", null, null);
        assertEquals(meeting, map(service.state(B, ACT, false).get("vote")).get("id"));
    }

    /** 2:核查结论「不是缺陷」—— 选项的编号、文字、重复、数量服务端本来就都校验。 */
    @Test
    void clientOptionsAreFullyValidated() {
        List<List<Map<String, Object>>> bad = new ArrayList<>();
        bad.add(null);
        bad.add(Collections.emptyList());
        bad.add(Arrays.asList(option("a", "甲"), option("a", "乙")));
        bad.add(Arrays.asList(option("a", "甲"), option("b", "  ")));
        bad.add(Arrays.asList(option("a", "甲"), option("b", null)));
        bad.add(Arrays.asList(option("a", "甲"), option(null, "乙")));
        bad.add(Arrays.asList(option("a", "甲"), null));
        bad.add(Arrays.asList(option("a", "甲"), option("b", "x".repeat(TeamSocialServiceImpl.MAX_LABEL + 1))));
        bad.add(Arrays.asList(option("a", "甲"), option("x".repeat(41), "乙")));
        bad.add(Arrays.asList(option("a", "甲"), option("<b>", "乙")));
        List<Map<String, Object>> nine = new ArrayList<>();
        for (int i = 0; i < 9; i++) nine.add(option("s" + i, "嫌疑人" + i));
        bad.add(nine);
        for (List<Map<String, Object>> options : bad) {
            assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", 102L, options), String.valueOf(options));
        }
        assertFalse(service.state(B, ACT, false).containsKey("vote"));
        assertEquals(8, ((List<?>) map(service.openVote(LEADER, ACT, "ACCUSE", 102L, nine.subList(0, 8)).get("vote")).get("options")).size());
    }
}
