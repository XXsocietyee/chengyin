package com.chengyinhub.business.service.trusted;

import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CoopClubApply;
import com.chengyinhub.business.domain.CoopInvite;
import com.chengyinhub.business.domain.CoopOrder;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubLeader;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CoopClubApplyMapper;
import com.chengyinhub.business.mapper.CoopInviteMapper;
import com.chengyinhub.business.mapper.CoopOrderMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.ITrustedPublisherService.Outcome;
import com.chengyinhub.business.service.impl.TrustedPublisherServiceImpl;
import com.chengyinhub.business.service.support.CommercialTopicPolicy;
import com.chengyinhub.business.service.support.TrustedPublisherList;
import com.chengyinhub.business.service.support.TrustedPublisherPolicy.Denial;
import com.chengyinhub.common.constant.ProductType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 服务层:事实从库里的哪一列/哪张表来,逐条单独拿掉 ⇒ 人工,且 approve 零调用。会员号与主题号全是合成值。
 */
class TrustedPublisherServiceImplTest {

    static final long TOPIC = 9301L, OWNER = 7101L, STAFF = 7102L, TASK = 55L, SALE_TASK = 56L;

    CmsTopicMapper topicMapper;
    AuditTaskMapper auditTaskMapper;
    CoopInviteMapper inviteMapper;
    CoopClubApplyMapper applyMapper;
    CoopOrderMapper orderMapper;
    CommercialTopicPolicy commercial;
    IAuditTaskService audit;
    ClubMapper clubMapper;
    ClubLeaderMapper leaderMapper;
    CmsTopic topic;
    List<AuditTask> publicationTasks;
    List<AuditTask> contentTasks;

    @BeforeEach
    void setUp() {
        topicMapper = mock(CmsTopicMapper.class);
        auditTaskMapper = mock(AuditTaskMapper.class);
        inviteMapper = mock(CoopInviteMapper.class);
        applyMapper = mock(CoopClubApplyMapper.class);
        orderMapper = mock(CoopOrderMapper.class);
        commercial = mock(CommercialTopicPolicy.class);
        audit = mock(IAuditTaskService.class);
        clubMapper = mock(ClubMapper.class);
        leaderMapper = mock(ClubLeaderMapper.class);
        topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setMemberId(OWNER);
        topic.setProductType(ProductType.ORIENTEERING);
        topic.setSelfPlay(1);
        topic.setSelfPlayPrice(new BigDecimal("29.00"));
        topic.setLifecycle(7);
        topic.setStatus(1);
        topic.setCheckStatus(1);
        topic.setDelFlag(0);
        publicationTasks = new ArrayList<>(List.of(task(AuditTask.BIZ_TOPIC_PROJECT_REVIEW, "commercial_review")));
        contentTasks = new ArrayList<>();
        when(auditTaskMapper.selectTopicPublicationTasksForUpdate(TOPIC)).thenAnswer(i -> publicationTasks);
        when(auditTaskMapper.selectAuditTaskList(any(AuditTask.class))).thenAnswer(i -> contentTasks);
        when(topicMapper.selectCmsTopicByIdForUpdate(TOPIC)).thenAnswer(i -> topic);
        when(topicMapper.selectReviewFlag(TOPIC)).thenReturn(0);
        when(commercial.evaluate(TOPIC)).thenReturn(CommercialTopicPolicy.Evaluation.ugc());
        when(inviteMapper.selectCoopInviteList(any(CoopInvite.class))).thenReturn(Collections.emptyList());
        when(applyMapper.selectCoopClubApplyList(any(CoopClubApply.class))).thenReturn(Collections.emptyList());
        when(orderMapper.selectEffectiveOrdersByTopicId(TOPIC)).thenReturn(Collections.emptyList());
        // 模拟人工通过同一段后果:立项通过 → PRICING 且以已存自玩价提交开售审核;开售通过 → SELLING。
        when(audit.approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong())).thenAnswer(i -> {
            long id = i.getArgument(0);
            publicationTasks.removeIf(t -> t.getId() == id);
            if (id == TASK && createsSaleTask) {
                topic.setLifecycle(2);
                AuditTask sale = task(AuditTask.BIZ_TOPIC_SALE_REVIEW, "commercial_review");
                sale.setId(SALE_TASK);
                publicationTasks.add(sale);
            } else if (id == TASK) {
                topic.setLifecycle(2);
            } else if (id == SALE_TASK) {
                topic.setLifecycle(3);
            }
            return true;
        });
    }

    /** false = 立项通过后没有生成开售审核单(开售这一步失败的形状)。 */
    boolean createsSaleTask = true;

    static AuditTask task(String bizType, String source) {
        AuditTask t = new AuditTask();
        t.setId(bizType.equals(AuditTask.BIZ_TOPIC) ? 77L : TASK);
        t.setBizType(bizType);
        t.setBizId(TOPIC);
        t.setSourceType(source);
        t.setStatus(AuditTask.STATUS_PENDING);
        t.setSubmitterId(OWNER);
        return t;
    }

    TrustedPublisherServiceImpl service(String list) {
        return new TrustedPublisherServiceImpl(new TrustedPublisherList(list), topicMapper, auditTaskMapper,
                inviteMapper, applyMapper, orderMapper, commercial, audit, clubMapper, leaderMapper);
    }

    void assertManual(Denial expected, Consumer<TrustedPublisherServiceImplTest> breakOne) {
        breakOne.accept(this);
        Outcome out = service(OWNER + "").afterPublish(TOPIC, OWNER);
        assertFalse(out.isApproved());
        assertEquals(expected, out.getDenial());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }

    @Test
    void oneCallApprovesProjectThenTheSaleReviewItCreated() {
        Outcome out = service(OWNER + "").afterPublish(TOPIC, OWNER);
        assertTrue(out.isApproved());
        assertEquals(SALE_TASK, out.getTaskId());
        verify(audit).approveCommercialReviewForTrustedPublisher(TASK, TOPIC, OWNER);
        verify(audit).approveCommercialReviewForTrustedPublisher(SALE_TASK, TOPIC, OWNER);
        assertEquals(3, topic.getLifecycle());
    }

    @Test
    void saleStepNotPossibleRollsTheWholePublishStepBack() {
        createsSaleTask = false;
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class,
                () -> service(OWNER + "").afterPublish(TOPIC, OWNER), "抛出 ⇒ 事务整笔回滚,立项单留给人工");
    }

    @Test
    void saleTaskSubmittedBySomeoneElseIsLeftForTheWebAdmin() {
        topic.setLifecycle(2);
        publicationTasks.clear();
        AuditTask sale = task(AuditTask.BIZ_TOPIC_SALE_REVIEW, "commercial_review");
        sale.setSubmitterId(1L);
        publicationTasks.add(sale);
        Outcome out = service(OWNER + "").afterPriceConfirm(TOPIC, OWNER);
        assertFalse(out.isApproved());
        assertEquals(Denial.ACTOR_NOT_OWNER, out.getDenial());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }

    @Test
    void emptyListTouchesNothing() {
        Outcome publish = service("").afterPublish(TOPIC, OWNER);
        Outcome price = service("").afterPriceConfirm(TOPIC, OWNER);
        assertEquals(Denial.FEATURE_OFF, publish.getDenial());
        assertEquals(Denial.FEATURE_OFF, price.getDenial());
        assertFalse(service("").isTrustedSaleReplay(TOPIC, OWNER, BigDecimal.TEN));
        verifyNoInteractions(topicMapper, auditTaskMapper, inviteMapper, applyMapper, orderMapper, commercial, audit);
    }

    @Test
    void notListedTakesNoLocks() {
        Outcome out = service("999").afterPublish(TOPIC, OWNER);
        assertEquals(Denial.ACTOR_NOT_LISTED, out.getDenial());
        verifyNoInteractions(topicMapper, auditTaskMapper, audit);
    }

    @Test void employeeActingForTheShop() {
        // 员工在名单里也不行:actor≠owner。
        breakAndAssert(Denial.ACTOR_NOT_OWNER, STAFF + "," + OWNER, STAFF);
    }
    @Test void freeExploreProduct() { assertManual(Denial.NOT_ORIENTEERING, t -> t.topic.setProductType(ProductType.FREE_EXPLORE)); }
    @Test void selfPlayOff() { assertManual(Denial.NO_PAID_SELF_PLAY, t -> t.topic.setSelfPlay(0)); }
    @Test void selfPlayFree() { assertManual(Denial.NO_PAID_SELF_PLAY, t -> t.topic.setSelfPlayPrice(BigDecimal.ZERO)); }
    @Test void merchantPool() { assertManual(Denial.MERCHANT_INVOLVED, t -> t.topic.setMerchantStatus(1)); }
    @Test void merchantSupplyOffer() {
        assertManual(Denial.MERCHANT_INVOLVED, t -> when(t.commercial.evaluate(TOPIC))
                .thenReturn(CommercialTopicPolicy.Evaluation.commercial("merchantSupply", 1L)));
    }
    @Test void someoneElsesClub() {
        assertManual(Denial.CLUB_INVOLVED, t -> { t.topic.setClubId(701L); t.ownClub(701L, OTHER_MEMBER, true); });
    }
    @Test void ownClubButNoLongerAnActiveLeader() {
        assertManual(Denial.CLUB_INVOLVED, t -> { t.topic.setClubId(701L); t.ownClub(701L, OWNER, false); });
    }
    @Test void unknownClub() { assertManual(Denial.CLUB_INVOLVED, t -> t.topic.setClubId(701L)); }

    @Test
    void thePublishersOwnClubIsNotAnotherParty() {
        // 与 finalizeForSale 的 P-01 主办方判定同一口径:俱乐部归发布者本人且本人是在任主理人。
        topic.setClubId(701L);
        ownClub(701L, OWNER, true);
        assertTrue(service(OWNER + "").afterPublish(TOPIC, OWNER).isApproved());
    }

    static final long OTHER_MEMBER = 7199L;

    void ownClub(long clubId, long clubOwner, boolean activeLeader) {
        Club club = new Club();
        club.setId(clubId);
        club.setMemberId(clubOwner);
        club.setDelFlag(0);
        when(clubMapper.selectClubById(clubId)).thenReturn(club);
        ClubLeader leader = new ClubLeader();
        leader.setStatus(activeLeader ? 1 : 0);
        when(leaderMapper.selectClubLeaderByMemberId(clubOwner)).thenReturn(leader);
    }
    @Test void openClubPool() { assertManual(Denial.CLUB_INVOLVED, t -> t.topic.setOpenClubPool(1)); }
    @Test void clubApplication() {
        assertManual(Denial.CLUB_INVOLVED, t -> when(t.applyMapper.selectCoopClubApplyList(any(CoopClubApply.class)))
                .thenReturn(List.of(new CoopClubApply())));
    }
    @Test void coopInvite() {
        assertManual(Denial.COOPERATION_INVOLVED, t -> when(t.inviteMapper.selectCoopInviteList(any(CoopInvite.class)))
                .thenReturn(List.of(new CoopInvite())));
    }
    @Test void coopOrder() {
        assertManual(Denial.COOPERATION_INVOLVED, t -> when(t.orderMapper.selectEffectiveOrdersByTopicId(TOPIC))
                .thenReturn(List.of(new CoopOrder())));
    }
    @Test void recruitDeadline() { assertManual(Denial.RECRUITING, t -> t.topic.setRecruitDeadline(new Date())); }
    @Test void recruitingChapter() {
        assertManual(Denial.RECRUITING, t -> when(t.commercial.evaluate(TOPIC))
                .thenReturn(CommercialTopicPolicy.Evaluation.commercial("recruitmentOpen", 3L)));
    }
    @Test void paidEventTicket() {
        assertManual(Denial.PAID_EVENT_TICKETS, t -> when(t.commercial.evaluate(TOPIC))
                .thenReturn(CommercialTopicPolicy.Evaluation.commercial("paidTicket", 4L)));
    }
    @Test void contentSafetyHold() { assertManual(Denial.CONTENT_SAFETY_HOLD, t -> t.topic.setCheckStatus(2)); }
    @Test void openReport() { assertManual(Denial.OPEN_REPORT, t -> t.contentTasks.add(task(AuditTask.BIZ_TOPIC, AuditTask.SOURCE_REPORT))); }
    @Test void reviewFlag() { assertManual(Denial.TEXT_FLAGGED_FOR_CHECK, t -> when(t.topicMapper.selectReviewFlag(TOPIC)).thenReturn(1)); }
    @Test void openSpotCheck() { assertManual(Denial.TEXT_FLAGGED_FOR_CHECK, t -> t.contentTasks.add(task(AuditTask.BIZ_TOPIC, "post_review_flag"))); }

    @Test
    void ordinaryContentPostReviewDoesNotBlockAndIsLeftOpen() {
        // 规则 5:专业主题先公开后审的内容审核单留给后台,不算待复核标记,也不被本服务处理。
        contentTasks.add(task(AuditTask.BIZ_TOPIC, "topic_bundle_v2"));
        assertTrue(service(OWNER + "").afterPublish(TOPIC, OWNER).isApproved());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(77L, TOPIC, OWNER);
    }

    @Test
    void noPendingTaskOrWrongLifecycleDoesNothing() {
        topic.setLifecycle(2);
        assertNull(service(OWNER + "").afterPublish(TOPIC, OWNER).getDenial());
        topic.setLifecycle(7);
        publicationTasks.clear();
        assertNull(service(OWNER + "").afterPublish(TOPIC, OWNER).getDenial());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }

    @Test
    void confirmPathUsesTheSameSaleEntryWithoutNeedingAnythingElse() {
        // 立项早先由后台人工通过、开售单由 /pricing/confirm 提交:同一个开售入口自动通过。
        topic.setLifecycle(2);
        publicationTasks.clear();
        AuditTask sale = task(AuditTask.BIZ_TOPIC_SALE_REVIEW, "commercial_review");
        sale.setId(SALE_TASK);
        publicationTasks.add(sale);
        assertTrue(service(OWNER + "").afterPriceConfirm(TOPIC, OWNER).isApproved());
        verify(audit).approveCommercialReviewForTrustedPublisher(SALE_TASK, TOPIC, OWNER);
    }

    @Test
    void saleStepAppliesTheSameRules() {
        topic.setLifecycle(2);
        topic.setFeePlatformRate(new BigDecimal("0.10"));
        topic.setCheckStatus(2);
        publicationTasks.clear();
        publicationTasks.add(task(AuditTask.BIZ_TOPIC_SALE_REVIEW, "commercial_review"));
        assertEquals(Denial.CONTENT_SAFETY_HOLD, service(OWNER + "").afterPriceConfirm(TOPIC, OWNER).getDenial());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }

    @Test
    void routeOnSaleIsNeverReapprovedByThisService() {
        // 规则 7:在售(SELLING)时既不处理立项也不处理开售;改价/结构已被编辑窗口冻结,文案改动走内容后审。
        topic.setLifecycle(3);
        topic.setFeePlatformRate(new BigDecimal("0.10"));
        publicationTasks.add(task(AuditTask.BIZ_TOPIC_SALE_REVIEW, "commercial_review"));
        assertFalse(service(OWNER + "").afterPublish(TOPIC, OWNER).isApproved());
        assertFalse(service(OWNER + "").afterPriceConfirm(TOPIC, OWNER).isApproved());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }

    private void breakAndAssert(Denial expected, String list, long actor) {
        Outcome out = service(list).afterPublish(TOPIC, actor);
        assertEquals(expected, out.getDenial());
        verify(audit, never()).approveCommercialReviewForTrustedPublisher(anyLong(), anyLong(), anyLong());
    }
}
