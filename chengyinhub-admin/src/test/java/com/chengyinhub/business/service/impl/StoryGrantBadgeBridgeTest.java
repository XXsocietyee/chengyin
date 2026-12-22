package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** r17 #8:storyGrants → player_badge 桥按 (member, STORY_code, topic) 幂等。 */
class StoryGrantBadgeBridgeTest {

    private static final String STATE = "{\"status\":\"RUNNING\",\"storyGrants\":{"
            + "\"BADGE:11:night_owl\":{\"kind\":\"BADGE\",\"code\":\"night_owl\",\"node\":\"11\"},"
            + "\"BADGE:12:night_owl\":{\"kind\":\"BADGE\",\"code\":\"night_owl\",\"node\":\"12\"},"
            + "\"XP:11:xp\":{\"kind\":\"XP\",\"amount\":10,\"node\":\"11\"},"
            + "\"BADGE:13:first_step\":{\"kind\":\"BADGE\",\"code\":\"first_step\",\"node\":\"13\"}}}";

    /** 内存版 player_badge:按唯一键 (member, code, source) 拒绝重复。 */
    private static PlayerBadgeMapper memoryBadges(Map<String, PlayerBadge> rows) {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        when(mapper.selectOne(anyLong(), anyString(), anyLong())).thenAnswer(a ->
                rows.get(a.getArgument(0) + "|" + a.getArgument(1) + "|" + a.getArgument(2)));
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

    @Test
    void extractsBadgeCodesOnceAndIgnoresXp() {
        assertEquals(Arrays.asList("night_owl", "first_step"), StoryGrantBadgeBridge.badgeCodes(STATE));
        assertTrue(StoryGrantBadgeBridge.badgeCodes("{\"storyGrants\":{}}").isEmpty());
        assertTrue(StoryGrantBadgeBridge.badgeCodes(null).isEmpty());
        assertTrue(StoryGrantBadgeBridge.badgeCodes("{\"storyGrants\":{\"BADGE:1:X\":{\"kind\":\"BADGE\",\"code\":\"Bad Code\"}}}").isEmpty());
    }

    @Test
    void grantsStoryBadgesAsPlayerBadgesWithStorySource() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("老城夜行"));
        List<PlayerBadge> granted = bridge.deliver(7L, 99L, STATE, null);
        assertEquals(2, granted.size());
        PlayerBadge first = rows.get("7|STORY_night_owl|99");
        assertNotNull(first);
        assertEquals(6, first.getSourceType());
        assertEquals(99L, first.getSourceId());
        assertEquals("老城夜行 · night_owl", first.getBadgeName());
        assertEquals(0, first.getDelFlag());
        assertNotNull(rows.get("7|STORY_first_step|99"));
    }

    @Test
    void replayAndConcurrentDuplicatesDoNotGrantTwice() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        PlayerBadgeMapper mapper = memoryBadges(rows);
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(mapper, topic("t"));
        bridge.deliver(7L, 99L, STATE, null);
        assertTrue(bridge.deliver(7L, 99L, STATE, null).isEmpty());
        assertEquals(2, rows.size());
        // 并发:selectOne 读不到但插入撞唯一键 ⇒ 视为重放,不抛错。
        when(mapper.selectOne(anyLong(), anyString(), anyLong())).thenReturn(null);
        assertTrue(bridge.deliver(7L, 99L, STATE, null).isEmpty());
        assertEquals(2, rows.size());
    }

    @Test
    void membersAndTopicsAreIsolated() {
        Map<String, PlayerBadge> rows = new HashMap<>();
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(memoryBadges(rows), topic("t"));
        bridge.deliver(7L, 99L, STATE, null);
        assertEquals(2, bridge.deliver(8L, 99L, STATE, null).size());
        assertEquals(2, bridge.deliver(7L, 100L, STATE, null).size());
        assertEquals(6, rows.size());
    }

    @Test
    void noGrantsMeansNoQueries() {
        PlayerBadgeMapper mapper = mock(PlayerBadgeMapper.class);
        StoryGrantBadgeBridge bridge = new StoryGrantBadgeBridge(mapper, topic("t"));
        assertTrue(bridge.deliver(7L, 99L, "{\"storyGrants\":{}}", null).isEmpty());
        assertTrue(bridge.deliver(null, 99L, STATE, null).isEmpty());
        verifyNoInteractions(mapper);
    }
}
