package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicChapter;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IQuotaService;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.IUmsCreativeSquareService;
import com.chengyinhub.business.service.support.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * QA-407:每条让路线公开的发布路径都真的跑到「问答站答得出来」这道闸;已发布头与开局冻结不跑。
 *
 * <p>冻结内容取自真实编译器({@link TopicRoutePublicationCompiler#freezePublication})对真实模板的冻结结果,
 * 不手写快照 —— 字段名对不上时这里会先红。其余发布闸由各自既有测试覆盖,这里打桩放行。
 */
class AnswerableStopPublicationPathsTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long TOPIC = 10L;
    private static final long OWNER = 9L;
    private static final String REFUSAL = "「老邮局」是选择题，请至少填两个选项并选出正确答案";

    @Test void simpleDraftPublicationIsRefused() {
        Fixture f = new Fixture(unanswerable());
        f.topic.setPublishMode("simple");
        assertRefused(() -> f.service.publishDraftInternal(TOPIC, OWNER, false, "req-1"));
        f.assertNothingPublished();
        verify(f.activity, never()).ensureSelfHostActivityShell(anyLong());
    }

    @Test void professionalBundleSubmissionIsRefusedBeforeTheRouteGoesPublic() {
        Fixture f = new Fixture(unanswerable());
        assertRefused(() -> f.service.submitTopicBundle(TOPIC, OWNER, "req-2"));
        f.assertNothingPublished();
        verify(f.topics, never()).updateCmsTopic(any());
    }

    @Test void republishingAnAlreadyPublishedRouteIsChecked() {
        Fixture f = new Fixture(unanswerable());
        assertRefused(() -> f.service.publishBeforeReview(TOPIC, OWNER));
        f.assertNothingPublished();
        verify(f.topics, never()).updateCmsTopic(any());
    }

    @Test void contentSafetyHeldRepublishIsChecked() {
        Fixture f = new Fixture(unanswerable());
        f.topic.setCheckStatus(2);
        assertRefused(() -> f.service.publishBeforeReview(TOPIC, OWNER));
        f.assertNothingPublished();
    }

    /** 后台审核通过(AuditTaskServiceImpl)与商家节点过审(ChapterMerchantNodeServiceImpl)都走这一口。 */
    @Test void approvalPublicationIsRefused() {
        Fixture f = new Fixture(unanswerable());
        assertRefused(() -> f.service.publishApprovedRouteSnapshot(TOPIC));
        f.assertNothingPublished();
    }

    /** CmsTopicServiceImpl 直接发布(非草稿新建/整包重建)。 */
    @Test void directCreatePublicationIsRefused() {
        Fixture f = new Fixture(unanswerable());
        assertRefused(() -> f.service.persistCreatedRouteSnapshot(TOPIC));
        f.assertNothingPublished();
    }

    /** 评审 1:自由探索商家点位过审,别的商家的旧站答不出来不卡本次过审;路线照常发布,另记日志。 */
    @Test void merchantApprovalOfAGoodStopPassesAlthoughAnotherOldStopIsBad() {
        Fixture f = new Fixture(unanswerable(), clockTower(true));
        f.service.publishApprovedMerchantStops(TOPIC, Collections.singletonList(12L));
        verify(f.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
        verify(f.revisions).recordPublishedRevision(any());
    }

    @Test void merchantApprovalOfABadStopIsRefusedWithItsName() {
        Fixture f = new Fixture(answerable(), clockTower(false));
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class,
                () -> f.service.publishApprovedMerchantStops(TOPIC, Collections.singletonList(12L)));
        assertEquals("「钟楼」是填空题，请填写正确答案", refused.getMessage());
        f.assertNothingPublished();
    }

    /** 路线归属者自己的发布(含后台审核首发)仍查全部站。 */
    @Test void ownerPublicationStillChecksEveryStop() {
        Fixture f = new Fixture(unanswerable(), clockTower(true));
        assertRefused(() -> f.service.publishApprovedRouteSnapshot(TOPIC));
        f.assertNothingPublished();
    }

    @Test void answerableRoutePublishesOnEveryPath() {
        Fixture approval = new Fixture(answerable());
        approval.service.publishApprovedRouteSnapshot(TOPIC);
        verify(approval.topics).publishRouteSnapshot(eq(TOPIC), any(), any());

        Fixture created = new Fixture(answerable());
        assertEquals(1, created.service.persistCreatedRouteSnapshot(TOPIC));

        Fixture republish = new Fixture(answerable());
        assertTrue(republish.service.publishBeforeReview(TOPIC, OWNER));
        verify(republish.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
    }

    @Test void preflightNamesTheSameStop() {
        Fixture f = new Fixture(unanswerable());
        TopicPublicationContentGuard guard = new TopicPublicationContentGuard();
        ITopicRouteRuntimeService runtime = mock(ITopicRouteRuntimeService.class);
        when(runtime.previewPublication(any(), any(), any())).thenReturn(f.frozen);
        ReflectionTestUtils.setField(guard, "topicRouteRuntimeService", runtime);
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setRouteMode("LINEAR");
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class, () -> guard.assertFreezePreview(topic));
        assertEquals(REFUSAL, refused.getMessage());
    }

    /** 已发布路线开新局(freezePublishedJourney)按发布头原样冻结,不重查;进行中的局读自己的冻结答案,不经发布口。 */
    @Test void alreadyPublishedRouteStillStartsNewGamesUnchecked() throws Exception {
        Fixture f = new Fixture(unanswerable());
        f.topic.setPublishedConfigVersion(1L);
        f.topic.setPublishedRouteGraphJson(f.frozen);
        JsonNode restored = JSON.readTree(f.compiler.freezePublishedJourney(f.topic));
        assertEquals(3, restored.path("nodeAnswers").path("11").path("validationMethod").asInt());
        assertEquals(JSON.readTree(f.frozen).path("nodeAnswers"), restored.path("nodeAnswers"),
                "已开局/新开局读到的仍是当时冻结的那份判定字段");
    }

    // ---------------------------------------------------------------- App 传感器挑战(STOP_NOT_COMPLETABLE)

    private static final String[] SENSOR_TYPES = {"still", "steps", "audio_clip"};
    private static final String SENSOR_REFUSAL = "「老邮局」是 App 传感器挑战，现在无法完成，请换成别的玩法";

    @Test void sensorStopIsRefusedOnEveryPublicationPathAndNothingIsWritten() {
        for (String type : SENSOR_TYPES) {
            Fixture simple = new Fixture(sensor(701L, type));
            simple.topic.setPublishMode("simple");
            assertSensorRefused(type, () -> simple.service.publishDraftInternal(TOPIC, OWNER, false, "req-s"));
            simple.assertNothingPublished();
            verify(simple.activity, never()).ensureSelfHostActivityShell(anyLong());

            Fixture bundle = new Fixture(sensor(701L, type));
            assertSensorRefused(type, () -> bundle.service.submitTopicBundle(TOPIC, OWNER, "req-b"));
            bundle.assertNothingPublished();
            verify(bundle.topics, never()).updateCmsTopic(any());

            Fixture republish = new Fixture(sensor(701L, type));
            assertSensorRefused(type, () -> republish.service.publishBeforeReview(TOPIC, OWNER));
            republish.assertNothingPublished();

            Fixture held = new Fixture(sensor(701L, type));
            held.topic.setCheckStatus(2);
            assertSensorRefused(type, () -> held.service.publishBeforeReview(TOPIC, OWNER));
            held.assertNothingPublished();

            Fixture approval = new Fixture(sensor(701L, type));
            assertSensorRefused(type, () -> approval.service.publishApprovedRouteSnapshot(TOPIC));
            approval.assertNothingPublished();

            Fixture created = new Fixture(sensor(701L, type));
            assertSensorRefused(type, () -> created.service.persistCreatedRouteSnapshot(TOPIC));
            created.assertNothingPublished();

            Fixture preflight = new Fixture(sensor(701L, type));
            assertSensorRefused(type, () -> preflight.guard().assertFreezePreview(preflight.topic));
        }
    }

    @Test void mixedRouteListsTheBadQuestionAndTheSensorStop() {
        Fixture f = new Fixture(unanswerable(), sensor(702L, "steps"));
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class, () -> f.service.publishApprovedRouteSnapshot(TOPIC));
        assertEquals(REFUSAL, refused.getMessage(), "消息指名第一站");
        java.util.List<com.chengyinhub.business.domain.vo.PublicationProblem> issues =
                TopicPublicationContentException.dataOf(refused).getIssues();
        assertEquals(2, issues.size());
        assertEquals(AnswerableStopRule.CODE, issues.get(0).getCode());
        assertEquals(Long.valueOf(11L), issues.get(0).getNodeId());
        assertEquals(AnswerableStopRule.CODE_NOT_COMPLETABLE, issues.get(1).getCode());
        assertEquals(Long.valueOf(12L), issues.get(1).getNodeId());
        assertEquals("「钟楼」是 App 传感器挑战，现在无法完成，请换成别的玩法", issues.get(1).getMessage());
        f.assertNothingPublished();
    }

    @Test void merchantApprovalOfASensorStopIsRefused() {
        Fixture f = new Fixture(answerable(), sensor(702L, "still"));
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class,
                () -> f.service.publishApprovedMerchantStops(TOPIC, Collections.singletonList(12L)));
        assertEquals("「钟楼」是 App 传感器挑战，现在无法完成，请换成别的玩法", refused.getMessage());
        assertEquals(AnswerableStopRule.CODE_NOT_COMPLETABLE,
                TopicPublicationContentException.dataOf(refused).getIssues().get(0).getCode());
        f.assertNothingPublished();
    }

    @Test void merchantApprovalToleratesAndLogsAnOlderSensorStopElsewhere() {
        Fixture f = new Fixture(sensor(701L, "audio_clip"), clockTower(true));
        ch.qos.logback.classic.Logger log = (ch.qos.logback.classic.Logger)
                org.slf4j.LoggerFactory.getLogger(TopicPublicationService.class);
        ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> seen =
                new ch.qos.logback.core.read.ListAppender<>();
        seen.start();
        log.addAppender(seen);
        try {
            f.service.publishApprovedMerchantStops(TOPIC, Collections.singletonList(12L));
        } finally {
            log.detachAppender(seen);
        }
        verify(f.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
        verify(f.revisions).recordPublishedRevision(any());
        assertTrue(seen.list.stream().anyMatch(event -> event.getFormattedMessage().contains("nodeId=11")
                && event.getFormattedMessage().contains("code=" + AnswerableStopRule.CODE_NOT_COMPLETABLE)),
                "别人的旧传感器站照常发布并记一条日志");
    }

    /** 自由探索(非纯内容):站点与通关由章节核销判定,传感器站照常发布;判据由 PureContentExploreService 给出。 */
    @Test void freeExploreRouteCompletedByRedemptionStillPublishesItsSensorStop() {
        for (String type : SENSOR_TYPES) {
            Fixture f = new Fixture(sensor(701L, type));
            f.byRedemption(true);
            f.topic.setPublishMode("simple");
            f.service.publishDraftInternal(TOPIC, OWNER, false, "req-fe");
            verify(f.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
            assertDoesNotThrow(() -> f.guard().assertFreezePreview(f.topic));
        }
        Fixture merchant = new Fixture(answerable(), sensor(702L, "steps"));
        merchant.byRedemption(true);
        merchant.service.publishApprovedMerchantStops(TOPIC, Collections.singletonList(12L));
        verify(merchant.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
        Fixture pure = new Fixture(sensor(701L, "steps"));
        pure.byRedemption(false);
        assertSensorRefused("steps", () -> pure.service.publishApprovedRouteSnapshot(TOPIC));
    }

    @Test void photoFilterAndQuietHoldStopsStillPublish() {
        CmsMemberTemplate filter = new CmsMemberTemplate();
        filter.setId(701L); filter.setValidationMethod(2);
        filter.setSensorType("filter_shot"); filter.setSensorConfig("{\"filterStyle\":\"night_vision\"}");
        Fixture photo = new Fixture(filter);
        photo.service.publishApprovedRouteSnapshot(TOPIC);
        verify(photo.topics).publishRouteSnapshot(eq(TOPIC), any(), any());

        CmsMemberTemplate quiet = new CmsMemberTemplate();
        quiet.setId(701L); quiet.setValidationMethod(5);
        quiet.setAdvancedConfigJson("{\"schemaVersion\":1,\"quietHold\":{\"enabled\":true,\"seconds\":15}}");
        Fixture hold = new Fixture(quiet);
        hold.service.publishApprovedRouteSnapshot(TOPIC);
        verify(hold.topics).publishRouteSnapshot(eq(TOPIC), any(), any());
    }

    /** 已发布、早就带传感器站的路线:新局按发布头原样冻结(不重查),判定字段不变;进行中的局读自己的冻结副本。 */
    @Test void alreadyPublishedRouteWithASensorStopStillStartsGamesUnchecked() throws Exception {
        Fixture f = new Fixture(sensor(701L, "steps"));
        f.topic.setPublishedConfigVersion(1L);
        f.topic.setPublishedRouteGraphJson(f.frozen);
        JsonNode restored = JSON.readTree(f.compiler.freezePublishedJourney(f.topic));
        JsonNode answer = restored.path("nodeAnswers").path("11");
        assertEquals(7, answer.path("validationMethod").asInt());
        assertEquals("steps", answer.path("sensorType").asText());
        assertEquals(JSON.readTree(f.frozen).path("nodeAnswers"), restored.path("nodeAnswers"));
        f.assertNothingPublished();
    }

    private static void assertSensorRefused(String type, org.junit.jupiter.api.function.Executable publication) {
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class, publication, type);
        assertEquals(SENSOR_REFUSAL, refused.getMessage(), type);
        com.chengyinhub.business.domain.vo.PublicationProblem issue =
                TopicPublicationContentException.dataOf(refused).getIssues().get(0);
        assertEquals(AnswerableStopRule.CODE_NOT_COMPLETABLE, issue.getCode(), type);
        assertEquals(Long.valueOf(11L), issue.getNodeId(), type);
        assertEquals("nodes[nodeId=11].template", issue.getField(), type);
    }

    private static CmsMemberTemplate sensor(long id, String type) {
        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setId(id);
        template.setValidationMethod(7);
        template.setSensorType(type);
        template.setSensorConfig("still".equals(type) ? "{\"durationSec\":30}"
                : "steps".equals(type) ? "{\"targetSteps\":120,\"windowSec\":300}" : "{\"minDurationSec\":5}");
        return template;
    }

    private static void assertRefused(org.junit.jupiter.api.function.Executable publication) {
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class, publication);
        assertEquals(REFUSAL, refused.getMessage());
        assertEquals(AnswerableStopRule.CODE,
                TopicPublicationContentException.dataOf(refused).getIssues().get(0).getCode());
        assertEquals(Long.valueOf(11L), TopicPublicationContentException.dataOf(refused).getIssues().get(0).getNodeId());
    }

    private static CmsMemberTemplate unanswerable() {
        CmsMemberTemplate template = answerable();
        template.setQuestionB("");
        return template;
    }

    private static CmsMemberTemplate answerable() {
        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setId(701L);
        template.setValidationMethod(3);
        template.setQuestionName("邮局门口的是什么?");
        template.setQuestionA("邮筒");
        template.setQuestionB("信封");
        template.setCorrectAnswer("B");
        return template;
    }

    private static CmsMemberTemplate clockTower(boolean answerable) {
        CmsMemberTemplate template = new CmsMemberTemplate();
        template.setId(702L);
        template.setValidationMethod(1);
        if (answerable) template.setQuestionAnswer("1908");
        return template;
    }

    private static final class Fixture {
        final TopicPublicationService service = new TopicPublicationService();
        final CmsTopicMapper topics = mock(CmsTopicMapper.class);
        final IQuotaService quota = mock(IQuotaService.class);
        final IAuditTaskService audit = mock(IAuditTaskService.class);
        final TopicSelfHostActivityService activity = mock(TopicSelfHostActivityService.class);
        final com.chengyinhub.business.service.ITopicContentRevisionService revisions =
                mock(com.chengyinhub.business.service.ITopicContentRevisionService.class);
        final CmsTopic topic = new CmsTopic();
        final TopicRoutePublicationCompiler compiler;
        final String frozen;

        Fixture(CmsMemberTemplate template) {
            this(template, null);
        }

        /** @param second 非 null 时再挂一站「钟楼」(节点 12),模拟另一位商家的站。 */
        Fixture(CmsMemberTemplate template, CmsMemberTemplate second) {
            topic.setId(TOPIC);
            topic.setMemberId(OWNER);
            topic.setStatus(1);
            topic.setUserStatus(1);
            topic.setRouteMode("LINEAR");
            topic.setName("城南邮路");
            CmsTopicNode node = new CmsTopicNode();
            node.setId(11L); node.setTopicId(TOPIC); node.setChapterId(20L); node.setTemplateId(701L);
            node.setStatus(1L); node.setName("老邮局");
            CmsTopicChapter chapter = new CmsTopicChapter();
            chapter.setId(20L); chapter.setTopicId(TOPIC);
            CmsTopicNodeMapper nodes = mock(CmsTopicNodeMapper.class);
            CmsTopicChapterMapper chapters = mock(CmsTopicChapterMapper.class);
            CmsMemberTemplateMapper templates = mock(CmsMemberTemplateMapper.class);
            ThemeStateKeyMapper keys = mock(ThemeStateKeyMapper.class);
            java.util.List<CmsTopicNode> liveNodes = new java.util.ArrayList<>(Collections.singletonList(node));
            java.util.List<CmsMemberTemplate> liveTemplates = new java.util.ArrayList<>(Collections.singletonList(template));
            if (second != null) {
                CmsTopicNode other = new CmsTopicNode();
                other.setId(12L); other.setTopicId(TOPIC); other.setChapterId(20L); other.setTemplateId(second.getId());
                other.setStatus(1L); other.setName("钟楼");
                liveNodes.add(other);
                liveTemplates.add(second);
            }
            when(nodes.selectCmsTopicNodeList(any())).thenReturn(liveNodes);
            when(chapters.selectCmsTopicChapterList(any())).thenReturn(Collections.singletonList(chapter));
            when(templates.selectCmsMemberTemplateByIds(any())).thenReturn(liveTemplates);
            when(keys.selectByTopicId(TOPIC)).thenReturn(Collections.emptyList());
            compiler = new TopicRoutePublicationCompiler(nodes, templates, chapters, keys, Clock.systemUTC(), JSON,
                    new TopicRouteConfigValidator(), mock(CmsTopicMapper.class));
            frozen = compiler.freezePublication(topic, null);

            when(topics.selectCmsTopicById(TOPIC)).thenReturn(topic);
            when(topics.selectCmsTopicByIdForUpdate(TOPIC)).thenReturn(topic);
            when(topics.clearDraftIfDraft(TOPIC)).thenReturn(1);
            when(topics.publishRouteSnapshot(eq(TOPIC), any(), any())).thenReturn(1);
            when(topics.updateCmsTopic(any())).thenReturn(1);
            TopicBundleReviewService bundle = mock(TopicBundleReviewService.class);
            when(bundle.freezeForSubmission(eq(TOPIC), eq(OWNER), any()))
                    .thenReturn(new TopicBundleReviewService.Submission("bundle-snapshot", Collections.emptyList()));
            when(audit.submitOrRefreshTopicBundle(TOPIC, OWNER, "bundle-snapshot")).thenReturn(12L);
            AuditTask task = new AuditTask();
            task.setStatus(AuditTask.STATUS_PENDING);
            when(audit.selectAuditTaskById(12L)).thenReturn(task);
            TopicSupplyReviewService supply = mock(TopicSupplyReviewService.class);
            when(supply.lockTopic(TOPIC)).thenReturn(topic);
            CommercialTopicPolicy commercial = mock(CommercialTopicPolicy.class);
            when(commercial.evaluate(TOPIC)).thenReturn(CommercialTopicPolicy.Evaluation.ugc());

            // 其余发布闸各有既有测试;这里只放行,让发布走到真实写口 persistRouteSnapshot。
            TopicPublicationContentGuard guard = mock(TopicPublicationContentGuard.class);
            when(guard.normalizedBranchRouteForPublish(any(), any())).thenReturn(frozen);
            ThemeStateKeyService keyService = mock(ThemeStateKeyService.class);
            when(keyService.listCurrentDeclarations(TOPIC)).thenReturn(Collections.emptyList());
            ReflectionTestUtils.setField(service, "topicRouteRuntimeService", mock(ITopicRouteRuntimeService.class));
            ReflectionTestUtils.setField(service, "themeStateKeyService", keyService);
            ReflectionTestUtils.setField(service, "publicationContentGuard", guard);
            ReflectionTestUtils.setField(service, "cmsTopicMapper", topics);
            ReflectionTestUtils.setField(service, "quotaService", quota);
            ReflectionTestUtils.setField(service, "auditTaskService", audit);
            ReflectionTestUtils.setField(service, "topicBundleReviewService", bundle);
            ReflectionTestUtils.setField(service, "supplyReviewService", supply);
            ReflectionTestUtils.setField(service, "commercialTopicPolicy", commercial);
            ReflectionTestUtils.setField(service, "settlementDebtLedger", mock(SettlementDebtLedger.class));
            ReflectionTestUtils.setField(service, "umsCreativeSquareService", mock(IUmsCreativeSquareService.class));
            ReflectionTestUtils.setField(service, "selfHostActivityService", activity);
            ReflectionTestUtils.setField(service, "mediaPublicationGuard", mock(AppMediaPublicationGuard.class));
            when(revisions.recordPublishedRevision(any())).thenAnswer(call -> {
                com.chengyinhub.business.domain.CmsTopicContentRevision row = new com.chengyinhub.business.domain.CmsTopicContentRevision();
                row.setTopicId(TOPIC); row.setRevisionNo(1L); row.setContentSha256("sha");
                return com.chengyinhub.business.domain.dto.TopicContentRevisionWriteResult.recorded(row);
            });
            ReflectionTestUtils.setField(service, "contentRevisionService", revisions);
        }

        final PureContentExploreService explore = mock(PureContentExploreService.class);

        /** 自由探索非纯内容(章节核销完成)= true;写口与预检读同一个判据。 */
        void byRedemption(boolean value) {
            when(explore.stopsCompleteByRedemption(any())).thenReturn(value);
            ReflectionTestUtils.setField(service, "pureContentExploreService", explore);
        }

        /** 真实预检:冻结预演打桩成同一份冻结快照。 */
        TopicPublicationContentGuard guard() {
            TopicPublicationContentGuard guard = new TopicPublicationContentGuard();
            ITopicRouteRuntimeService runtime = mock(ITopicRouteRuntimeService.class);
            when(runtime.previewPublication(any(), any(), any())).thenReturn(frozen);
            ReflectionTestUtils.setField(guard, "topicRouteRuntimeService", runtime);
            ReflectionTestUtils.setField(guard, "pureContentExploreService", explore);
            return guard;
        }

        void assertNothingPublished() {
            verify(topics, never()).publishRouteSnapshot(any(), any(), any());
            verify(revisions, never()).recordPublishedRevision(any());
        }
    }
}
