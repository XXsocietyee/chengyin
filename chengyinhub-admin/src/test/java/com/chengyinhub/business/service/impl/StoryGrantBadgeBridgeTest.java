package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DuplicateKeyException;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.HashSet;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** r17 #8:storyGrants → player_badge 桥(round-2:可读名、组队全员、写失败不回滚站点写入、平时零查库)。 */
class StoryGrantBadgeBridgeTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String STATE = "{\"status\":\"RUNNING\",\"storyGrants\":{"
            + "\"BADGE:11:night_owl\":{\"kind\":\"BADGE\",\"code\":\"night_owl\",\"node\":\"11\"},"
            + "\"BADGE:12:night_owl\":{\"kind\":\"BADGE\",\"code\":\"night_owl\",\"node\":\"12\"},"
            + "\"XP:11:xp\":{\"kind\":\"XP\",\"amount\":10,\"node\":\"11\"},"
            + "\"BADGE:13:first_step\":{\"kind\":\"BADGE\",\"code\":\"first_step\",\"node\":\"13\"}}}";

    /** 内存版 player_badge:按唯一键 (member, code, source) 拒绝重复。 */
    private static PlayerBadgeMapper memoryBadges(Map<String, PlayerBadge> rows) {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        when(mapper.insertPlayerBadge(any())).thenAnswer(a -> {
            PlayerBadge b = a.getArgument(0);
            String key = b.getMemberId() + "|" + b.getBadgeCode() + "|" + b.getSourceId();
            if (rows.containsKey(key)) throw new DuplicateKeyException("uk_member_badge");
            rows.put(key, b);
            return 1;
        });
        return mapper;
    }

    private static CmsTopicMapper topic(String name) {
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        CmsTopic t = new CmsTopic(); t.setName(name);
        when(topics.selectCmsTopicById(anyLong())).thenReturn(t);
        return topics;
    }

    private static CmsTopicNodeMapper nodes(long topicId) {
        CmsTopicNodeMapper mapper = mock(CmsTopicNodeMapper.class);
        Map<Long, String> names = new HashMap<>();
        names.put(11L, "钟楼"); names.put(13L, "老码头");
        when(mapper.selectCmsTopicNodeById(anyLong())).thenAnswer(a -> {
            String name = names.get((Long) a.getArgument(0));
            if (name == null) return null;
            CmsTopicNode n = new CmsTopicNode(); n.setName(name); n.setTopicId(topicId);
            return n;
        });
        return mapper;
    }

    private static Set<String> saved(String state) throws Exception {
        Set<String> out = new HashSet<>();
        JsonNode grants = JSON.readTree(state).path("storyGrants");
        grants.fields().forEachRemaining(e -> { if (e.getValue().path("saved").asBoolean()) out.add(e.getKey()); });
        return out;
    }

    @Test
    void extractsBadgeCodesOnceAndIgnoresXp() {
        assertEquals(Arrays.asList("night_owl", "first_step"), StoryGrantBadgeBridge.badgeCodes(STATE));
        assertTrue(StoryGrantBadgeBridge.badgeCodes("{\"storyGrants\":{}}").isEmpty());
        assertTrue(StoryGrantBadgeBridge.badgeCodes(null).isEmpty());
        assertTrue(StoryGrantBadgeBridge.badgeCodes("{\"storyGrants\":{\"BADGE:1:X\":{\"kind\":\"BADGE\",\"code\":\"Bad Code\"}}}").isEmpty());
    }

    @Test
    void grantsStoryBadgesWithReadableNamesNeverTheRawCode() throws Exception {
        Map<String, PlayerBadge> rows = new HashMap<>();
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("老城夜行"), nodes(99L), null);
        List<PlayerBadge> granted = new ArrayList<>();
        String out = bridge.deliverBeforeWrite(7L, null, 99L, STATE, null, granted);
        assertEquals(2, granted.size());
        PlayerBadge first = rows.get("7|STORY_night_owl|99");
        assertEquals(6, first.getSourceType());
        assertEquals(99L, first.getSourceId());
        assertEquals(0, first.getDelFlag());
        assertEquals("老城夜行 · 钟楼", first.getBadgeName());
        assertEquals("老城夜行 · 老码头", rows.get("7|STORY_first_step|99").getBadgeName());
        for (PlayerBadge b : rows.values()) assertFalse(b.getBadgeName().contains("night_owl") || b.getBadgeName().contains("first_step"));
        assertEquals(new HashSet<>(Arrays.asList("BADGE:11:night_owl", "BADGE:12:night_owl", "BADGE:13:first_step")), saved(out));
    }

    @Test
    void unknownStationOrNodeMapperFallsBackToPlainStoryBadgeName() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        new StoryGrantBadgeBridge(memoryBadges(rows), topic("老城夜行")).deliverBeforeWrite(7L, null, 99L, STATE, null);
        assertEquals("老城夜行 · 剧情徽章", rows.get("7|STORY_night_owl|99").getBadgeName());
        rows.clear();
        // 站点属于别的主题:不用它的名字。
        new StoryGrantBadgeBridge(memoryBadges(rows), topic("老城夜行"), nodes(100L), null).deliverBeforeWrite(7L, null, 99L, STATE, null);
        assertEquals("老城夜行 · 剧情徽章", rows.get("7|STORY_first_step|99").getBadgeName());
    }

    @Test
    void teamRunGrantsEveryActiveTeamMember() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        PlayTeamMapper teams = mock(PlayTeamMapper.class);
        PlayTeam team = new PlayTeam(); team.setId(30L); team.setOwnerType(2); team.setOwnerId(5L); team.setStatus(PlayTeam.STATUS_STARTED);
        PlayTeam other = new PlayTeam(); other.setId(31L); other.setOwnerType(2); other.setOwnerId(6L); other.setStatus(PlayTeam.STATUS_STARTED);
        when(teams.selectMyTeams(7L)).thenReturn(Arrays.asList(team, other));
        when(teams.selectActiveMember(30L, 7L)).thenReturn(member(7L));
        when(teams.selectLivingActiveMemberIds(30L)).thenReturn(Arrays.asList(7L, 8L, 9L));
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"), null, teams);
        bridge.deliverBeforeWrite(7L, 5L, 99L, STATE, null);
        for (long m : new long[]{7L, 8L, 9L}) {
            assertNotNull(rows.get(m + "|STORY_night_owl|99"), "member " + m);
            assertNotNull(rows.get(m + "|STORY_first_step|99"), "member " + m);
        }
        assertEquals(6, rows.size());
        verify(teams, never()).selectLivingActiveMemberIds(31L);
        // 自玩 / 无活动:只发本人,不查队伍。
        rows.clear(); clearInvocations(teams);
        bridge.deliverBeforeWrite(7L, null, 99L, STATE, null);
        assertEquals(2, rows.size());
        verifyNoInteractions(teams);
    }

    /** 队友 8 已注销:成员行还在(selectActiveMembers 仍返回),但不再给这个账号写徽章;活着的队友照发,台账照常标 saved。 */
    @Test
    void deregisteredTeammateGetsNoBadgeAndTheGrantIsStillSaved() throws Exception {
        Map<String, PlayerBadge> rows = new HashMap<>();
        PlayTeamMapper teams = mock(PlayTeamMapper.class);
        PlayTeam team = new PlayTeam(); team.setId(30L); team.setOwnerType(2); team.setOwnerId(5L); team.setStatus(PlayTeam.STATUS_STARTED);
        when(teams.selectMyTeams(7L)).thenReturn(Collections.singletonList(team));
        when(teams.selectActiveMember(30L, 7L)).thenReturn(member(7L));
        when(teams.selectActiveMembers(30L)).thenReturn(Arrays.asList(member(7L), member(8L), member(9L)));
        when(teams.selectLivingActiveMemberIds(30L)).thenReturn(Arrays.asList(7L, 9L));
        String out = new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"), null, teams)
                .deliverBeforeWrite(7L, 5L, 99L, STATE, null);
        Set<Long> owners = new HashSet<>();
        for (PlayerBadge b : rows.values()) owners.add(b.getMemberId());
        assertEquals(new HashSet<>(Arrays.asList(7L, 9L)), owners);
        assertEquals(4, rows.size());
        assertEquals(3, saved(out).size(), "注销队友不拖住台账,后续写入不再重试");
        // 本人始终在收件人里,即使名单读回为空。
        when(teams.selectLivingActiveMemberIds(30L)).thenReturn(Collections.emptyList());
        assertEquals(Collections.singletonList(7L),
                new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"), null, teams).recipients(7L, 5L));
    }

    private static PlayTeamMember member(long id) {
        PlayTeamMember m = new PlayTeamMember(); m.setMemberId(id); return m;
    }

    @Test
    void insertFailureDoesNotThrowAndIsRetriedOnTheNextWrite() throws Exception {
        Map<String, PlayerBadge> rows = new HashMap<>();
        PlayerBadgeMapper mapper = memoryBadges(rows);
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(mapper, topic("t"));
        doThrow(new DataAccessResourceFailureException("db down"))
                .doAnswer(x -> { PlayerBadge b = x.getArgument(0); rows.put(b.getMemberId() + "|" + b.getBadgeCode() + "|" + b.getSourceId(), b); return 1; })
                .when(mapper).insertPlayerBadge(argThat(b -> b != null && "STORY_night_owl".equals(b.getBadgeCode())));
        String first = assertDoesNotThrow(() -> bridge.deliverBeforeWrite(7L, null, 99L, STATE, null));
        assertEquals(Collections.singleton("BADGE:13:first_step"), saved(first), "失败的项不标 saved");
        assertNull(rows.get("7|STORY_night_owl|99"));
        String second = bridge.deliverBeforeWrite(7L, null, 99L, first, null);
        assertNotNull(rows.get("7|STORY_night_owl|99"), "下次写入补发");
        assertEquals(3, saved(second).size());
    }

    @Test
    void savedGrantsMeanZeroQueriesOnLaterWrites() throws Exception {
        Map<String, PlayerBadge> rows = new HashMap<>();
        PlayerBadgeMapper mapper = memoryBadges(rows);
        CmsTopicMapper topics = topic("t");
        PlayTeamMapper teams = mock(PlayTeamMapper.class);
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(mapper, topics, null, teams);
        String saved = bridge.deliverBeforeWrite(7L, 5L, 99L, STATE, null);
        clearInvocations(mapper, topics, teams);
        assertSame(saved, bridge.deliverBeforeWrite(7L, 5L, 99L, saved, null), "无待发项原样返回,不重新序列化");
        verifyNoInteractions(mapper, topics, teams);
    }

    @Test
    void replayDuplicateKeyCountsAsDelivered() throws Exception {
        Map<String, PlayerBadge> rows = new HashMap<>();
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"));
        bridge.deliverBeforeWrite(7L, null, 99L, STATE, null);
        // 同一局状态(未带 saved 的旧副本)再写一次:撞唯一键 ⇒ 视为已发,不抛、不二发。
        String again = bridge.deliverBeforeWrite(7L, null, 99L, STATE, null);
        assertEquals(2, rows.size());
        assertEquals(3, saved(again).size());
    }

    @Test
    void membersAndTopicsAreIsolated() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"));
        bridge.deliverBeforeWrite(7L, null, 99L, STATE, null);
        bridge.deliverBeforeWrite(8L, null, 99L, STATE, null);
        bridge.deliverBeforeWrite(7L, null, 100L, STATE, null);
        assertEquals(6, rows.size());
    }

    @Test
    void noGrantsMeansNoQueries() {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(mapper, topic("t"));
        String empty = "{\"storyGrants\":{}}";
        assertSame(empty, bridge.deliverBeforeWrite(7L, null, 99L, empty, null));
        assertSame(STATE, bridge.deliverBeforeWrite(null, null, 99L, STATE, null));
        assertEquals("not json \"BADGE:", bridge.deliverBeforeWrite(7L, null, 99L, "not json \"BADGE:", null));
        verifyNoInteractions(mapper);
    }
}
