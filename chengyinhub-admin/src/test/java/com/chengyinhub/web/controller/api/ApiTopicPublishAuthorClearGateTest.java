package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.vo.TopicBundleSubmitResultVO;
import com.chengyinhub.business.mapper.AuthorTopicInsightMapper;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IQuotaService;
import com.chengyinhub.business.service.author.AuthorClearGate;
import com.chengyinhub.business.service.impl.MemberIdentityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** r17-L16 §6 UGC 先通关再发布：会员端 publish-draft 要求作者在这条路线上完成过一局。 */
class ApiTopicPublishAuthorClearGateTest {
    private static final long TOPIC = 7101L, AUTHOR = 911L;
    private ApiTopicController controller;
    private ICmsTopicService topics;
    private IQuotaService quota;
    private AuthorTopicInsightMapper insight;
    private ISysConfigService config;
    private CmsTopic draft;

    @BeforeEach
    void setUp() {
        controller = spy(new ApiTopicController());
        doReturn(AUTHOR).when(controller).getAppUserId();
        topics = mock(ICmsTopicService.class);
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        quota = mock(IQuotaService.class);
        insight = mock(AuthorTopicInsightMapper.class);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topics);
        ReflectionTestUtils.setField(controller, "cmsTopicNodeService", mock(ICmsTopicNodeService.class));
        ReflectionTestUtils.setField(controller, "omsTicketService", tickets);
        ReflectionTestUtils.setField(controller, "memberIdentityService", mock(MemberIdentityService.class));
        ReflectionTestUtils.setField(controller, "quotaService", quota);
        config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(AuthorClearGate.CONFIG_KEY)).thenReturn("true");
        ReflectionTestUtils.setField(controller, "authorClearGate", new AuthorClearGate(insight, config));
        draft = new CmsTopic();
        draft.setId(TOPIC); draft.setMemberId(AUTHOR); draft.setPublishMode("pro");
        when(topics.selectCmsTopicById(TOPIC)).thenReturn(draft);
        when(topics.selectTopicIsDraft(TOPIC)).thenReturn(1);
        when(tickets.selectOmsTicketList(any())).thenReturn(Collections.emptyList());
        when(topics.publishDraftWithReview(TOPIC, AUTHOR, null)).thenReturn(
                new TopicBundleSubmitResultVO(TOPIC, AUTHOR, "PENDING", Collections.singletonList(71L)));
    }

    @Test
    @SuppressWarnings("unchecked")
    void refusesAuthorWithoutCompletedRunAndPublishesNothing() {
        when(insight.countCompletedRunsByMembers(eq(TOPIC), anyList())).thenReturn(0);
        AjaxResult result = controller.publishDraft(String.valueOf(TOPIC), null);
        assertEquals(500, result.get("code"));
        assertEquals("请先自己完整玩一遍这条路线再发布", result.get("msg"));
        assertEquals("AUTHOR_CLEAR_REQUIRED", ((Map<String, Object>) result.get("data")).get("code"));
        verify(topics, never()).publishDraftWithReview(anyLong(), anyLong(), anyString());
        verify(topics, never()).publishDraft(anyLong(), anyLong(), any());
        verifyNoInteractions(quota);
    }

    @Test
    void simpleModeRefusalDoesNotTouchOnlineQuota() {
        draft.setPublishMode("simple");
        when(insight.countCompletedRunsByMembers(eq(TOPIC), anyList())).thenReturn(0);
        assertEquals(500, controller.publishDraft(String.valueOf(TOPIC), null).get("code"));
        verifyNoInteractions(quota);
    }

    @Test
    @SuppressWarnings("unchecked")
    void authorWithCompletedRunPublishesAsBefore() {
        when(insight.countCompletedRunsByMembers(eq(TOPIC), anyList())).thenReturn(1);
        AjaxResult result = controller.publishDraft(String.valueOf(TOPIC), null);
        assertEquals(200, result.get("code"));
        verify(topics).publishDraftWithReview(TOPIC, AUTHOR, null);
        ArgumentCaptor<List<Long>> members = ArgumentCaptor.forClass(List.class);
        verify(insight).countCompletedRunsByMembers(eq(TOPIC), members.capture());
        assertEquals(Collections.singletonList(AUTHOR), members.getValue(), "owner 与操作人同一人时只查一次");
    }

    @Test
    void ownershipGuardStillRunsBeforeClearCheck() {
        draft.setMemberId(AUTHOR + 1);
        AjaxResult result = controller.publishDraft(String.valueOf(TOPIC), null);
        assertEquals("无权操作该主题", result.get("msg"));
        verifyNoInteractions(insight);
    }

    @Test
    void switchOffByDefaultPublishesAsBeforeWithoutQueryingRuns() {
        for (String value : new String[]{null, "", "false", "1", "yes"}) {
            when(config.selectConfigByKey(AuthorClearGate.CONFIG_KEY)).thenReturn(value);
            assertEquals(200, controller.publishDraft(String.valueOf(TOPIC), null).get("code"), String.valueOf(value));
        }
        when(config.selectConfigByKey(AuthorClearGate.CONFIG_KEY)).thenThrow(new IllegalStateException("redis down"));
        assertEquals(200, controller.publishDraft(String.valueOf(TOPIC), null).get("code"));
        verifyNoInteractions(insight);
        assertEquals(false, new AuthorClearGate(insight).isEnforced(), "无配置来源 = 关闭");
    }

    @Test
    void gateIgnoresInvalidIdsAndNeverQueriesWithoutMembers() {
        AuthorClearGate gate = new AuthorClearGate(insight);
        assertEquals(false, gate.hasCleared(TOPIC, null, 0L));
        assertEquals(false, gate.hasCleared(null, AUTHOR));
        verifyNoInteractions(insight);
        assertTrue(AuthorClearGate.refusalData().containsValue("AUTHOR_CLEAR_REQUIRED"));
    }
}
