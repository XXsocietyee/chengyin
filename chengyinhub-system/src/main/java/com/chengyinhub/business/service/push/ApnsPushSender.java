package com.chengyinhub.business.service.push;

import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.AppDevicePushToken;
import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.annotation.PreDestroy;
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
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.LongSupplier;

/**
 * 发件箱 → 苹果。由 apnsPushSenderTask 在调度主节点上调用;在任何数据库事务之外发网络请求。
 *
 * <p>两台服务器同时跑也安全:领取用 FOR UPDATE SKIP LOCKED + 一次性 claim_token,收尾按 claim_token 做 CAS,
 * 租约过期的 SENDING 行才会被别人重新领取。
 *
 * <p>一轮:有到期行且领取预算(30 秒)没用完就一批 20 行接着领;一批内最多 8 行并行发(HTTP/2 多路复用)。
 * 领取是短事务,网络请求都在事务外;每行用领取时的 claim_token 收尾。45 秒后不再发起新请求,手上的行放回,
 * 单次请求硬上限 10 秒,所以一轮在 120 秒租约内很早结束。同一会话内的先后顺序不重要(apns-collapse-id 合并)。
 *
 * <p>每行发往会员全部 ACTIVE 且 bundle 在白名单里的令牌;已成功或已判死的令牌记在 sent_token_ids,重试不重发。
 * 429/5xx/超时/断连 → 指数退避;其他 4xx → 该令牌不再重试;410 与 400 BadDeviceToken/DeviceTokenNotForTopic → 令牌置
 * INACTIVE(之后又重新登记的不动);过期行 → EXPIRED。
 */
@Service
public class ApnsPushSender
{
    private static final Logger log = LoggerFactory.getLogger(ApnsPushSender.class);

    /** 聊天推送的类目(UNNotificationCategory identifier)。App 有意不提供锁屏回复,点按打开会话。 */
    public static final String CHAT_CATEGORY = "im.message.reply";
    /** 出发前提醒的类目;App 据此显示这一类通知自己的按钮。 */
    public static final String EVENT_START_CATEGORY = "event.start";
    /** 出发前提醒,但票属于主题、没有 activityId:App 不显示「导航过去」。 */
    public static final String TICKET_START_CATEGORY = "ticket.start";

    static final int BATCH = 20;
    /** 一批里同时在发的行数。HTTP/2 一条连接多路复用,苹果允许并发流;小而固定,不按积压放大。 */
    static final int PARALLEL = 8;
    static final int LEASE_SECONDS = 120;
    /** 单次苹果请求的硬上限(含读正文,见 ApnsClient)。provider token 被拒时同一令牌最多连发两次。 */
    static final long REQUEST_TIMEOUT_MILLIS = 10_000L;
    /** 本轮开始后超过这个时间不再领取新批次。 */
    static final long CLAIM_BUDGET_MILLIS = 30_000L;
    /**
     * 本轮开始后超过这个时间不再向苹果发起新请求,剩下的行(已发过的令牌记在 sent_token_ids)立即放回。
     * 每批都在本轮开始之后领取,所以一轮最晚结束于 SEND_DEADLINE + 2 × REQUEST_TIMEOUT = 65 秒,远在 120 秒租约之内,
     * 租约不会在发送途中过期、被别的工作者重领重发。
     */
    static final long SEND_DEADLINE_MILLIS = 45_000L;
    /** 兜底:等待工作线程超过这个时间就不再等(正常不会发生,上面的上限已保证)。 */
    static final long WAIT_LIMIT_MILLIS = LEASE_SECONDS * 1000L - 15_000L;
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
    @Autowired
    private ChatPushGate chatGate;

    private TransactionTemplate tx;
    private Clock clock = Clock.systemUTC();
    /** 预算计时用单调时钟(与 Clock 分开:Clock 只用于 apns-expiration 与令牌失效时间戳)。 */
    private LongSupplier monotonicMillis = () -> System.nanoTime() / 1_000_000L;
    private long claimBudgetMillis = CLAIM_BUDGET_MILLIS;
    private long sendDeadlineMillis = SEND_DEADLINE_MILLIS;
    private volatile ApnsClient client;
    private volatile ApnsProviderToken providerToken;
    private String loadedKeyFile;
    /** 关停中:不再领取、不再发起新请求,手上的行立即放回。 */
    private volatile boolean stopping;
    private final ThreadPoolExecutor pool = newPool();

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

    /** 测试注入:缩短本轮领取预算与发送截止(毫秒),验证慢/挂起的苹果不会把一轮拖过租约。 */
    void budgets(long claimBudgetMillis, long sendDeadlineMillis)
    {
        this.claimBudgetMillis = claimBudgetMillis;
        this.sendDeadlineMillis = sendDeadlineMillis;
    }

    private static ThreadPoolExecutor newPool()
    {
        AtomicInteger n = new AtomicInteger();
        ThreadFactory factory = r -> {
            Thread t = new Thread(r, "apns-send-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
        ThreadPoolExecutor executor = new ThreadPoolExecutor(PARALLEL, PARALLEL, 30, TimeUnit.SECONDS,
                new LinkedBlockingQueue<>(), factory);
        executor.allowCoreThreadTimeOut(true);
        return executor;
    }

    /**
     * 关停:不再领取、不再发起新请求;已提交的行由工作线程立即放回(PENDING,next_attempt_at=现在,已发过的令牌保留),
     * 正在路上的请求最多 2 × REQUEST_TIMEOUT 结束。等不到就强停,剩下的行等租约过期后由下一轮/别的节点重领。
     */
    @PreDestroy
    public void shutdown()
    {
        stopping = true;
        pool.shutdown();
        try
        {
            if (!pool.awaitTermination(2 * REQUEST_TIMEOUT_MILLIS + 5_000L, TimeUnit.MILLISECONDS))
            {
                log.warn("[推送] 关停时仍有发送未结束,强制停止");
                pool.shutdownNow();
            }
        }
        catch (InterruptedException interrupted)
        {
            pool.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    public RunResult runOnce()
    {
        if (TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("APNs 发送不得在数据库事务内执行");
        if (stopping) return new RunResult("STOPPING", 0, 0, 0, 0, 0, 0);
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
        long started = monotonicMillis.getAsLong();
        long sendDeadline = started + sendDeadlineMillis;
        int claimedTotal = 0, sent = 0, retried = 0, failed = 0, skipped = 0;
        // 有到期行、预算没用完就继续领下一批;一批不满说明已经领空。
        while (!stopping && monotonicMillis.getAsLong() - started < claimBudgetMillis
                && monotonicMillis.getAsLong() < sendDeadline)
        {
            List<AppPushOutbox> rows = claimBatch();
            if (rows.isEmpty()) break;
            claimedTotal += rows.size();
            for (String state : sendBatch(rows, sendDeadline, started))
            {
                switch (state)
                {
                    case "SENT": sent++; break;
                    case "PENDING": retried++; break;
                    case "SKIPPED": skipped++; break;
                    case "UNFINISHED": break;
                    default: failed++;
                }
            }
            if (rows.size() < BATCH) break;
        }
        int pruned = outbox.pruneFinished(RETENTION_DAYS, 500);
        if (claimedTotal > 0 || expired > 0)
        {
            log.info("[推送] 本轮 claimed={} sent={} retry={} failed={} skipped={} expired={} pruned={} elapsedMs={}",
                    claimedTotal, sent, retried, failed, skipped, expired, pruned, monotonicMillis.getAsLong() - started);
        }
        return new RunResult("RAN", claimedTotal, sent, retried, failed, skipped, expired);
    }

    /** 一个短事务:SKIP LOCKED 选行 + 写一次性 claim_token。事务里没有网络请求。 */
    private List<AppPushOutbox> claimBatch()
    {
        String claimToken = UUID.randomUUID().toString();
        List<AppPushOutbox> claimed = tx.execute(status -> {
            List<Long> ids = outbox.selectClaimable(BATCH);
            if (ids == null || ids.isEmpty()) return List.<AppPushOutbox>of();
            outbox.claim(ids, claimToken, LEASE_SECONDS);
            return outbox.selectClaimed(claimToken);
        });
        if (claimed == null) return List.of();
        for (AppPushOutbox row : claimed) row.setClaimToken(claimToken);
        return claimed;
    }

    /** 一批里的行并行发(最多 PARALLEL 个同时在路上),每行用自己的 claim_token 收尾。返回每行的结果。 */
    private List<String> sendBatch(List<AppPushOutbox> rows, long sendDeadline, long started)
    {
        List<Future<String>> futures = new ArrayList<>(rows.size());
        List<String> states = new ArrayList<>(rows.size());
        for (AppPushOutbox row : rows)
        {
            try
            {
                futures.add(pool.submit(() -> sendRow(row, sendDeadline)));
            }
            catch (RejectedExecutionException closing)
            {
                // 线程池已关:这一行在本线程放回,不丢。
                futures.add(CompletableFuture.completedFuture(release(row, "SHUTDOWN")));
            }
        }
        long waitUntil = started + WAIT_LIMIT_MILLIS;
        for (int i = 0; i < futures.size(); i++)
        {
            try
            {
                long left = Math.max(1, waitUntil - monotonicMillis.getAsLong());
                states.add(futures.get(i).get(left, TimeUnit.MILLISECONDS));
            }
            catch (TimeoutException | ExecutionException | InterruptedException stuck)
            {
                if (stuck instanceof InterruptedException) Thread.currentThread().interrupt();
                // 不放回:工作线程可能仍在发,放回会让别人重发。行留在 SENDING,租约过期后才会被重领。
                log.warn("[推送] 等待发送结束超时 outboxId={} reason={}", rows.get(i).getId(),
                        stuck.getClass().getSimpleName());
                states.add("UNFINISHED");
            }
        }
        return states;
    }

    private String sendRow(AppPushOutbox row, long sendDeadline)
    {
        String claimToken = row.getClaimToken();
        if (stopping) return release(row, "SHUTDOWN");
        if (monotonicMillis.getAsLong() >= sendDeadline) return release(row, "LEASE_RELEASE");
        try
        {
            return deliver(row, claimToken, sendDeadline);
        }
        catch (RuntimeException failure)
        {
            log.warn("[推送] 发送异常,稍后重试 outboxId={} reason={}", row.getId(), failure.getClass().getSimpleName());
            outbox.retryLater(row.getId(), claimToken, backoffSeconds(row.getAttempts()), "INTERNAL",
                    nz(row.getSentTokenIds()));
            return "PENDING";
        }
    }

    /** 放回:立即可再领,已发过/已判死的令牌原样保留,重领时不会重发。 */
    private String release(AppPushOutbox row, String reason)
    {
        outbox.retryLater(row.getId(), row.getClaimToken(), 0, reason, nz(row.getSentTokenIds()));
        return "PENDING";
    }

    private String deliver(AppPushOutbox row, String claimToken, long sendDeadline)
    {
        if (!service.allows(row.getMemberId(), row.getPushType()))
            return finish(row, claimToken, "SKIPPED", "PREFERENCE_OFF", nz(row.getSentTokenIds()));
        if (PushOutboxService.KIND_BEFORE_START.equals(row.getKind()))
        {
            // 「今天/明天」按发送这一刻算;开始后才轮到发送的提醒一条都不发。
            String body = row.getStartsAtMs() == null ? null
                    : BeforeStartText.body(row.getStartsAtMs(), row.getPlaceName(), clock.instant());
            if (body == null) return finish(row, claimToken, "SKIPPED", "STARTED", nz(row.getSentTokenIds()));
            row.setBody(body);
        }
        if (PushOutboxService.TYPE_CHAT.equals(row.getPushType()))
        {
            if (chatGate != null && chatGate.conversationExcluded(row.getConversationId()))
                return finish(row, claimToken, "SKIPPED", ChatPushGate.SKIP_REASON, nz(row.getSentTokenIds()));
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
        boolean cutOff = false;
        for (AppDevicePushToken t : targets)
        {
            if (stopping || monotonicMillis.getAsLong() >= sendDeadline)
            {
                // 到截止或关停:不再发起新请求;已发的记进 done,剩下的令牌放回后由下一轮补发。
                cutOff = true;
                lastReason = stopping ? "SHUTDOWN" : "LEASE_RELEASE";
                break;
            }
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
        if (cutOff && !retry)
        {
            outbox.retryLater(row.getId(), claimToken, 0, lastReason, join(done));
            return "PENDING";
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

    /** 锁屏载荷。只有 aps.alert(标题/短句)、page、conversationId(聊天)、activityId/ticketId(出发前提醒);聊天正文从不进来。 */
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
        else if (PushOutboxService.KIND_BEFORE_START.equals(row.getKind()))
        {
            // iOS 按类目固定按钮:有活动(可导航到集合点)用 event.start,主题票没有活动 id 用 ticket.start。
            aps.put("category", row.getActivityId() != null ? EVENT_START_CATEGORY : TICKET_START_CATEGORY);
        }
        JSONObject root = new JSONObject();
        root.put("aps", aps);
        root.put("page", row.getPage());
        if (row.getConversationId() != null) root.put("conversationId", String.valueOf(row.getConversationId()));
        if (PushOutboxService.KIND_BEFORE_START.equals(row.getKind()))
        {
            // 只有两个 id(字符串),App 据此显示集合点、导航过去、打开票;不带其他个人信息。
            if (row.getActivityId() != null) root.put("activityId", String.valueOf(row.getActivityId()));
            if (row.getTicketId() != null) root.put("ticketId", String.valueOf(row.getTicketId()));
        }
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
            if (client == null)
                client = new ApnsClient(ApnsClient.defaultHttpClient(), Duration.ofMillis(REQUEST_TIMEOUT_MILLIS));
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
