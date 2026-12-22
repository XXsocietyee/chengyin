package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AuditTask;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CoopClubApply;
import com.chengyinhub.business.domain.CoopInvite;
import com.chengyinhub.business.domain.enums.TopicLifecycleState;
import com.chengyinhub.business.mapper.AuditTaskMapper;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CoopClubApplyMapper;
import com.chengyinhub.business.mapper.CoopInviteMapper;
import com.chengyinhub.business.mapper.CoopOrderMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.ITrustedPublisherService;
import com.chengyinhub.business.service.support.CommercialTopicPolicy;
import com.chengyinhub.business.service.support.TrustedPublisherList;
import com.chengyinhub.business.service.support.TrustedPublisherPolicy;
import com.chengyinhub.business.util.TopicContentSafetyHold;
import com.chengyinhub.common.constant.ProductType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;

/**
 * 可信发布者自动通过(见 {@link ITrustedPublisherService})。只做两件事:
 * <ol>
 *   <li>在与后台人工审核相同的锁序下读齐事实,交给 {@link TrustedPublisherPolicy} 判定;</li>
 *   <li>全部成立时调用 {@link IAuditTaskService#approveCommercialReviewForTrustedPublisher},
 *       它写 TRUSTED_PUBLISHER 时间线并执行与人工通过完全相同的生命周期后果。</li>
 * </ol>
 * 不跳过任何既有闸:实名、地板价、计酬、售卖时间、内容检查、额度都在发布/锁价时照常执行;
 * 开售仍由 finalizeForSale 做全部终检。内容后审(BIZ_TOPIC)不在这里处理,仍留给后台。
 */
@Service
public class TrustedPublisherServiceImpl implements ITrustedPublisherService {

    private static final Logger log = LoggerFactory.getLogger(TrustedPublisherServiceImpl.class);

    /** 专业主题「先公开后审」的常规内容后审单;它留给后台,不算待复核标记(规则 5)。 */
    static final String SOURCE_TOPIC_BUNDLE = "topic_bundle_v2";

    private final TrustedPublisherList list;
    private final CmsTopicMapper topicMapper;
    private final AuditTaskMapper auditTaskMapper;
    private final CoopInviteMapper coopInviteMapper;
    private final CoopClubApplyMapper coopClubApplyMapper;
    private final CoopOrderMapper coopOrderMapper;
    private final CommercialTopicPolicy commercialTopicPolicy;
    private final IAuditTaskService auditTaskService;
    private final ClubMapper clubMapper;
    private final ClubLeaderMapper clubLeaderMapper;

    public TrustedPublisherServiceImpl(TrustedPublisherList list, CmsTopicMapper topicMapper,
                                       AuditTaskMapper auditTaskMapper, CoopInviteMapper coopInviteMapper,
                                       CoopClubApplyMapper coopClubApplyMapper, CoopOrderMapper coopOrderMapper,
                                       CommercialTopicPolicy commercialTopicPolicy,
                                       IAuditTaskService auditTaskService,
                                       ClubMapper clubMapper, ClubLeaderMapper clubLeaderMapper) {
        this.list = list;
        this.topicMapper = topicMapper;
        this.auditTaskMapper = auditTaskMapper;
        this.coopInviteMapper = coopInviteMapper;
        this.coopClubApplyMapper = coopClubApplyMapper;
        this.coopOrderMapper = coopOrderMapper;
        this.commercialTopicPolicy = commercialTopicPolicy;
        this.auditTaskService = auditTaskService;
        this.clubMapper = clubMapper;
        this.clubLeaderMapper = clubLeaderMapper;
    }

    @Override
    public boolean isEnabled() {
        return list.isEnabled();
    }

    /**
     * 发布后一步到位:立项审核通过 → 立项后果(PRICING + 以已存自玩价提交开售审核,与后台人工通过同一段代码)
     * → 开售审核通过 → finalizeForSale。全部在本事务内;开售这一步被拒(例如缺 saleEndAt)时整笔回滚,
     * 主题停在「立项待审」,立项审核单留给后台人工 —— 不会出现立项已过、开售半截的状态。
     * 没有确认终价时 fee_platform_rate 为空,与人工路径一致:通行证可打开,单买自玩票仍被收款闸拒绝。
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public Outcome afterPublish(Long topicId, Long actorMemberId) {
        Outcome project = approveIfTrusted(topicId, actorMemberId, AuditTask.BIZ_TOPIC_PROJECT_REVIEW,
                TopicLifecycleState.PENDING_REVIEW);
        if (!project.isApproved()) return project;
        Outcome sale = approveSaleIfTrusted(topicId, actorMemberId);
        if (!sale.isApproved()) {
            // 立项已在本事务里通过,开售却没成:抛出让整笔回滚,不留半截。
            throw new IllegalStateException("可信发布开售未完成,已整体回滚,保留人工立项审核: "
                    + (sale.getDenial() == null ? "开售审核单未就绪" : sale.getDenial().name()));
        }
        return sale;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Outcome afterPriceConfirm(Long topicId, Long actorMemberId) {
        return approveSaleIfTrusted(topicId, actorMemberId);
    }

    /**
     * 开售审核自动通过的唯一入口:不论这张单是立项通过时自动提交的,还是 /pricing/confirm 提交的,都只走这里。
     * 条件不全(含单子不是本人提交,例如后台代提交)⇒ 不动,留给后台人工。
     */
    private Outcome approveSaleIfTrusted(Long topicId, Long actorMemberId) {
        return approveIfTrusted(topicId, actorMemberId, AuditTask.BIZ_TOPIC_SALE_REVIEW, TopicLifecycleState.PRICING);
    }

    private Outcome approveIfTrusted(Long topicId, Long actorMemberId, String bizType, TopicLifecycleState expected) {
        // 名单为空:不读库、不加锁,与没有本功能完全一致。
        if (!list.isEnabled()) return Outcome.off();
        if (topicId == null || topicId <= 0L) return Outcome.nothingPending();
        // 名单外的人不加任何锁,直接回人工(并发与性能上都与今天一致)。
        if (!list.contains(actorMemberId)) {
            return Outcome.manual(TrustedPublisherPolicy.Denial.ACTOR_NOT_LISTED, null);
        }
        // 与后台 review() 同一锁序:先锁发布类未结审核单,再锁主题行。双击/两台设备在这里串行。
        List<AuditTask> open = auditTaskMapper.selectTopicPublicationTasksForUpdate(topicId);
        CmsTopic topic = topicMapper.selectCmsTopicByIdForUpdate(topicId);
        if (topic == null || Integer.valueOf(2).equals(topic.getDelFlag())) return Outcome.nothingPending();
        if (!Integer.valueOf(expected.getCode()).equals(topic.getLifecycle())) return Outcome.nothingPending();
        AuditTask task = pending(open, bizType);
        if (task == null) return Outcome.nothingPending();
        if (actorMemberId == null || !actorMemberId.equals(task.getSubmitterId())) {
            // 不是本人提交的单(后台代提交等):交给后台人工,不自动处理。
            return Outcome.manual(TrustedPublisherPolicy.Denial.ACTOR_NOT_OWNER, task.getId());
        }
        TrustedPublisherPolicy.Facts facts = facts(topic, actorMemberId);
        TrustedPublisherPolicy.Denial denial = TrustedPublisherPolicy.check(facts);
        if (denial != null) {
            log.info("trusted publisher: manual review topicId={} bizType={} reason={}", topicId, bizType, denial);
            return Outcome.manual(denial, task.getId());
        }
        boolean approved = auditTaskService.approveCommercialReviewForTrustedPublisher(task.getId(), topicId, actorMemberId);
        if (!approved) return Outcome.nothingPending();
        log.info("trusted publisher: approved topicId={} bizType={} taskId={}", topicId, bizType, task.getId());
        return Outcome.approved(task.getId());
    }

    @Override
    public boolean approvedByTrustedPublisher(Long topicId, Long actorMemberId, String bizType) {
        if (!list.isEnabled() || topicId == null || actorMemberId == null || bizType == null) return false;
        AuditTask query = new AuditTask();
        query.setBizType(bizType);
        query.setBizId(topicId);
        List<AuditTask> tasks = auditTaskMapper.selectAuditTaskList(query);
        AuditTask latest = null;
        if (tasks != null) for (AuditTask t : tasks) {
            if (t != null && (latest == null || t.getId() > latest.getId())) latest = t;
        }
        if (latest == null || !AuditTask.STATUS_APPROVED.equals(latest.getStatus())) return false;
        List<com.chengyinhub.business.domain.AuditRecord> records = auditTaskService.listAuditRecords(latest.getId());
        if (records != null) for (com.chengyinhub.business.domain.AuditRecord r : records) {
            if (r != null && AuditTaskServiceImpl.REASON_TRUSTED_PUBLISHER.equals(r.getReasonCode())
                    && actorMemberId.equals(r.getOperatorId())) {
                return true;
            }
        }
        return false;
    }

    @Override
    public boolean isTrustedSaleReplay(Long topicId, Long actorMemberId, java.math.BigDecimal selfPrice) {
        if (!list.isEnabled() || !list.contains(actorMemberId) || topicId == null || selfPrice == null) return false;
        CmsTopic topic = topicMapper.selectCmsTopicById(topicId);
        if (topic == null || !actorMemberId.equals(topic.getMemberId())
                || !Integer.valueOf(TopicLifecycleState.SELLING.getCode()).equals(topic.getLifecycle())
                || topic.getSelfPlayPrice() == null || topic.getSelfPlayPrice().compareTo(selfPrice) != 0) {
            return false;
        }
        return approvedByTrustedPublisher(topicId, actorMemberId, AuditTask.BIZ_TOPIC_SALE_REVIEW);
    }

    private static AuditTask pending(Collection<AuditTask> tasks, String bizType) {
        if (tasks == null) return null;
        for (AuditTask t : tasks) {
            if (t != null && bizType.equals(t.getBizType()) && AuditTask.STATUS_PENDING.equals(t.getStatus())) return t;
        }
        return null;
    }

    /** 在已持有的锁下读齐全部事实;任何一项读不到都按「涉及」处理(失败关闭 = 人工)。 */
    TrustedPublisherPolicy.Facts facts(CmsTopic topic, Long actorMemberId) {
        Long topicId = topic.getId();
        TrustedPublisherPolicy.Facts f = new TrustedPublisherPolicy.Facts();
        f.featureEnabled = list.isEnabled();
        f.actorListed = list.contains(actorMemberId);
        // 员工代店铺操作时 actor 是员工、owner 是店主,两者不同 ⇒ 不算。
        f.actorIsOwner = actorMemberId != null && actorMemberId.equals(topic.getMemberId());
        f.orienteering = Integer.valueOf(ProductType.ORIENTEERING).equals(topic.getProductType());
        f.paidSelfPlay = Integer.valueOf(1).equals(topic.getSelfPlay())
                && topic.getSelfPlayPrice() != null && topic.getSelfPlayPrice().signum() > 0;

        CommercialTopicPolicy.Evaluation evaluation = commercialTopicPolicy.evaluate(topicId);
        f.merchantInvolved = Integer.valueOf(1).equals(topic.getMerchantStatus()) || evaluation.isMerchantSupply();

        CoopClubApply applyQuery = new CoopClubApply();
        applyQuery.setTopicId(topicId);
        // 只有「发布者本人名下、本人是在任主理人」的俱乐部不算他方(与 finalizeForSale 的 P-01 主办方判定同一口径);
        // 其余任何俱乐部挂载、开放俱乐部承接、俱乐部承接申请都算俱乐部参与。
        boolean foreignClub = topic.getClubId() != null && topic.getClubId() > 0L && !publisherOwnsClub(topic);
        f.clubInvolved = foreignClub
                || Integer.valueOf(1).equals(topic.getOpenClubPool())
                || notEmpty(coopClubApplyMapper.selectCoopClubApplyList(applyQuery));

        CoopInvite inviteQuery = new CoopInvite();
        inviteQuery.setTopicId(topicId);
        f.cooperationInvolved = notEmpty(coopInviteMapper.selectCoopInviteList(inviteQuery))
                || notEmpty(coopOrderMapper.selectEffectiveOrdersByTopicId(topicId));

        f.recruiting = topic.getRecruitDeadline() != null || evaluation.isRecruitmentOpen();
        f.paidEventTickets = evaluation.isPaidTicket();
        f.contentSafetyHold = TopicContentSafetyHold.isHeld(topic);

        AuditTask contentQuery = new AuditTask();
        contentQuery.setBizType(AuditTask.BIZ_TOPIC);
        contentQuery.setBizId(topicId);
        boolean openReport = false;
        boolean flaggedTask = false;
        List<AuditTask> content = auditTaskMapper.selectAuditTaskList(contentQuery);
        if (content != null) for (AuditTask t : content) {
            if (t == null) continue;
            boolean openState = AuditTask.STATUS_PENDING.equals(t.getStatus())
                    || AuditTask.STATUS_ESCALATED.equals(t.getStatus());
            if (!openState) continue;
            if (AuditTask.SOURCE_REPORT.equals(t.getSourceType())) {
                openReport = true;
            } else if (!SOURCE_TOPIC_BUNDLE.equals(t.getSourceType())) {
                // 抽检(post_review_flag)、复核上架、驳回后重提等:都是「有人要再看一眼」。
                flaggedTask = true;
            }
        }
        f.openReport = openReport;
        Integer reviewFlag = topicMapper.selectReviewFlag(topicId);
        f.textFlagged = flaggedTask || Integer.valueOf(1).equals(reviewFlag);
        return f;
    }

    /** 与 TopicSaleFinalizationServiceImpl#publishingClubOwnsTopic 同一判据:俱乐部在、归发布者、发布者是在任主理人。 */
    private boolean publisherOwnsClub(CmsTopic topic) {
        Long publisher = topic.getMemberId();
        if (publisher == null || publisher <= 0L) return false;
        com.chengyinhub.business.domain.Club club = clubMapper.selectClubById(topic.getClubId());
        if (club == null || (club.getDelFlag() != null && club.getDelFlag() != 0)) return false;
        if (!publisher.equals(club.getMemberId())) return false;
        com.chengyinhub.business.domain.ClubLeader leader = clubLeaderMapper.selectClubLeaderByMemberId(publisher);
        return leader != null && (leader.getStatus() == null || leader.getStatus() == 1);
    }

    private static boolean notEmpty(Collection<?> rows) {
        return rows != null && !rows.isEmpty();
    }
}
