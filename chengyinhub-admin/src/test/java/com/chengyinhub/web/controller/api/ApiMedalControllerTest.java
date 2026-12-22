package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerBadge;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.PlayerBadgeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.common.core.domain.AjaxResult;

/** /api/medal/wall 的响应字段契约。 */
class ApiMedalControllerTest {

    private static final long MEMBER_ID = 42L;
    private static final String CITY_CONDITION = "完成绑定此勋章模板的城市节点";

    private IPlayerNodeProgressService playerNodeProgressService;
    private ICmsTopicNodeService cmsTopicNodeService;
    private ICmsMemberTemplateService cmsMemberTemplateService;
    private PlayerBadgeMapper playerBadgeMapper;
    private ApiMedalController controller;

    @BeforeEach
    void setUp() {
        playerNodeProgressService = mock(IPlayerNodeProgressService.class);
        cmsTopicNodeService = mock(ICmsTopicNodeService.class);
        cmsMemberTemplateService = mock(ICmsMemberTemplateService.class);
        playerBadgeMapper = mock(PlayerBadgeMapper.class);
        controller = new ApiMedalController();
        ReflectionTestUtils.setField(controller, "playerNodeProgressService", playerNodeProgressService);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", cmsTopicNodeService);
        ReflectionTestUtils.setField(controller, "cmsMemberTemplateService", cmsMemberTemplateService);
        ReflectionTestUtils.setField(controller, "playerBadgeMapper", playerBadgeMapper);
    }

    @Test
    void wall_template_row_has_explicit_condition_and_achievement_has_none() {
        PlayerNodeProgress progress = new PlayerNodeProgress();
        progress.setNodeId(7L);
        progress.setTopicId(9L);
        progress.setStatus(1); // 正式完成事实(status=0 到店行只作到达展示,不算完成)
        progress.setCheckinTime(new Date());
        when(playerNodeProgressService.selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.any()))
                .thenReturn(Collections.singletonList(progress));

        CmsTopicNode node = new CmsTopicNode();
        node.setTemplateId(18L);
        when(cmsTopicNodeService.selectCmsTopicNodeById(7L)).thenReturn(node);

        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setMedalImg("/medal/city.png");
        template.setMedalName("城市纪念章");
        when(cmsMemberTemplateService.selectCmsMemberTemplateById(18L)).thenReturn(template);

        PlayerBadge achievement = new PlayerBadge();
        achievement.setBadgeCode("ROAM_TILES_50");
        achievement.setBadgeName("城市点亮 50 格");
        achievement.setObtainTime(new Date());
        when(playerBadgeMapper.selectListByMember(MEMBER_ID)).thenReturn(Collections.singletonList(achievement));

        ApiMedalController loggedIn = spy(controller);
        doReturn(MEMBER_ID).when(loggedIn).getAppUserId();

        AjaxResult response = loggedIn.wall();
        assertEquals(200, response.get("code"));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) response.get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(2, medals.size());

        Map<String, Object> city = medals.get(0);
        assertEquals(CITY_CONDITION, city.get("condition"));

        Map<String, Object> earned = medals.get(1);
        assertEquals("achievement", earned.get("kind"));
        assertFalse(earned.containsKey("condition"), "成就徽章不能继承城市节点条件");
        assertNotNull(earned.get("getTime"));
    }

    private static PlayerBadge badge(String code, long sourceId) {
        PlayerBadge badge = new PlayerBadge();
        badge.setBadgeCode(code);
        badge.setBadgeName(code);
        badge.setSourceId(sourceId);
        badge.setObtainTime(new Date());
        return badge;
    }

    @Test
    void wall_shows_one_achievement_per_badge_code_even_when_granted_for_several_sources() {
        when(playerNodeProgressService.selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.any()))
                .thenReturn(Collections.emptyList());
        when(playerBadgeMapper.selectListByMember(MEMBER_ID)).thenReturn(java.util.Arrays.asList(
                badge("TOPIC_CLEAR", 9L), badge("TOPIC_CLEAR", 10L), badge("MILE_10", 0L), badge("TOPIC_CLEAR", 11L)));

        ApiMedalController loggedIn = spy(controller);
        doReturn(MEMBER_ID).when(loggedIn).getAppUserId();

        AjaxResult response = loggedIn.wall();
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) response.get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(2, medals.size());
        assertEquals(2, data.get("count"));
        assertEquals("TOPIC_CLEAR", medals.get(0).get("badgeCode"));
        assertEquals("MILE_10", medals.get(1).get("badgeCode"));
    }

    /** r17 #8 自检(老客户端):剧情徽章按 (代码, 主题) 各一枚,只多 source/topicId 增量字段;老字段原样,普通成就仍按代码去重。 */
    @Test
    void wall_story_badges_one_per_topic_with_additive_fields_only() {
        when(playerNodeProgressService.selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.any()))
                .thenReturn(Collections.emptyList());
        PlayerBadge storyA = badge("STORY_key", 11L), storyB = badge("STORY_key", 12L), storyAgain = badge("STORY_key", 11L);
        for (PlayerBadge b : List.of(storyA, storyB, storyAgain)) b.setSourceType(6);
        PlayerBadge clear = badge("TOPIC_CLEAR", 11L);
        clear.setSourceType(2);
        when(playerBadgeMapper.selectListByMember(MEMBER_ID)).thenReturn(java.util.Arrays.asList(
                storyA, storyB, storyAgain, clear, badge("TOPIC_CLEAR", 12L)));

        ApiMedalController loggedIn = spy(controller);
        doReturn(MEMBER_ID).when(loggedIn).getAppUserId();
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) loggedIn.wall().get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(3, medals.size());
        assertEquals(3, data.get("count"));
        for (int i = 0; i < 2; i++) {
            Map<String, Object> story = medals.get(i);
            assertEquals("achievement", story.get("kind"), "老客户端按成就徽章展示");
            assertEquals("STORY_key", story.get("badgeCode"));
            assertEquals("glow", story.get("style"));
            assertEquals("story", story.get("source"));
            assertEquals(i == 0 ? 11L : 12L, story.get("topicId"));
        }
        Map<String, Object> plain = medals.get(2);
        assertEquals("TOPIC_CLEAR", plain.get("badgeCode"));
        assertFalse(plain.containsKey("source"), "非剧情徽章不带增量字段");
        assertFalse(plain.containsKey("topicId"));
    }

    @Test
    void wall_arrivalOnly_row_does_not_earn_template_medal() {
        PlayerNodeProgress arrivedOnly = new PlayerNodeProgress();
        arrivedOnly.setNodeId(7L);
        arrivedOnly.setTopicId(9L);
        arrivedOnly.setStatus(0); // mode2 到店/凭证行:不是完成
        arrivedOnly.setCheckinTime(new Date());
        when(playerNodeProgressService.selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.any()))
                .thenReturn(Collections.singletonList(arrivedOnly));

        CmsTopicNode node = new CmsTopicNode();
        node.setTemplateId(18L);
        when(cmsTopicNodeService.selectCmsTopicNodeById(7L)).thenReturn(node);

        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setMedalImg("/medal/city.png");
        template.setMedalName("城市纪念章");
        when(cmsMemberTemplateService.selectCmsMemberTemplateById(18L)).thenReturn(template);
        when(playerBadgeMapper.selectListByMember(MEMBER_ID)).thenReturn(Collections.emptyList());

        ApiMedalController loggedIn = spy(controller);
        doReturn(MEMBER_ID).when(loggedIn).getAppUserId();

        AjaxResult response = loggedIn.wall();
        assertEquals(200, response.get("code"));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) response.get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(0, medals.size(), "仅到店(status=0)不得发模板勋章");
        assertEquals(0, data.get("count"));
    }

    @Test
    void wall_topic_finish_medal_uses_enamel_style_and_skips_any_nonzero_del_flag() {
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        TopicRouteSessionMapper routeSessionMapper = mock(TopicRouteSessionMapper.class);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "topicRouteSessionMapper", routeSessionMapper);

        when(playerNodeProgressService.selectPlayerNodeProgressList(org.mockito.ArgumentMatchers.any()))
                .thenReturn(Collections.emptyList());
        when(playerBadgeMapper.selectListByMember(MEMBER_ID)).thenReturn(Collections.emptyList());

        TopicRouteSession sLive = new TopicRouteSession();
        sLive.setTopicId(101L);
        sLive.setStatus(TopicRouteSession.STATUS_COMPLETED);
        sLive.setCompletedAt(new Date());

        TopicRouteSession sDeleted1 = new TopicRouteSession();
        sDeleted1.setTopicId(102L);
        sDeleted1.setStatus(TopicRouteSession.STATUS_COMPLETED);
        sDeleted1.setCompletedAt(new Date());

        TopicRouteSession sDeleted2 = new TopicRouteSession();
        sDeleted2.setTopicId(103L);
        sDeleted2.setStatus(TopicRouteSession.STATUS_COMPLETED);
        sDeleted2.setCompletedAt(new Date());

        when(routeSessionMapper.selectCompletedByMember(MEMBER_ID))
                .thenReturn(java.util.Arrays.asList(sLive, sDeleted1, sDeleted2));

        CmsTopic liveTopic = new CmsTopic();
        liveTopic.setId(101L);
        liveTopic.setName("预制人生");
        liveTopic.setDelFlag(0);
        liveTopic.setFinishMedalName("预制人生 · 抬头见天");
        liveTopic.setFinishMedalImg("/images/medals/prefab.png");

        CmsTopic deletedFlag1 = new CmsTopic();
        deletedFlag1.setId(102L);
        deletedFlag1.setName("已软删主题1");
        deletedFlag1.setDelFlag(1);
        deletedFlag1.setFinishMedalImg("/images/medals/deleted1.png");

        CmsTopic deletedFlag2 = new CmsTopic();
        deletedFlag2.setId(103L);
        deletedFlag2.setName("已软删主题2");
        deletedFlag2.setDelFlag(2);
        deletedFlag2.setFinishMedalImg("/images/medals/deleted2.png");

        when(topicService.selectCmsTopicById(101L)).thenReturn(liveTopic);
        when(topicService.selectCmsTopicById(102L)).thenReturn(deletedFlag1);
        when(topicService.selectCmsTopicById(103L)).thenReturn(deletedFlag2);

        ApiMedalController loggedIn = spy(controller);
        doReturn(MEMBER_ID).when(loggedIn).getAppUserId();

        AjaxResult response = loggedIn.wall();
        assertEquals(200, response.get("code"));
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) response.get("data");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> medals = (List<Map<String, Object>>) data.get("medals");
        assertEquals(1, medals.size(), "任何 del_flag != 0 的已删主题均不得下发通关勋章");
        assertEquals("enamel", medals.get(0).get("style"), "主题 3D 通关勋章须使用 enamel 样式以展示 3D 转台入口");
        assertEquals("topic_finish", medals.get(0).get("kind"));
    }
}
