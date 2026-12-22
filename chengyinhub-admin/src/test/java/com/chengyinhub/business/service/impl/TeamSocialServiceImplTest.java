package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.access.club.ClubPermission;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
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
 * r17 L15 组队社交层:同步会话 / 团队指认 / 内鬼模式 / 导演台接管。Redis 用内存表替身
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
        CmsTopicNode node = new CmsTopicNode();
        node.setId(102L);
        node.setTopicId(TOPIC);
        node.setName("钟楼");
        when(nodes.selectCmsTopicNodeById(102L)).thenReturn(node);
        CmsTopicNode foreign = new CmsTopicNode();
        foreign.setId(103L);
        foreign.setTopicId(999L);
        when(nodes.selectCmsTopicNodeById(103L)).thenReturn(foreign);

        access = mock(IClubAccessService.class);
        doThrow(new ServiceException("无权限")).when(access).require(eq(LEADER), any(), any(), any());

        service = new TeamSocialServiceImpl();
        ReflectionTestUtils.setField(service, "redisCache", redis);
        ReflectionTestUtils.setField(service, "playTeamMapper", teams);
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "topicNodeService", nodes);
        ReflectionTestUtils.setField(service, "clubAccessService", access);
        service.clock = now::get;
        service.random = new Random(7);
    }

    private static PlayTeamMember member(Long id, String name) {
        PlayTeamMember m = new PlayTeamMember();
        m.setTeamId(TEAM);
        m.setMemberId(id);
        m.setMemberName(name);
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
            if ("IMPOSTER".equals(map(service.state(id, ACT).get("imposter")).get("role"))) return id;
        }
        return null;
    }

    @Test
    void outsiderAndSoloSeeNothing() {
        assertEquals(Boolean.FALSE, service.state(OUTSIDER, ACT).get("available"));
        members.subList(1, 3).clear();
        assertEquals(Boolean.FALSE, service.state(LEADER, ACT).get("available"));
        assertThrows(ServiceException.class, () -> service.sync(LEADER, ACT, "PAUSE", null));
    }

    @Test
    void leaderPausesAndEveryoneSeesItAndTheLeadersStation() {
        service.sync(LEADER, ACT, "PAUSE", null);
        assertEquals(Boolean.TRUE, map(service.state(B, ACT).get("sync")).get("paused"));
        service.sync(LEADER, ACT, "LEAD", 102L);
        Map<String, Object> sync = map(service.state(C, ACT).get("sync"));
        assertEquals(102L, sync.get("leaderNodeId"));
        assertEquals("钟楼", sync.get("leaderNodeName"));
        assertEquals("甲", sync.get("leaderName"));
        service.sync(LEADER, ACT, "RESUME", null);
        assertEquals(Boolean.FALSE, map(service.state(B, ACT).get("sync")).get("paused"));
        // 队员不能替领队暂停;别的路线的站不收
        assertThrows(ServiceException.class, () -> service.sync(B, ACT, "PAUSE", null));
        assertThrows(ServiceException.class, () -> service.sync(LEADER, ACT, "LEAD", 103L));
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
        assertEquals(1, ((List<?>) service.state(C, ACT).get("recap")).size());
        assertThrows(ServiceException.class, () -> service.castVote(B, ACT, voteId, "s2"));
    }

    @Test
    void tieAndTimeoutGiveNoConsensus() {
        String voteId = (String) map(service.openVote(LEADER, ACT, "ACCUSE", null,
                Arrays.asList(option("a", "甲"), option("b", "乙"))).get("vote")).get("id");
        service.castVote(LEADER, ACT, voteId, "a");
        service.castVote(B, ACT, voteId, "b");
        now.addAndGet(TeamSocialServiceImpl.VOTE_MS + 1);
        Map<String, Object> vote = map(service.state(C, ACT).get("vote"));
        assertEquals(Boolean.TRUE, vote.get("closed"));
        assertEquals(Boolean.TRUE, map(vote.get("result")).get("tie"));
        assertNull(map(vote.get("result")).get("choice"));
    }

    @Test
    void badOptionsAreRejected() {
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", null,
                Collections.singletonList(option("a", "甲"))));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", null,
                Arrays.asList(option("a b", "甲"), option("c", "乙"))));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "OTHER", null, null));
    }

    @Test
    void imposterIsSecretUntilTheVoteAndOnlyForFriendOrClubTeams() {
        service.imposter(LEADER, ACT, true);
        Long imposter = imposterOf();
        assertTrue(Arrays.asList(LEADER, B, C).contains(imposter));
        int imposters = 0;
        for (Long id : Arrays.asList(LEADER, B, C)) {
            Map<String, Object> imp = map(service.state(id, ACT).get("imposter"));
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
        Map<String, Object> reveal = map(map(map(service.state(B, ACT).get("vote")).get("result")).get("imposter"));
        assertEquals(Boolean.TRUE, reveal.get("caught"));
        assertEquals(Arrays.asList("甲", "乙", "丙").get(seat), reveal.get("name"));
        assertEquals(Boolean.TRUE, map(service.state(B, ACT).get("imposter")).get("revealed"));

        // 公开招募的陌生人队不开
        team.setJoinMode(2);
        assertThrows(ServiceException.class, () -> service.imposter(LEADER, ACT, true));
        assertEquals(Boolean.FALSE, map(service.state(B, ACT).get("imposter")).get("eligible"));
        activity.setClubId(CLUB);
        assertEquals(Boolean.TRUE, map(service.state(B, ACT).get("imposter")).get("eligible"));
    }

    @Test
    void imposterWhoLeavesIsReplaced() {
        service.imposter(LEADER, ACT, true);
        Long imposter = imposterOf();
        members.removeIf(m -> m.getMemberId().equals(imposter));
        members.add(member(OUTSIDER, "丁"));
        when(teams.selectMyTeams(OUTSIDER)).thenReturn(Collections.singletonList(team));
        Long next = imposterOf();
        if (next == null) next = "IMPOSTER".equals(map(service.state(OUTSIDER, ACT).get("imposter")).get("role")) ? OUTSIDER : null;
        assertTrue(next != null && !next.equals(imposter));
    }

    @Test
    void directorTakesOverAndLeaderCanNoLongerChangeIt() {
        activity.setClubId(CLUB);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "ASSIGN", C, null);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "GOAL", null, "让大家在钟楼选错门");
        Map<String, Object> mine = map(service.state(C, ACT).get("imposter"));
        assertEquals("IMPOSTER", mine.get("role"));
        assertEquals("让大家在钟楼选错门", mine.get("goal"));
        assertEquals(Boolean.TRUE, mine.get("managed"));
        assertThrows(ServiceException.class, () -> service.imposter(LEADER, ACT, false));
        assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "IMPOSTER", null, null));

        Map<String, Object> board = service.directorView(DIRECTOR, CLUB, ACT);
        Map<String, Object> row = map(((List<?>) board.get("teams")).get(0));
        assertEquals("丙", map(row.get("imposter")).get("name"));

        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "OPEN_VOTE", null, null);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "CLOSE_VOTE", null, null);
        Map<String, Object> result = map(map(service.state(B, ACT).get("vote")).get("result"));
        assertEquals(Boolean.FALSE, map(result.get("imposter")).get("caught"));   // 没人投 = 内鬼逃脱

        service.sync(LEADER, ACT, "PAUSE", null);
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "RESUME", null, null);
        assertEquals(Boolean.FALSE, map(service.state(B, ACT).get("sync")).get("paused"));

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

    // ==================== r17 R3B ====================

    private Map<String, Object> syncOf(Long who) {
        return map(service.state(who, ACT).get("sync"));
    }

    /** 1:暂停 10 分钟后在服务端失效;轮询、上报所在站、重复点暂停都不续期;新的暂停是新的 pauseId。 */
    @Test
    void pauseExpiresTenMinutesAfterItWasSetAndPollingDoesNotExtendIt() {
        service.sync(LEADER, ACT, "PAUSE", null);
        Object first = syncOf(B).get("pauseId");
        assertTrue(first instanceof String && !((String) first).isEmpty());
        for (int minute = 1; minute < 10; minute++) {
            now.addAndGet(60_000L);
            assertEquals(Boolean.TRUE, syncOf(B).get("paused"), "第 " + minute + " 分钟还在暂停");
            service.sync(LEADER, ACT, "LEAD", 102L);
            service.sync(LEADER, ACT, "PAUSE", null);
            assertEquals(first, syncOf(C).get("pauseId"), "同一次暂停编号不变");
        }
        now.addAndGet(60_000L);
        assertEquals(Boolean.FALSE, syncOf(B).get("paused"), "满 10 分钟失效");
        assertFalse(syncOf(B).containsKey("pauseId"));
        assertEquals(Boolean.FALSE, map(service.sync(LEADER, ACT, "LEAD", 102L).get("sync")).get("paused"));
        service.sync(LEADER, ACT, "PAUSE", null);
        assertEquals(Boolean.TRUE, syncOf(B).get("paused"));
        assertFalse(first.equals(syncOf(B).get("pauseId")), "新的暂停要重新盖上");
    }

    @Test
    void directorBoardAlsoSeesTheExpiredPause() {
        activity.setClubId(CLUB);
        service.sync(LEADER, ACT, "PAUSE", null);
        now.addAndGet(10L * 60_000L);
        Map<String, Object> row = map(((List<?>) service.directorView(DIRECTOR, CLUB, ACT).get("teams")).get(0));
        assertEquals(Boolean.FALSE, row.get("paused"));
    }

    /** 1:只在暂停时查;本人那一站的服务端截止还在走就告诉两端不要盖。 */
    @Test
    void runningStationDeadlineIsReportedPerMemberWhilePaused() {
        com.chengyinhub.business.mapper.GameRuntimeSessionMapper sessions =
                mock(com.chengyinhub.business.mapper.GameRuntimeSessionMapper.class);
        when(sessions.countRunningDeadlines(eq(ACT), eq(B), any())).thenReturn(1);
        ReflectionTestUtils.setField(service, "gameRuntimeSessionMapper", sessions);
        assertFalse(syncOf(B).containsKey("stationTimed"));
        org.mockito.Mockito.verifyNoInteractions(sessions);
        service.sync(LEADER, ACT, "PAUSE", null);
        assertEquals(Boolean.TRUE, syncOf(B).get("stationTimed"));
        assertEquals(Boolean.FALSE, syncOf(C).get("stationTimed"));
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
        assertEquals("s2", map(service.state(B, ACT).get("vote")).get("myChoice"));
        assertEquals(0, ((List<?>) service.state(B, ACT).get("recap")).size());
        // 换一站 / 上一轮已公布 / 上一轮已超时:都是新的一轮
        String other = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id");
        assertFalse(id.equals(other));
        service.closeVote(LEADER, ACT, other);
        String next = (String) map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id");
        assertFalse(other.equals(next));
        now.addAndGet(TeamSocialServiceImpl.VOTE_MS);
        assertFalse(next.equals(map(service.openVote(LEADER, ACT, "ACCUSE", 104L, options).get("vote")).get("id")));

        activity.setClubId(CLUB);
        service.imposter(LEADER, ACT, true);
        String meeting = (String) map(service.openVote(LEADER, ACT, "IMPOSTER", null, null).get("vote")).get("id");
        service.castVote(B, ACT, meeting, "s0");
        service.directorAct(DIRECTOR, CLUB, ACT, TEAM, "OPEN_VOTE", null, null);
        assertEquals(meeting, map(service.state(B, ACT).get("vote")).get("id"));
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
            assertThrows(ServiceException.class, () -> service.openVote(LEADER, ACT, "ACCUSE", null, options), String.valueOf(options));
        }
        assertFalse(service.state(B, ACT).containsKey("vote"));
        assertEquals(8, ((List<?>) map(service.openVote(LEADER, ACT, "ACCUSE", null, nine.subList(0, 8)).get("vote")).get("options")).size());
    }
}
