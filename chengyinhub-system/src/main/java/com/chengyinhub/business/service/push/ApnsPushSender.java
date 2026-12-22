package com.chengyinhub.business.service.push;

import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * 发件箱 → 苹果。由 apnsPushSenderTask 在调度主节点上调用;在任何数据库事务之外发网络请求。
 *
 * <p>两台服务器同时跑也安全:领取用 FOR UPDATE SKIP LOCKED + 一次性 claim_token,收尾按 claim_token 做 CAS,
 * 租约过期的 SENDING 行才会被别人重新领取。
 *
 * <p>每行发往会员全部 ACTIVE 且 bundle 在白名单里的令牌;已成功或已判死的令牌记在 sent_token_ids,重试不重发。
 * 429/5xx/超时/断连 → 指数退避;其他 4xx → 该令牌不再重试;410 与 400 BadDeviceToken/DeviceTokenNotForTopic → 令牌置
 * INACTIVE(之后又重新登记的不动);过期行 → EXPIRED。
 */
@Service
public class ApnsPushSender
{
    private static final Logger log = LoggerFactory.getLogger(ApnsPushSender.class);

    /** App 侧要注册的回复类目(UNNotificationCategory identifier)。 */
    public static final String CHAT_CATEGORY = "im.message.reply";

    static final int BATCH = 20;
    static final int LEASE_SECONDS = 120;
    /** 超过租约一半就把剩下的行放回,别让租约在发送途中过期被别人重领。 */
    static final long STOP_AFTER_MILLIS = LEASE_SECONDS * 1000L / 2;
    static final int MAX_ATTEMPTS = 6;
    static final int RETENTION_DAYS = 7;
    private static final DateTimeFormatter UTC_SECONDS =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneOffset.UTC);

    @Autowired
    private AppPushOutboxMapper outbox;
    @Autowired
    private AppDevicePushTokenMapper tokens;
    @Autowired
    private PushOutboxService service;
    @Autowired
    private ApnsSettings settings;

    private TransactionTemplate tx;
    private Clock clock = Clock.systemUTC();
    private ApnsClient client;
    private ApnsProviderToken providerToken;
    private String loadedKeyFile;

    public record RunResult(String status, int claimed, int sent, int retried, int failed, int skipped, int expired) { }

    @Autowired
    void setTransactionManager(PlatformTransactionManager transactionManager)
    {
        tx = new TransactionTemplate(transactionManager);
        tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** 测试注入:本机假服务的 HttpClient(信任其自签证书)与时钟。 */
    void use(ApnsClient client, Clock clock)
    {
        this.client = client;
        this.clock = clock;
    }

    public RunResult runOnce()
    {
        if (TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("APNs 发送不得在数据库事务内执行");
        if (!service.enabled()) return new RunResult("DISABLED", 0, 0, 0, 0, 0, 0);
        List<String> missing = settings.missing();
        if (!missing.isEmpty() || !loadKey())
        {
            int expired = outbox.expireDue("EXPIRED_NOT_CONFIGURED", 500);
            int waiting = outbox.countWaiting();
            // 不静默:每轮把缺了哪几项(只有名字)、积压多少、本轮过期多少写进日志。
            log.warn("[推送] APNs 未配置,本轮不发送 missing={} waiting={} expiredNow={}",
                    missing.isEmpty() ? List.of("chengyin.push.apns.key-file(unreadable)") : missing, waiting, expired);
            return new RunResult("NOT_CONFIGURED", 0, 0, 0, 0, 0, expired);
        }
        int expired = outbox.expireDue("EXPIRED", 500);
        String claimToken = UUID.randomUUID().toString();
        List<AppPushOutbox> claimed = tx.execute(status -> {
            List<Long> ids = outbox.selectClaimable(BATCH);
            if (ids == null || ids.isEmpty()) return List.<AppPushOutbox>of();
            outbox.claim(ids, claimToken, LEASE_SECONDS);
            return outbox.selectClaimed(claimToken);
        });
        List<AppPushOutbox> rows = claimed == null ? List.of() : claimed;
        int sent = 0, retried = 0, failed = 0, skipped = 0;
        long started = clock.millis();
        for (AppPushOutbox row : rows)
        {
            if (clock.millis() - started > STOP_AFTER_MILLIS)
            {
                outbox.retryLater(row.getId(), claimToken, 0, "LEASE_RELEASE", nz(row.getSentTokenIds()));
                retried++;
                continue;
            }
            String state;
            try
            {
                state = deliver(row, claimToken);
            }
            catch (RuntimeException failure)
            {
                log.warn("[推送] 发送异常,稍后重试 outboxId={} reason={}", row.getId(), failure.getClass().getSimpleName());
                outbox.retryLater(row.getId(), claimToken, backoffSeconds(row.getAttempts()), "INTERNAL",
                        nz(row.getSentTokenIds()));
                state = "PENDING";
            }
            switch (state)
            {
                case "SENT": sent++; break;
                case "PENDING": retried++; break;
                case "SKIPPED": skipped++; break;
                default: failed++;
            }
        }
        int pruned = outbox.pruneFinished(RETENTION_DAYS, 500);
        if (!rows.isEmpty() || expired > 0)
        {
            log.info("[推送] 本轮 claimed={} sent={} retry={} failed={} skipped={} expired={} pruned={}",
                    rows.size(), sent, retried, failed, skipped, expired, pruned);
        }
        return new RunResult("RAN", rows.size(), sent, retried, failed, skipped, expired);
    }

    private String deliver(AppPushOutbox row, String claimToken)
    {
        if (!service.allows(row.getMemberId(), row.getPushType()))
            return finish(row, claimToken, "SKIPPED", "PREFERENCE_OFF", nz(row.getSentTokenIds()));
        if (PushOutboxService.TYPE_CHAT.equals(row.getPushType()))
        {
            Integer still = outbox.chatStillDeliverable(row.getMessageId(), row.getConversationId(), row.getMemberId());
            if (still == null || still < 1)
                return finish(row, claimToken, "SKIPPED", "CHAT_NOT_DELIVERABLE", nz(row.getSentTokenIds()));
        }
        Set<String> done = new LinkedHashSet<>(split(row.getSentTokenIds()));
        Set<String> allowed = settings.allowedBundles();
        List<AppDevicePushToken> targets = new ArrayList<>();
        for (AppDevicePushToken t : tokens.selectActiveByMember(row.getMemberId()))
        {
            if (!allowed.contains(t.getBundleId()) || settings.baseUrlFor(t.getEnvironment()) == null) continue;
            if (done.contains("s" + t.getId()) || done.contains("x" + t.getId())) continue;
            targets.add(t);
        }
        boolean anySent = done.stream().anyMatch(d -> d.startsWith("s"));
        if (targets.isEmpty())
        {
            return anySent ? finish(row, claimToken, "SENT", null, join(done))
                    : finish(row, claimToken, "SKIPPED", "NO_TOKEN", join(done));
        }
        String payload = payload(row);
        long expiration = clock.instant().getEpochSecond() + Math.max(1, row.getExpiresInSeconds() == null ? 0 : row.getExpiresInSeconds());
        boolean retry = false;
        String lastReason = null;
        for (AppDevicePushToken t : targets)
        {
            Instant sendStart = clock.instant();
            ApnsClient.Result r = send(t, payload, expiration, row.getCollapseId());
            switch (r.outcome())
            {
                case SENT:
                    done.add("s" + t.getId());
                    anySent = true;
                    break;
                case TOKEN_GONE:
                    done.add("x" + t.getId());
                    lastReason = r.reason();
                    Instant reported = r.timestampMillis() == null ? sendStart : Instant.ofEpochMilli(r.timestampMillis());
                    int changed = tokens.deactivateIfNotRenewed(t.getId(), t.getToken(), UTC_SECONDS.format(reported));
                    log.info("[推送] 令牌失效 tokenId={} status={} reason={} deactivated={}",
                            t.getId(), r.status(), r.reason(), changed);
                    break;
                case PERMANENT:
                    done.add("x" + t.getId());
                    lastReason = r.reason();
                    log.warn("[推送] 苹果拒绝,不再重试 outboxId={} tokenId={} status={} reason={}",
                            row.getId(), t.getId(), r.status(), r.reason());
                    break;
                default:
                    retry = true;
                    lastReason = r.reason();
                    log.info("[推送] 稍后重试 outboxId={} tokenId={} status={} reason={}",
                            row.getId(), t.getId(), r.status(), r.reason());
            }
        }
        if (retry)
        {
            int attempts = row.getAttempts() == null ? 1 : row.getAttempts();
            if (attempts >= MAX_ATTEMPTS)
                return finish(row, claimToken, anySent ? "SENT" : "FAILED", "RETRY_EXHAUSTED", join(done));
            outbox.retryLater(row.getId(), claimToken, backoffSeconds(attempts), lastReason, join(done));
            return "PENDING";
        }
        return anySent ? finish(row, claimToken, "SENT", null, join(done))
                : finish(row, claimToken, "FAILED", lastReason, join(done));
    }

    private ApnsClient.Result send(AppDevicePushToken t, String payload, long expiration, String collapseId)
    {
        String base = settings.baseUrlFor(t.getEnvironment());
        ApnsClient.Result r = client.send(base, t.getToken(), t.getBundleId(), providerToken.current(), payload,
                expiration, collapseId);
        if (r.outcome() == ApnsClient.Outcome.PROVIDER_TOKEN_REJECTED)
        {
            providerToken.invalidate();
            r = client.send(base, t.getToken(), t.getBundleId(), providerToken.current(), payload, expiration, collapseId);
            if (r.outcome() == ApnsClient.Outcome.PROVIDER_TOKEN_REJECTED)
                return new ApnsClient.Result(ApnsClient.Outcome.RETRY, r.status(), r.reason(), null);
        }
        return r;
    }

    private String finish(AppPushOutbox row, String claimToken, String state, String reason, String done)
    {
        int changed = outbox.finish(row.getId(), claimToken, state, reason, done);
        if (changed != 1) log.warn("[推送] 收尾时领取已变化 outboxId={} state={}", row.getId(), state);
        return state;
    }

    /** 锁屏载荷。只有 aps.alert(标题/短句)、page、conversationId;聊天正文从不进来。 */
    static String payload(AppPushOutbox row)
    {
        JSONObject alert = new JSONObject();
        if (row.getTitle() != null && !row.getTitle().isEmpty()) alert.put("title", row.getTitle());
        alert.put("body", row.getBody() == null ? "" : row.getBody());
        JSONObject aps = new JSONObject();
        aps.put("alert", alert);
        aps.put("sound", "default");
        if (PushOutboxService.TYPE_CHAT.equals(row.getPushType()) && row.getConversationId() != null)
        {
            aps.put("category", CHAT_CATEGORY);
            aps.put("thread-id", "im-" + row.getConversationId());
        }
        JSONObject root = new JSONObject();
        root.put("aps", aps);
        root.put("page", row.getPage());
        if (row.getConversationId() != null) root.put("conversationId", String.valueOf(row.getConversationId()));
        return root.toJSONString();
    }

    static long backoffSeconds(Integer attempts)
    {
        int n = attempts == null || attempts < 1 ? 1 : attempts;
        return Math.min(1800L, 30L << Math.min(n - 1, 10));
    }

    private synchronized boolean loadKey()
    {
        if (providerToken != null && settings.keyFile().equals(loadedKeyFile)) return true;
        try
        {
            providerToken = new ApnsProviderToken(ApnsProviderToken.readKey(Path.of(settings.keyFile())),
                    settings.keyId(), settings.teamId(), clock);
            loadedKeyFile = settings.keyFile();
            if (client == null) client = new ApnsClient(ApnsClient.defaultHttpClient(), Duration.ofSeconds(10));
            return true;
        }
        catch (Exception unreadable)
        {
            providerToken = null;
            log.warn("[推送] APNs 私钥文件不可读 reason={}", unreadable.getClass().getSimpleName());
            return false;
        }
    }

    private static List<String> split(String ids)
    {
        List<String> out = new ArrayList<>();
        if (ids == null || ids.isEmpty()) return out;
        for (String s : ids.split(",")) if (!s.isEmpty()) out.add(s);
        return out;
    }

    private static String join(Set<String> done)
    {
        String joined = String.join(",", done);
        return joined.length() > 400 ? joined.substring(0, joined.lastIndexOf(',', 400)) : joined;
    }

    private static String nz(String s) { return s == null ? "" : s; }
}
