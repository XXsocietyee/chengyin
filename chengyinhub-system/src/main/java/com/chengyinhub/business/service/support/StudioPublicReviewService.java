package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublicReviewMapper;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper.Appeal;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper.Event;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper.Row;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper.Source;
import com.chengyinhub.business.mapper.StudioPublicReviewMapper.Ticket;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** A distinct opt-in and decision for the exact frozen version. Approval never lists the story. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioPublicReviewService {
    public record State(long reviewId, String submissionId, String digest, long grantId,
                        String status, String reason, Long appliedAt, Long appealOf) {}
    public record Apply(UUID submissionId, String digest, Long grantId, Long expectedReviewId,
                        Boolean materialsAuthorized, Boolean privacyAuthorized, UUID requestId) {}
    public record Withdraw(UUID submissionId, Long reviewId, String expectedStatus, UUID requestId) {}
    public record Decision(Long reviewId, String digest, Long grantId, String status, String reason, UUID requestId) {}
    public record Revoke(Long reviewId, String digest, Long grantId, String reason, UUID requestId) {}
    public record Page(List<Ticket> items, boolean hasMore) {}
    public record Detail(long reviewId, String submissionId, long grantId, String digest, int version,
                         String document, boolean materialsAuthorized, boolean privacyAuthorized,
                         Long appealOf, String priorReason, StudioAdaptationService.Credit source) {}
    public record Result(long reviewId, String status, String reason) {}

    private final StudioPublicReviewMapper mapper;
    private final StudioPublisherService publisher;
    private final StudioPublisherMapper accounts;
    private final StudioAdaptationOrigin origins;

    public StudioPublicReviewService(StudioPublicReviewMapper mapper, StudioPublisherService publisher,
                                     StudioPublisherMapper accounts, StudioAdaptationOrigin origins) {
        this.origins = origins;
        this.mapper = mapper;
        this.publisher = publisher;
        this.accounts = accounts;
    }

    public Long approvedId(long owner, UUID submission, String digest, long grantId) {
        if (owner <= 0 || submission == null || !validDigest(digest) || grantId <= 0
                || !Objects.equals(publisher.activeGrantId(owner), grantId)) return null;
        return approved(owner, submission, digest, grantId, false);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long requireApprovedForUpdate(long owner, UUID submission, String digest, long grantId) {
        if (owner <= 0 || submission == null || !validDigest(digest) || grantId <= 0) throw invalid();
        if (publisher.requireActiveForUpdate(owner) != grantId) throw forbidden();
        Long id = approved(owner, submission, digest, grantId, true);
        if (id == null) throw forbidden();
        return id;
    }

    private Long approved(long owner, UUID submission, String digest, long grantId, boolean lock) {
        Source copy = mapper.source(owner, submission.toString(), lock);
        if (!intact(copy) || !digest.equals(copy.digest())) return null;
        Row row = mapper.latest(owner, submission.toString(), lock);
        return row != null && row.authorized() && row.grantId() == grantId && digest.equals(row.digest())
                && "APPROVED".equals(row.status()) ? row.id() : null;
    }

    @Transactional(readOnly = true)
    public State status(long owner, UUID submission) {
        if (submission == null) throw invalid();
        member(owner, false);
        return state(owner, submission, false);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public State apply(long owner, Apply input) {
        if (input == null || input.submissionId() == null || !validDigest(input.digest()) || input.grantId() == null
                || input.grantId() <= 0 || input.expectedReviewId() == null || input.expectedReviewId() < 0
                || !Boolean.TRUE.equals(input.materialsAuthorized()) || !Boolean.TRUE.equals(input.privacyAuthorized())
                || input.requestId() == null) throw invalid();
        member(owner, true);
        String id = input.submissionId().toString();
        String hash = hash("APPLY", id, input.digest(), input.grantId().toString(),
                input.expectedReviewId().toString(), "studio-public-v1");
        if (replay("MEMBER", owner, input.requestId(), hash)) return state(owner, input.submissionId(), true);
        if (publisher.requireActiveForUpdate(owner) != input.grantId()) throw forbidden();
        Source copy = source(owner, id, true);
        origins.requireSubmission(owner,input.submissionId());
        if (!input.digest().equals(copy.digest())) throw conflict();
        Row prior = mapper.latest(owner, id, true);
        if ((prior == null ? 0 : prior.id()) != input.expectedReviewId()) throw conflict();
        if (open(prior) && prior.grantId() == input.grantId()) throw conflict();
        if (mapper.insert(owner, id, copy.digest(), input.grantId()) != 1) throw conflict();
        Row created = mapper.latest(owner, id, true);
        if (created == null || created.id() <= input.expectedReviewId() || !created.authorized()
                || !"PENDING".equals(created.status())) throw conflict();
        // The member cannot choose the ruling or erase the conflict by withdrawing a pending appeal.
        Appeal priorRuling = mapper.predecessor(created, false);
        log(created, "MEMBER", owner, input.requestId(), hash, priorRuling == null ? "APPLY" : "APPEAL", "PENDING",
                priorRuling == null ? "" : "申诉复核原单 #" + priorRuling.reviewId());
        return view(created, created.status());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public State withdraw(long owner, Withdraw input) {
        if (input == null || input.submissionId() == null || input.reviewId() == null || input.reviewId() <= 0
                || input.requestId() == null || !("PENDING".equals(input.expectedStatus())
                || "APPROVED".equals(input.expectedStatus()))) throw invalid();
        member(owner, true);
        String id = input.submissionId().toString();
        String hash = hash("WITHDRAW", id, input.reviewId().toString(), input.expectedStatus());
        if (replay("MEMBER", owner, input.requestId(), hash)) return state(owner, input.submissionId(), true);
        Row row = mapper.latest(owner, id, true);
        if (row == null || row.id() != input.reviewId()) throw missing();
        String next = "PENDING".equals(input.expectedStatus()) ? "WITHDRAWN" : "REVOKED";
        String reason = "REVOKED".equals(next) ? "作者撤销公开授权" : "";
        if (!row.status().equals(input.expectedStatus()) || mapper.transition(row, next, reason) != 1) throw conflict();
        log(row, "MEMBER", owner, input.requestId(), hash, "WITHDRAW", next, reason);
        return view(mapper.latest(owner, id, true), next);
    }

    public Page queue(Long reviewer, Long before, String status) {
        reviewer(reviewer);
        if ((before != null && before <= 0) || !("PENDING".equals(status) || "APPROVED".equals(status))) throw invalid();
        var rows = mapper.queue(reviewer, before, status);
        return new Page(List.copyOf(rows.subList(0, Math.min(20, rows.size()))), rows.size() > 20);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Detail detail(Long reviewer, long reviewId) {
        reviewer(reviewer);
        Row row = scoped(reviewer, reviewId);
        if (!open(row)) throw missing();
        Appeal appeal = appealFor(row, reviewer);
        var copy = checkedCopy(row);
        return new Detail(row.id(), row.submissionId(), row.grantId(), row.digest(), copy.version(),
                copy.document(), true, true, appeal == null ? null : appeal.reviewId(),
                appeal == null ? null : appeal.reason(), credit(row.owner(), row.submissionId()));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result decide(Long reviewer, Decision input) {
        if (input == null || !("APPROVED".equals(input.status()) || "REJECTED".equals(input.status()))) throw invalid();
        return review(reviewer, input);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result revoke(Long reviewer, Revoke input) {
        if (input == null) throw invalid();
        return review(reviewer, new Decision(input.reviewId(), input.digest(), input.grantId(), "REVOKED",
                input.reason(), input.requestId()));
    }

    public List<Event> audit(Long reviewer, long reviewId) {
        reviewer(reviewer);
        if (reviewId <= 0) throw invalid();
        if (mapper.lookup(reviewId) == null) throw missing();
        return List.copyOf(mapper.audit(reviewId));
    }

    private Result review(Long reviewer, Decision input) {
        reviewer(reviewer);
        if (input.reviewId() == null || !validDigest(input.digest()) || input.grantId() == null
                || input.grantId() <= 0 || input.requestId() == null || input.reason() == null) throw invalid();
        String note = input.reason().strip();
        if (note.isBlank() || note.codePointCount(0, note.length()) > 200 || note.codePoints().anyMatch(Character::isISOControl)
                || StudioPreviewService.unsafe(note)
                || SensitiveTextNormalizer.normalize(note).matches(".*(1[3-9][0-9]{9}|[0-9]{15,}|身份证号|私信|微信号).*"))
            throw invalid();
        String hash = hash(input.status(), input.reviewId().toString(), input.digest(), input.grantId().toString(), note);
        Row row = scoped(reviewer, input.reviewId());
        if (!input.digest().equals(row.digest()) || row.grantId() != input.grantId()) throw conflict();
        Result result = new Result(row.id(), input.status(), note);
        if (replay("ADMIN", reviewer, input.requestId(), hash)) return result;
        boolean revoke = "REVOKED".equals(input.status());
        if (!(revoke ? "APPROVED" : "PENDING").equals(row.status())) throw conflict();
        if (!revoke) {
            appealFor(row, reviewer);
            checkedCopy(row);
            if ("APPROVED".equals(input.status())) credit(row.owner(), row.submissionId());
        } else current(row);
        if (mapper.transition(row, input.status(), note) != 1) throw conflict();
        log(row, "ADMIN", reviewer, input.requestId(), hash, revoke ? "REVOKE" : "DECIDE", input.status(), note);
        return result;
    }

    private Appeal appealFor(Row row, long reviewer) {
        Appeal appeal = mapper.predecessor(row, true);
        if ("PENDING".equals(row.status()) && appeal != null && appeal.reviewerId() == reviewer)
            throw new ServiceException("申诉须由其他审核员复核", 403);
        return appeal;
    }

    private Row scoped(long reviewer, long review) {
        if (review <= 0) throw invalid();
        Row row = mapper.lookup(review);
        if (row == null) throw missing();
        accounts.member(row.owner(), true);
        if (!Objects.equals(accounts.independent(row.owner(), reviewer), reviewer))
            throw new ServiceException("请交由独立审核员处理", 403);
        // Re-read after the member lock: the applicant may just have withdrawn.
        return mapper.lookup(review);
    }

    StudioAdaptationService.Credit credit(long owner, String submission) {
        return origins.requireSubmission(owner, UUID.fromString(submission));
    }

    private Source checkedCopy(Row row) {
        if (!row.authorized() || publisher.requireActiveForUpdate(row.owner()) != row.grantId()) throw forbidden();
        Source copy = source(row.owner(), row.submissionId(), true);
        if (!row.digest().equals(copy.digest())) throw conflict();
        current(row);
        return copy;
    }

    private void current(Row row) {
        Row current = mapper.latest(row.owner(), row.submissionId(), true);
        if (!row.equals(current)) throw conflict();
    }

    private State state(long owner, UUID submission, boolean lock) {
        Source copy = source(owner, submission.toString(), lock);
        Row row = mapper.latest(owner, submission.toString(), lock);
        if (row == null) return new State(0, copy.submissionId(), copy.digest(), 0, "NONE", "", null, null);
        boolean outdated = open(row) && (!row.authorized() || !copy.digest().equals(row.digest())
                || !Objects.equals(publisher.activeGrantId(owner), row.grantId()));
        return view(row, outdated ? "INVALIDATED" : row.status());
    }

    private State view(Row row, String status) {
        Appeal appeal = mapper.predecessor(row, true);
        return new State(row.id(), row.submissionId(), row.digest(), row.grantId(), status, row.reason(),
                row.appliedAt().toEpochMilli(), appeal == null ? null : appeal.reviewId());
    }

    private Source source(long owner, String id, boolean lock) {
        Source copy = mapper.source(owner, id, lock);
        if (copy == null) throw missing();
        if (!intact(copy)) throw conflict();
        return copy;
    }

    private static boolean intact(Source copy) {
        return copy != null && copy.document() != null && validDigest(copy.digest())
                && CanonicalDigest.sha256Hex(copy.document()).equals(copy.digest());
    }

    private static boolean validDigest(String digest) {
        return digest != null && digest.matches("[a-f0-9]{64}");
    }

    private static boolean open(Row row) {
        return row != null && ("PENDING".equals(row.status()) || "APPROVED".equals(row.status()));
    }

    private boolean replay(String domain, long actor, UUID request, String hash) {
        String old = mapper.receipt(domain, actor, request.toString());
        if (old == null) return false;
        if (!hash.equals(old)) throw conflict();
        return true;
    }

    private void log(Row row, String domain, long actor, UUID request, String hash, String operation,
                     String result, String reason) {
        try {
            if (mapper.log(row, domain, actor, request.toString(), hash, operation, result, reason) != 1)
                throw conflict();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
    }

    private void member(long owner, boolean lock) {
        if (owner <= 0) throw new ServiceException("请先登录", 401);
        if (accounts.member(owner, lock) == null) throw forbidden();
    }

    private static void reviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("请先登录后台", 401);
    }

    private static String hash(String... fields) { return CanonicalDigest.sha256Hex(CanonicalDigest.join(fields)); }
    private static ServiceException invalid() { return new ServiceException("公开复核参数无效", 400); }
    private static ServiceException missing() { return new ServiceException("公开复核申请或已审版本不存在", 404); }
    private static ServiceException conflict() { return new ServiceException("公开复核状态或稿件已变化，请刷新", 409); }
    private static ServiceException forbidden() { return new ServiceException("当前资格或公开复核尚未生效", 403); }
}
