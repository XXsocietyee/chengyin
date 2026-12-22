package com.chengyinhub.business.service;

import com.chengyinhub.business.badge.RuleEvaluator;
import com.chengyinhub.business.domain.GrowthBadge;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.domain.PlayerGrowth;
import com.chengyinhub.business.domain.vo.BadgeWallItemVO;
import com.chengyinhub.business.domain.vo.BadgeWallV2VO;
import com.chengyinhub.business.mapper.GrowthBadgeMapper;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.PlayerGrowthMapper;
import com.chengyinhub.business.service.impl.BadgeReadModelServiceImpl;
import com.chengyinhub.business.service.impl.PlayerProgressionServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17-L16 §2:v2 规则接到真实调用者(通关发章 / 徽章墙进度),老 def 行为不变。 */
class PlayerProgressionRuleV2WiringTest {
    private static final Long MEMBER = 1L;

    private PlayerGrowthMapper growthMapper;
    private PlayerBadgeMapper badgeMapper;
    private GrowthBadgeMapper defMapper;
    private PlayerProgressionServiceImpl svc;

    private static GrowthBadge def(String code, String trigger, String rule) {
        GrowthBadge g = new GrowthBadge();
        g.setBadgeCode(code);
        g.setBadgeName(code);
        g.setTriggerEvent(trigger);
        g.setAssetType("COLLECTION");
        g.setUnlockRuleJson(rule);
        return g;
    }

    private static PlayerBadge owned(String code, Long sourceId, Date at) {
        PlayerBadge b = new PlayerBadge();
        b.setBadgeCode(code);
        b.setSourceId(sourceId);
        b.setObtainTime(at);
        return b;
    }

    private final GrowthBadge weeks = def("ROUTE_WEEKS_2", "topic_complete", "{\"window\":\"iso_week_streak\",\"threshold\":2}");
    private final GrowthBadge set = def("SET_CLEAR_AND_X", "topic_complete", "{\"type\":\"set\",\"items\":[\"medal:TOPIC_CLEAR\",\"medal:XMAS_X\"]}");
    private final GrowthBadge legacy = def("GW_ROUTE_3", "topic_complete", "{\"aggregate\":\"distinct\",\"aggregate_field\":\"topicId\",\"threshold\":1}");

    @BeforeEach
    void setUp() {
        growthMapper = mock(PlayerGrowthMapper.class);
        badgeMapper = mock(PlayerBadgeMapper.class);
        defMapper = mock(GrowthBadgeMapper.class);
        svc = new PlayerProgressionServiceImpl();
        ReflectionTestUtils.setField(svc, "playerGrowthMapper", growthMapper);
        ReflectionTestUtils.setField(svc, "playerBadgeMapper", badgeMapper);
        ReflectionTestUtils.setField(svc, "growthBadgeMapper", defMapper);
        ReflectionTestUtils.setField(svc, "cmsTopicChapterService", mock(ICmsTopicChapterService.class));
        ReflectionTestUtils.setField(svc, "ruleEvaluator", new RuleEvaluator());
        PlayerGrowth row = new PlayerGrowth();
        row.setMemberId(MEMBER);
        when(growthMapper.selectByMemberForUpdate(MEMBER)).thenReturn(row);
        when(defMapper.selectByCode("TOPIC_CLEAR")).thenReturn(def("TOPIC_CLEAR", "topic_complete", "{\"threshold\":1}"));
        for (GrowthBadge d : Arrays.asList(weeks, set, legacy)) when(defMapper.selectByCode(d.getBadgeCode())).thenReturn(d);
        when(defMapper.selectAllActive()).thenReturn(Arrays.asList(weeks, set, legacy));
    }

    @Test
    void topicCompleteGrantsWindowRuleFromTopicClearFactsOnceAndLeavesLegacyAlone() {
        Date lastWeek = new Date(System.currentTimeMillis() - TimeUnit.DAYS.toMillis(7));
        when(badgeMapper.selectListByMember(MEMBER)).thenReturn(new ArrayList<>(Collections.singletonList(owned("TOPIC_CLEAR", 10L, lastWeek))));

        List<PlayerBadge> newly = svc.onTopicComplete(MEMBER, 20L);

        assertTrue(newly.stream().anyMatch(b -> "TOPIC_CLEAR".equals(b.getBadgeCode())));
        PlayerBadge granted = newly.stream().filter(b -> "ROUTE_WEEKS_2".equals(b.getBadgeCode())).findFirst().orElseThrow();
        assertEquals(Integer.valueOf(6), granted.getSourceType());
        assertEquals(Long.valueOf(0L), granted.getSourceId());
        assertFalse(newly.stream().anyMatch(b -> "SET_CLEAR_AND_X".equals(b.getBadgeCode())), "set 缺 XMAS_X 不授予");
        assertFalse(newly.stream().anyMatch(b -> "GW_ROUTE_3".equals(b.getBadgeCode())), "老 def 不进 v2 路径");
    }

    @Test
    void setCompletesWhenEveryMedalOwnedAndAlreadyOwnedIsNotRegranted() {
        when(badgeMapper.selectListByMember(MEMBER)).thenReturn(new ArrayList<>(Arrays.asList(
                owned("XMAS_X", 0L, new Date()), owned("ROUTE_WEEKS_2", 0L, new Date()))));

        List<PlayerBadge> newly = svc.onTopicComplete(MEMBER, 20L);

        assertTrue(newly.stream().anyMatch(b -> "SET_CLEAR_AND_X".equals(b.getBadgeCode())));
        verify(badgeMapper, never()).insertPlayerBadge(argThat(b -> "ROUTE_WEEKS_2".equals(b.getBadgeCode())));
    }

    @Test
    void nodeDoneHasNoEventHistorySoOnlySetRulesAreEvaluated() {
        when(defMapper.selectAllActive()).thenReturn(Collections.singletonList(weeks));
        svc.onNodeDone(MEMBER);
        verify(badgeMapper, never()).selectListByMember(anyLong());
        verify(badgeMapper, never()).insertPlayerBadge(any());
    }

    @Test
    void badgeWallShowsServerSideProgressForV2Rules() {
        BadgeReadModelServiceImpl wall = new BadgeReadModelServiceImpl();
        ReflectionTestUtils.setField(wall, "growthBadgeMapper", defMapper);
        ReflectionTestUtils.setField(wall, "playerBadgeMapper", badgeMapper);
        ReflectionTestUtils.setField(wall, "playerGrowthMapper", growthMapper);
        ReflectionTestUtils.setField(wall, "ruleEvaluator", new RuleEvaluator());
        when(badgeMapper.selectListByMember(MEMBER)).thenReturn(Collections.singletonList(owned("TOPIC_CLEAR", 10L, new Date())));

        BadgeWallV2VO vo = wall.buildWallV2(MEMBER);

        BadgeWallItemVO setItem = vo.getCollection().stream().filter(i -> "SET_CLEAR_AND_X".equals(i.getBadgeCode())).findFirst().orElseThrow();
        assertEquals(Long.valueOf(1L), setItem.getCurrentValue());
        assertEquals(Long.valueOf(2L), setItem.getTargetValue());
        assertEquals(Integer.valueOf(50), setItem.getProgressPercent());
        BadgeWallItemVO weekItem = vo.getCollection().stream().filter(i -> "ROUTE_WEEKS_2".equals(i.getBadgeCode())).findFirst().orElseThrow();
        assertEquals(Long.valueOf(1L), weekItem.getCurrentValue());
        assertEquals(Long.valueOf(2L), weekItem.getTargetValue());
    }
}
