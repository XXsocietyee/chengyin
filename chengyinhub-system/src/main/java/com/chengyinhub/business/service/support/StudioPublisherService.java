package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper.Event;
import com.chengyinhub.business.mapper.StudioPublisherMapper.Grant;
import com.chengyinhub.business.mapper.StudioPublisherMapper.Identity;
import com.chengyinhub.business.mapper.StudioPublisherMapper.Ticket;
import com.chengyinhub.business.service.impl.MemberIdentityService;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** TEST only. A grant authorizes free distribution, never content approval, club membership or settlement. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioPublisherService {
    public record State(long grantId, String status, boolean identityRegistered, String reason,
                        Long appliedAt, Long expiresAt) {}
    public record Apply(UUID requestId, Boolean accepted, Long expectedGrantId) {}
    public record Withdraw(UUID requestId, Long grantId, String expectedStatus) {}
    public record Decision(Long grantId, String status, String reason, UUID requestId) {}
    public record Revoke(Long grantId, String reason, UUID requestId) {}
    public record Review(long grantId, String status, String reason) {}
    public record Page(List<Ticket> items, boolean hasMore) {}

    private final StudioPublisherMapper mapper;
    public StudioPublisherService(StudioPublisherMapper mapper) { this.mapper = mapper; }

    public Long activeGrantId(long memberId) {
        return memberId > 0 ? mapper.active(memberId, false) : null;
    }

    public long requireActive(long memberId) {
        return required(activeGrantId(memberId));
    }

    // Lock the owner first for every directory mutation, including voluntary removal after expiry.
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockOwner(long memberId) { member(memberId, true); }

    /** The publication transaction owns the lock until its version binding is committed. */
    @Transactional(propagation = Propagation.MANDATORY)
    public long requireActiveForUpdate(long memberId) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || TransactionSynchronizationManager.isCurrentTransactionReadOnly())
            throw new IllegalStateException("公开发布须在写事务内核验资格");
        member(memberId, true);
        return required(mapper.active(memberId, true));
    }

    private static long required(Long id) {
        if (id == null || id <= 0) throw new ServiceException("个人公开发布资格尚未生效或已失效", 403);
        return id;
    }

    @Transactional(readOnly = true)
    public State status(long member) {
        member(member, false);
        return state(mapper.latest(member, false), mapper.identity(member, false));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public State apply(long member, Apply input) {
        if (input == null || input.requestId() == null || !Boolean.TRUE.equals(input.accepted())
                || input.expectedGrantId() == null || input.expectedGrantId() < 0) throw invalid();
        member(member, true);
        var identity = mapper.identity(member, true);
        var current = mapper.latest(member, true);
        String hash = hash("APPLY", input.expectedGrantId(), "studio-free-v1");
        if (replay("MEMBER", member, input.requestId(), hash)) return state(current, identity);
        if ((current == null ? 0 : current.id()) != input.expectedGrantId() || open(current)) throw conflict();
        if (identity == null) throw new ServiceException(MemberIdentityService.MSG_NOT_REGISTERED, 403);
        if (mapper.apply(member, identity) != 1) throw new ServiceException("请先绑定本人手机号", 403);
        var created = mapper.latest(member, true);
        if (created == null || created.id() <= input.expectedGrantId() || !"PENDING".equals(created.status()))
            throw conflict();
        audit(created, "MEMBER", member, input.requestId(), hash, "APPLY", "PENDING", "");
        return state(created, identity);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public State withdraw(long member, Withdraw input) {
        if (input == null || input.grantId() == null || input.grantId() <= 0 || input.requestId() == null
                || !("PENDING".equals(input.expectedStatus()) || "ACTIVE".equals(input.expectedStatus()))) throw invalid();
        member(member, true);
        var identity = mapper.identity(member, true);
        var current = mapper.latest(member, true);
        String hash = hash("WITHDRAW", input.grantId(), input.expectedStatus());
        if (replay("MEMBER", member, input.requestId(), hash)) return state(current, identity);
        if (current == null || current.id() != input.grantId()) throw missing();
        String next = "PENDING".equals(input.expectedStatus()) ? "WITHDRAWN" : "REVOKED";
        String reason = "REVOKED".equals(next) ? "本人主动放弃" : "";
        transition(current, input.expectedStatus(), next, reason);
        audit(current, "MEMBER", member, input.requestId(), hash, "WITHDRAW", next, reason);
        return state(mapper.latest(member, true), identity);
    }

    public Page queue(Long reviewer, Long before, String status) {
        reviewer(reviewer);
        if ((before != null && before <= 0) || !("PENDING".equals(status) || "ACTIVE".equals(status))) throw invalid();
        var rows = mapper.queue(reviewer, before, status);
        return new Page(List.copyOf(rows.subList(0, Math.min(rows.size(), 20))), rows.size() > 20);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Review decide(Long reviewer, Decision input) {
        if (input == null || !("ACTIVE".equals(input.status()) || "REJECTED".equals(input.status()))) throw invalid();
        return review(reviewer, input.grantId(), input.status(), input.reason(), input.requestId());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Review revoke(Long reviewer, Revoke input) {
        if (input == null) throw invalid();
        return review(reviewer, input.grantId(), "REVOKED", input.reason(), input.requestId());
    }

    public List<Event> audit(Long reviewer, long grantId) {
        reviewer(reviewer);
        if (grantId <= 0) throw invalid();
        if (mapper.owner(grantId) == null) throw missing();
        return List.copyOf(mapper.audit(grantId));
    }

    private Review review(Long reviewer, Long id, String next, String reason, UUID request) {
        reviewer(reviewer);
        if (id == null || id <= 0 || request == null || reason == null) throw invalid();
        String note = reason.strip();
        if (note.isBlank() || note.codePointCount(0, note.length()) > 200 || note.codePoints().anyMatch(Character::isISOControl)
                || StudioPreviewService.unsafe(note)
                || SensitiveTextNormalizer.normalize(note).matches(".*(1[3-9][0-9]{9}|[0-9]{15,}|身份证号|私信|微信号).*"))
            throw new ServiceException("请填写审核依据，限 200 字，不含链接或个人信息", 400);
        Long owner = mapper.owner(id);
        if (owner == null) throw missing();
        // Same order as apply, withdraw and publish. Disabled accounts may still be revoked.
        boolean enabled = mapper.member(owner, true) != null;
        var identity = mapper.identity(owner, true);
        var current = mapper.latest(owner, true);
        if (!reviewer.equals(mapper.independent(owner, reviewer))) throw new ServiceException("请交由独立审核员处理", 403);
        String hash = hash(next, id, note);
        if (replay("ADMIN", reviewer, request, hash)) return new Review(id, next, note);
        if (current == null || current.id() != id) throw conflict();
        if ("ACTIVE".equals(next) && (!enabled || !sameIdentity(current, identity)))
            throw new ServiceException("申请时的实名登记已失效", 403);
        boolean revoke = "REVOKED".equals(next);
        transition(current, revoke ? "ACTIVE" : "PENDING", next, note);
        audit(current, "ADMIN", reviewer, request, hash, revoke ? "REVOKE" : "DECIDE", next, note);
        return new Review(id, next, note);
    }

    private void transition(Grant current, String expected, String next, String reason) {
        if (!expected.equals(current.status())
                || mapper.transition(current.memberId(), current.id(), expected, next, reason) != 1) throw conflict();
    }

    private boolean replay(String domain, long actor, UUID request, String hash) {
        var old = mapper.receipt(domain, actor, request.toString());
        if (old == null) return false;
        if (!hash.equals(old.intentHash())) throw conflict();
        return true;
    }

    private void audit(Grant grant, String domain, long actor, UUID request, String hash,
                       String operation, String result, String reason) {
        try {
            if (mapper.log(grant.id(), grant.memberId(), domain, actor, request.toString(),
                    hash, operation, result, reason) != 1) throw conflict();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
    }

    private static String hash(String action, long grant, String payload) {
        return CanonicalDigest.sha256Hex(CanonicalDigest.join(action, Long.toString(grant), payload));
    }

    private static State state(Grant row, Identity identity) {
        if (row == null) return new State(0, "NONE", identity != null, "", null, null);
        return new State(row.id(), row.status(), open(row) ? sameIdentity(row, identity) : identity != null,
                row.reason(), row.appliedAt().toEpochMilli(), row.expiresAt() == null ? null : row.expiresAt().toEpochMilli());
    }

    private static boolean open(Grant row) {
        return row != null && ("PENDING".equals(row.status()) || "ACTIVE".equals(row.status()));
    }

    private static boolean sameIdentity(Grant row, Identity identity) {
        return identity != null && row.identityId() == identity.id() && row.consentId() == identity.consentId()
                && row.identityChangedAt().equals(identity.changedAt());
    }

    private void member(long id, boolean lock) {
        if (id <= 0) throw new ServiceException("请先登录", 401);
        if (mapper.member(id, lock) == null) throw new ServiceException("会员不可用", 403);
    }

    private static void reviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("请先登录后台", 401);
    }

    private static ServiceException invalid() { return new ServiceException("个人发布资格参数无效", 400); }
    private static ServiceException missing() { return new ServiceException("申请不存在", 404); }
    private static ServiceException conflict() { return new ServiceException("申请状态或请求已变化，请刷新", 409); }
}
