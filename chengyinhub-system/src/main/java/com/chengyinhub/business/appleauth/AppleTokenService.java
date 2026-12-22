package com.chengyinhub.business.appleauth;

import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.impl.AlarmService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.List;

/**
 * Sign in with Apple 令牌（AUTH-PROPOSAL B / C）。
 *
 * B：登录或注销申请时拿到的 authorizationCode 立即（code 5 分钟内一次性有效）向 Apple 换 refresh_token，
 *    用 PiiCryptoService 加密后按会员存一行；任何失败只记日志，不拦登录、不拦注销申请。
 * C：账号注销完成（ums_member.del_flag = 2）后，由 AccountDeregistrationJob 每轮调用 {@link #revokeDue(Date)}
 *    撤销仍持有的令牌；失败按退避重试、每次写不可变审计，达到上限置 FAILED 并告警。注销本身从不等待它。
 */
@Service
public class AppleTokenService {

    private static final Logger log = LoggerFactory.getLogger(AppleTokenService.class);

    public static final String SOURCE_LOGIN = "LOGIN";
    public static final String SOURCE_DEREGISTER = "DEREGISTER";
    static final int MAX_ATTEMPTS = 10;
    static final int BATCH_LIMIT = 50;
    private static final long BASE_BACKOFF_MS = 5L * 60 * 1000;
    private static final long MAX_BACKOFF_MS = 24L * 60 * 60 * 1000;

    private final UmsMemberAppleTokenMapper tokenMapper;
    private final AppleSignInClient appleClient;
    private final PiiCryptoService piiCryptoService;
    private final BusinessAuditEventMapper auditMapper;
    private final AlarmService alarmService;

    /** 构造注入:被 mock 进上下文(如 BackgroundJobsDisabledTest)时不会再触发字段注入。 */
    public AppleTokenService(UmsMemberAppleTokenMapper tokenMapper, AppleSignInClient appleClient,
                             PiiCryptoService piiCryptoService, BusinessAuditEventMapper auditMapper,
                             AlarmService alarmService) {
        this.tokenMapper = tokenMapper;
        this.appleClient = appleClient;
        this.piiCryptoService = piiCryptoService;
        this.auditMapper = auditMapper;
        this.alarmService = alarmService;
    }

    /**
     * 用 authorizationCode 换 refresh_token 并加密保存。best-effort：永不抛出。
     *
     * @param expectedSub 本会员的 appleId；Apple 回传的 sub 不一致时丢弃（防止拿别人的 code 绑到自己名下）
     * @return true = 已保存
     */
    public boolean captureFromCode(Long memberId, String expectedSub, String authorizationCode, String source) {
        if (memberId == null || isBlank(expectedSub) || isBlank(authorizationCode)) {
            return false;
        }
        try {
            if (!appleClient.isConfigured() || !piiCryptoService.isEnabled()) {
                log.info("apple token capture skipped member={} reason={}", memberId,
                        appleClient.isConfigured() ? "pii_key_missing" : "apple_not_configured");
                return false;
            }
            AppleSignInClient.TokenResult result = appleClient.exchangeCode(authorizationCode);
            if (!result.isOk()) {
                log.warn("apple token exchange failed member={} error={}", memberId, result.getError());
                return false;
            }
            if (!expectedSub.equals(result.getSubject())) {
                log.warn("apple token exchange sub mismatch member={}", memberId);
                return false;
            }
            UmsMemberAppleToken row = new UmsMemberAppleToken();
            row.setMemberId(memberId);
            row.setAppleSub(expectedSub);
            row.setRefreshTokenEnc(piiCryptoService.encrypt(result.getRefreshToken()));
            row.setSource(source);
            row.setCreatedAt(new Date());
            tokenMapper.upsertToken(row);
            return true;
        } catch (RuntimeException e) {
            log.warn("apple token capture error member={} type={}", memberId, e.getClass().getSimpleName());
            return false;
        }
    }

    /**
     * 撤销已注销账号仍持有的 Apple 令牌（注销作业的可重试步骤）。单行失败不影响其他行，整体永不抛出。
     *
     * @return 本轮成功结案（REVOKED）的行数
     */
    public int revokeDue(Date now) {
        List<UmsMemberAppleToken> due;
        try {
            due = tokenMapper.selectDueRevocations(now, MAX_ATTEMPTS, BATCH_LIMIT);
        } catch (RuntimeException e) {
            log.warn("apple token revoke scan failed type={}", e.getClass().getSimpleName());
            return 0;
        }
        int done = 0;
        for (UmsMemberAppleToken row : due == null ? List.<UmsMemberAppleToken>of() : due) {
            try {
                if (revokeOne(row, now)) {
                    done++;
                }
            } catch (RuntimeException e) {
                log.warn("apple token revoke row failed id={} type={}", row.getId(), e.getClass().getSimpleName());
            }
        }
        return done;
    }

    private boolean revokeOne(UmsMemberAppleToken row, Date now) {
        int attempt = (row.getRevokeAttempts() == null ? 0 : row.getRevokeAttempts()) + 1;
        AppleSignInClient.RevokeResult result;
        try {
            result = appleClient.revokeRefreshToken(piiCryptoService.decrypt(row.getRefreshTokenEnc()));
        } catch (RuntimeException e) {
            result = new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.RETRY,
                    "local_" + e.getClass().getSimpleName());
        }
        String detail = truncate(result.getDetail(), 200);
        if (result.getOutcome() != AppleSignInClient.RevokeOutcome.RETRY) {
            String action = result.getOutcome() == AppleSignInClient.RevokeOutcome.REVOKED
                    ? "APPLE_TOKEN_REVOKED" : "APPLE_TOKEN_ALREADY_INVALID";
            if (tokenMapper.markRevoked(row.getId(), now, detail) == 1) {
                audit(row, action, attempt, detail, now);
                return true;
            }
            return false;
        }
        boolean terminal = attempt >= MAX_ATTEMPTS;
        Date nextAt = terminal ? null : new Date(now.getTime() + backoffMs(attempt));
        if (tokenMapper.markRevokeAttemptFailed(row.getId(), now, nextAt, detail, terminal) == 1) {
            audit(row, terminal ? "APPLE_TOKEN_REVOKE_FAILED" : "APPLE_TOKEN_REVOKE_RETRY", attempt, detail, now);
            if (terminal) {
                alarmService.alarm("Apple 令牌撤销失败", "member=" + row.getMemberId()
                        + " attempts=" + attempt + " error=" + detail);
            }
        }
        return false;
    }

    static long backoffMs(int attempt) {
        long ms = BASE_BACKOFF_MS << Math.min(Math.max(attempt - 1, 0), 10);
        return Math.min(ms, MAX_BACKOFF_MS);
    }

    /** 不可变审计；只记动作、次数与 Apple 错误码，绝不记令牌/appleId。审计失败不影响撤销结论。 */
    private void audit(UmsMemberAppleToken row, String action, int attempt, String detail, Date now) {
        try {
            BusinessAuditEvent event = new BusinessAuditEvent();
            event.setDomainType("ACCOUNT");
            event.setDomainId(row.getMemberId());
            event.setOwnerMemberId(row.getMemberId());
            event.setActorMemberId(row.getMemberId());
            event.setActorRoleCode("SYSTEM_JOB");
            event.setAction(action);
            event.setTargetType("APPLE_TOKEN");
            event.setTargetId(row.getId());
            event.setAfterJson("{\"attempt\":" + attempt + ",\"detail\":\"" + jsonSafe(detail) + "\"}");
            event.setRequestId("apple-revoke-" + row.getId() + "-" + attempt);
            event.setCreateTime(now);
            auditMapper.insertBusinessAuditEvent(event);
        } catch (RuntimeException e) {
            log.warn("apple token revoke audit failed id={} type={}", row.getId(), e.getClass().getSimpleName());
        }
    }

    private static String jsonSafe(String s) {
        return s == null ? "" : s.replaceAll("[^A-Za-z0-9_.:-]", "_");
    }

    private static String truncate(String s, int max) {
        return s == null ? null : s.length() <= max ? s : s.substring(0, max);
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
