package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReviewAppealMapper;
import com.chengyinhub.business.mapper.StudioReviewAppealMapper.Appeal;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper;
import com.chengyinhub.business.mapper.StudioSubmissionReviewMapper.Note;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * One appeal per returned version. The reviewer who returned the version cannot decide it. An accepted
 * appeal only puts the version back into review; approval and listing stay separate steps.
 */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioReviewAppealService {
    static final int MAX_TEXT = 1000, MAX_REASON = 200, PAGE_SIZE = 20;

    public record AppealView(UUID appealId, UUID submissionId, String status, String text, String reason,
                             long createdAt, Long decidedAt) {}
    public record NoteView(String sceneId, String field, int start, int length, String quote, String note) {}
    public record ReviewResult(UUID submissionId, int version, String status, String feedback,
                               List<NoteView> notes, AppealView appeal) {}
    public record Submit(UUID submissionId, UUID requestId, String text) {}
    public record Withdraw(UUID submissionId, UUID requestId) {}
    public record Decision(String appealId, String requestId, String outcome, String reason) {}
    public record QueueItem(long id, String appealId, String submissionId, int version, long createdAt) {}
    public record QueuePage(List<QueueItem> items, String nextBeforeId) {}
    public record Detail(AppealView appeal, int version, String feedback, List<NoteView> notes,
                         String document, String digest, boolean returnedByMe) {}

    private final StudioReviewAppealMapper appeals;
    private final StudioSubmissionReviewMapper reviews;

    public StudioReviewAppealService(StudioReviewAppealMapper appeals, StudioSubmissionReviewMapper reviews) {
        this.appeals = appeals;
        this.reviews = reviews;
    }

    /** The author's view of one version: decision, per-scene notes and the appeal, if any. */
    @Transactional(readOnly = true)
    public ReviewResult review(Long member, UUID submissionId) {
        requireMember(member);
        if (submissionId == null) throw invalid();
        var version = appeals.ownVersion(member, submissionId.toString(), false);
        if (version == null) throw missing();
        boolean decided = "APPROVED".equals(version.status()) || "REJECTED".equals(version.status());
        List<NoteView> notes = decided && version.reviewRequestId() != null
                ? notes(reviews.notes(version.submissionId(), version.reviewRequestId())) : List.of();
        Appeal appeal = appeals.bySubmission(version.submissionId(), false);
        return new ReviewResult(submissionId, version.version(), version.status(), version.feedback(), notes,
                appeal == null ? null : view(appeal));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public AppealView submit(Long member, Submit input) {
        if (input == null || input.submissionId() == null || input.requestId() == null) throw invalid();
        String text = text(input.text(), MAX_TEXT, StudioReviewAppealService::invalid);
        lock(member);
        String submission = input.submissionId().toString(), request = input.requestId().toString();
        Appeal prior = appeals.byRequest(member, request);
        if (prior != null) {
            if (prior.submissionId().equals(submission) && prior.text().equals(text)) return view(prior);
            throw new ServiceException("该版本已申诉过", 409);
        }
        // Locking the version row serialises two appeals for the same version.
        var version = appeals.ownVersion(member, submission, true);
        if (version == null) throw missing();
        if (appeals.bySubmission(submission, false) != null) throw new ServiceException("该版本已申诉过", 409);
        if (!"REJECTED".equals(version.status())) throw new ServiceException("只有被退回的版本可以申诉", 409);
        // A return without a recorded reviewer cannot be appealed: the maker-checker rule would have no maker.
        if (version.reviewerId() == null || version.reviewerId() <= 0 || version.reviewRequestId() == null)
            throw changed();
        try {
            if (appeals.insert(UUID.randomUUID().toString(), member, submission, request, text,
                    version.reviewerId(), version.reviewRequestId()) != 1) throw changed();
        } catch (DuplicateKeyException concurrent) {
            Appeal winner = appeals.byRequest(member, request);
            if (winner != null && winner.submissionId().equals(submission) && winner.text().equals(text))
                return view(winner);
            throw new ServiceException("该版本已申诉过", 409);
        }
        return view(appeals.bySubmission(submission, false));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public AppealView withdraw(Long member, Withdraw input) {
        if (input == null || input.submissionId() == null || input.requestId() == null) throw invalid();
        lock(member);
        String submission = input.submissionId().toString();
        if (appeals.ownVersion(member, submission, false) == null) throw missing();
        Appeal appeal = appeals.bySubmission(submission, true);
        if (appeal == null || appeal.ownerId() != member) throw new ServiceException("申诉不存在", 404);
        if ("WITHDRAWN".equals(appeal.status())) return view(appeal);
        if (!"PENDING".equals(appeal.status())) throw new ServiceException("申诉已有结论，无法撤回", 409);
        // A reviewer competes for the same PENDING row. Only one transition can win.
        if (appeals.withdraw(member, appeal.appealId(), input.requestId().toString()) != 1) throw closed();
        return view(appeals.bySubmission(submission, false));
    }

    public QueuePage queue(Long reviewer, Long beforeId) {
        requireReviewer(reviewer);
        if (beforeId != null && beforeId <= 0) throw new ServiceException("分页参数无效", 400);
        var rows = appeals.queue(beforeId, PAGE_SIZE + 1).stream().map(e -> new QueueItem(e.id(), e.appealId(),
                e.submissionId(), e.version(), e.createdAt() == null ? 0L : e.createdAt().getTime())).toList();
        if (rows.size() <= PAGE_SIZE) return new QueuePage(rows, null);
        return new QueuePage(rows.subList(0, PAGE_SIZE), Long.toString(rows.get(PAGE_SIZE - 1).id()));
    }

    @Transactional(readOnly = true)
    public Detail detail(Long reviewer, String appealId) {
        requireReviewer(reviewer);
        Appeal appeal = appeals.byId(uuid(appealId), false);
        if (appeal == null) throw new ServiceException("申诉不存在", 404);
        var source = appeals.source(appeal.submissionId(), false);
        if (source == null || source.document() == null
                || !CanonicalDigest.sha256Hex(source.document()).equals(source.digest()))
            throw new ServiceException("送审副本校验失败", 409);
        return new Detail(view(appeal), source.version(), "REJECTED".equals(source.status()) ? source.feedback() : null,
                notes(reviews.notes(appeal.submissionId(), appeal.returnedRequestId())),
                source.document(), source.digest(), reviewer.equals(appeal.returnedBy()));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public AppealView decide(Long reviewer, Decision decision) {
        requireReviewer(reviewer);
        if (decision == null || !("ACCEPTED".equals(decision.outcome()) || "DECLINED".equals(decision.outcome())))
            throw badDecision();
        String id = uuid(decision.appealId()), request = uuid(decision.requestId());
        String reason = text(decision.reason(), MAX_REASON, StudioReviewAppealService::badDecision);
        Appeal prior = appeals.byDecision(reviewer, request);
        if (prior != null) {
            if (prior.appealId().equals(id) && decision.outcome().equals(prior.status()) && reason.equals(prior.reason()))
                return view(prior);
            throw closed();
        }
        Appeal unlocked = appeals.byId(id, false);
        if (unlocked == null) throw new ServiceException("申诉不存在", 404);
        // Same lock order as the author's appeal: version row first, then the appeal row.
        var source = appeals.source(unlocked.submissionId(), true);
        Appeal appeal = appeals.byId(id, true);
        if (source == null || appeal == null) throw closed();
        try {
            MakerCheckerGuard.requireDistinct(appeal.returnedBy(), reviewer);
        } catch (IllegalStateException | IllegalArgumentException sameReviewer) {
            throw new ServiceException("退回该版本的审核员不能处理此申诉", 403);
        }
        if (!"PENDING".equals(appeal.status()) || !"REJECTED".equals(source.status())) throw closed();
        try {
            if ("ACCEPTED".equals(decision.outcome())
                    && appeals.reopen(appeal.submissionId(), appeal.returnedBy(), appeal.returnedRequestId()) != 1)
                throw closed();
            if (appeals.decide(id, reviewer, request, decision.outcome(), reason) != 1) throw closed();
        } catch (DuplicateKeyException reused) {
            throw closed();
        }
        return view(appeals.byId(id, false));
    }

    private static List<NoteView> notes(List<Note> rows) {
        return rows == null ? List.of() : rows.stream()
                .map(n -> new NoteView(n.sceneId(), n.field(), n.start(), n.length(), n.quote(), n.note())).toList();
    }

    private static AppealView view(Appeal a) {
        return new AppealView(UUID.fromString(a.appealId()), UUID.fromString(a.submissionId()), a.status(), a.text(),
                a.reason(), a.createdAt() == null ? 0L : a.createdAt().getTime(),
                a.decidedAt() == null ? null : a.decidedAt().getTime());
    }

    private static String text(String raw, int max, java.util.function.Supplier<ServiceException> failure) {
        String value = raw == null ? "" : raw.strip();
        int size = value.codePointCount(0, value.length());
        if (size < 1 || size > max
                || value.codePoints().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r'))
            throw failure.get();
        return value;
    }

    private static String uuid(String value) {
        if (value != null && value.length() == 36) {
            try {
                String canonical = UUID.fromString(value).toString();
                if (canonical.equalsIgnoreCase(value)) return canonical;
            } catch (IllegalArgumentException invalid) {
                throw badDecision();
            }
        }
        throw badDecision();
    }

    private void lock(Long member) {
        requireMember(member);
        if (!member.equals(appeals.lockMember(member))) throw new ServiceException("请先登录", 401);
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static void requireReviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("请先登录后台", 401);
    }

    private static ServiceException invalid() { return new ServiceException("请核对申诉参数", 400); }
    private static ServiceException missing() { return new ServiceException("送审版本不可用", 404); }
    private static ServiceException changed() { return new ServiceException("申诉状态或请求不匹配，请刷新后重试", 409); }
    private static ServiceException badDecision() { return new ServiceException("申诉结论参数无效", 400); }
    private static ServiceException closed() { return new ServiceException("申诉状态或请求不匹配，请刷新队列", 409); }
}
