package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.dto.AuditReviewDTO;
import com.chengyinhub.business.domain.dto.CmsActivityPublishRequest;
import com.chengyinhub.business.domain.dto.TopicUpdateDTO;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.service.impl.AuditTaskServiceImpl;
import com.chengyinhub.business.service.impl.CmsActivityServiceImpl;
import com.chengyinhub.business.service.impl.CmsTopicChapterServiceImpl;
import com.chengyinhub.business.service.impl.CmsTopicNodeServiceImpl;
import com.chengyinhub.business.service.impl.CmsTopicServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

class StudioProjectionGuardTest {
    private final StudioCmsProjectionMapper ids = mock(StudioCmsProjectionMapper.class);
    private final StudioProjectionGuard guard = new StudioProjectionGuard(ids);

    @BeforeEach void mappings() {
        when(ids.existsForTopic(11)).thenReturn(true);
        when(ids.existsForActivity(22)).thenReturn(true);
        when(ids.existsForChapter(33)).thenReturn(true);
    }

    private <T> T guarded(T target) {
        setField(target, "studioProjectionGuard", guard);
        return target;
    }

    @Test void profilesAndExplicitFeatureFlagAreBothRequired() {
        assertBean(false, "true", "dev");
        assertBean(false, "false", "studio-test");
        assertBean(false, "true", "studio-test", "prod");
        assertBean(false, "true", "studio-test", "production");
        assertBean(true, "true", "studio-test");
        verifyNoInteractions(ids);
    }

    private void assertBean(boolean expected, String enabled, String... profiles) {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().setActiveProfiles(profiles);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                    Map.of("chengyin.studio.preview-enabled", enabled)));
            context.registerBean(StudioCmsProjectionMapper.class, () -> ids);
            context.register(StudioProjectionGuard.class);
            context.refresh();
            assertEquals(expected, !context.getBeansOfType(StudioProjectionGuard.class).isEmpty());
        }
    }

    @Test void ownerAndAdminCannotEditPublishOrDeleteProjectedTopic() {
        var service = guarded(new CmsTopicServiceImpl());
        var topics = mock(CmsTopicMapper.class);
        var reviews = mock(TopicSupplyReviewService.class);
        var topic = new CmsTopic();
        topic.setId(11L);
        topic.setMemberId(7L);
        when(topics.selectCmsTopicById(11L)).thenReturn(topic);
        when(reviews.lockTopic(11L)).thenReturn(topic);
        setField(service, "cmsTopicMapper", topics);
        setField(service, "supplyReviewService", reviews);
        var request = new TopicUpdateDTO();
        request.setId(11L);
        assertThrows(ServiceException.class, () -> service.updateTopicByOwnerV2(request, 7L, "author"));
        assertThrows(ServiceException.class, () -> service.publishDraft(11L, 7L));
        assertThrows(ServiceException.class, () -> service.casUserStatus(11L, 0, 1));
        assertThrows(ServiceException.class, () -> service.deleteTopicByOwner(11L, 7L));
        assertThrows(ServiceException.class, () -> service.updateCmsTopic(topic));
        assertThrows(ServiceException.class, () -> service.deleteCmsTopicByIds(new Long[]{22L, 11L}));
        verify(topics, never()).deleteCmsTopicByIds(any());
        assertThrows(ServiceException.class,
                () -> guarded(new TopicSelfHostActivityService()).ensureSelfHostActivityShell(topic, 11L, 7L, "author"));
    }

    @Test void commonParentFenceRejectsNodeWritesAndChapterShortcuts() {
        var topics = mock(CmsTopicMapper.class);
        when(topics.lockTopicContentBudget(11L)).thenReturn(11L);
        var content = guarded(new TopicContentWriteGuard(topics, null, null, null, null));
        var nodes = new CmsTopicNodeServiceImpl();
        setField(nodes, "contentWriteGuard", content);
        var node = new CmsTopicNode();
        node.setTopicId(11L);
        assertThrows(ServiceException.class, () -> nodes.insertCmsTopicNode(node));
        var chapters = guarded(new CmsTopicChapterServiceImpl());
        assertThrows(ServiceException.class, () -> chapters.finishChapterAsOwner(33L, 7L));
    }

    @Test void guardRunsBeforeAnyActivityTicketOrVisibilityWriteAndKeepsSeparateIdDomains() {
        var service = guarded(new CmsActivityServiceImpl());
        var mapper = mock(CmsActivityMapper.class);
        setField(service, "cmsActivityMapper", mapper);
        var update = new CmsActivityPublishRequest();
        update.setId(22L);
        assertThrows(ServiceException.class, () -> service.updateActivityByOwner(update, 7L, "author", false));
        assertThrows(ServiceException.class, () -> service.updatePublishStatusIfExpected(22L, 7L, 0L, 1L));
        assertThrows(ServiceException.class, () -> service.deleteCmsActivityByIds(new Long[]{11L, 22L}));
        var forged = new CmsActivity();
        forged.setTopicId(11L);
        assertThrows(ServiceException.class, () -> service.insertCmsActivity(forged));
        verifyNoInteractions(mapper);
        when(mapper.updatePublishStatusIfExpected(11L, 7L, 0L, 1L)).thenReturn(1);
        assertEquals(1, service.updatePublishStatusIfExpected(11L, 7L, 0L, 1L));
        guard.rejectTopic(22L);
    }

    @Test void absentTestGuardDoesNotQueryStudio() {
        var service = new CmsActivityServiceImpl();
        var mapper = mock(CmsActivityMapper.class);
        setField(service, "cmsActivityMapper", mapper);
        when(mapper.updatePublishStatusIfExpected(22L, 7L, 0L, 1L)).thenReturn(1);
        assertEquals(1, service.updatePublishStatusIfExpected(22L, 7L, 0L, 1L));
        verifyNoInteractions(ids);
    }

    @Test void normalCmsApprovalCannotPromoteStudioIdentities() {
        var service = guarded(new AuditTaskServiceImpl());
        var mapper = mock(AuditTaskMapper.class);
        setField(service, "auditTaskMapper", mapper);
        var task = new AuditTask();
        when(mapper.selectAuditTaskById(1L)).thenReturn(task);
        var request = new AuditReviewDTO();
        request.setStatus(AuditTask.STATUS_APPROVED);
        for (String type : new String[]{AuditTask.BIZ_ACTIVITY, AuditTask.BIZ_TOPIC,
                AuditTask.BIZ_TOPIC_PROJECT_REVIEW, AuditTask.BIZ_TOPIC_SALE_REVIEW}) {
            task.setBizType(type);
            task.setBizId(AuditTask.BIZ_ACTIVITY.equals(type) ? 22L : 11L);
            assertThrows(ServiceException.class, () -> service.review(1L, 7L, request));
        }
        verify(mapper, times(4)).selectAuditTaskById(1L);
        verifyNoMoreInteractions(mapper);
    }
}
