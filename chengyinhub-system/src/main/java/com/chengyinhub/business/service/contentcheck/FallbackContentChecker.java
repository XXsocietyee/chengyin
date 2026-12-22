package com.chengyinhub.business.service.contentcheck;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.BreakIterator;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.contentcheck.ContentCheckProvider.Settings;
import com.chengyinhub.business.service.contentcheck.ContentCheckProvider.Unavailable;
import com.chengyinhub.business.service.contentcheck.ContentCheckProvider.Verdict;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.utils.StringUtils;

/**
 * 第二审核通道:只在微信审不了(缺小程序 openid、61010、40003)时由 WxContentSecurityServiceImpl 调用。
 *
 * <p>fail-closed:开关关、未配置、市场不允许、超限、超时、未知回答,一律不放行。没开就一次都不发。
 * 日志只写 provider、结论、原因,绝不写文本、图片地址、openid 或密钥。
 */
@Component
public class FallbackContentChecker
{
    private static final Logger log = LoggerFactory.getLogger(FallbackContentChecker.class);

    /** 与微信 87014 相同的既有违规文案。 */
    public static final String VIOLATION_MESSAGE = "内容包含违规信息，请修改后重试";

    /** 为什么走到第二通道;只用于计数和日志。 */
    public enum Reason
    {
        NO_OPENID,
        WX_61010,
        WX_40003
    }

    /** 图片结论;UNAVAILABLE = 没结论,图片保持待人工审核。 */
    public enum ImageResult
    {
        PASS,
        RISKY,
        REVIEW,
        UNAVAILABLE
    }

    static final String CALLS_KEY = "content-check:fallback:calls:";
    static final String DEDUP_KEY = "content-check:fallback:dedup:";
    static final String STATS_KEY = "content-check:stats:";
    static final String PERSON_IMAGES_KEY = "content-check:fallback:person-images:";
    /** 一次发布最多审几张图(与九宫格同数);超过就不审,留给人工。 */
    public static final int MAX_PICTURES = 9;
    /** 全服务器审图线程的上限,配置再大也按它算。 */
    static final int MAX_SERVER_THREADS = 64;
    private static final ZoneId DAY_ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DAY = DateTimeFormatter.BASIC_ISO_DATE;

    private final FallbackContentCheckProperties properties;
    private final List<ContentCheckProvider> providers;
    private final RedisCache redisCache;
    private Function<String, String> environment = System::getenv;
    private Clock clock = Clock.systemUTC();
    private volatile ExecutorService imagePool;

    @Autowired
    public FallbackContentChecker(FallbackContentCheckProperties properties, List<ContentCheckProvider> providers,
                                  RedisCache redisCache)
    {
        this.properties = properties;
        this.providers = providers == null ? List.of() : List.copyOf(providers);
        this.redisCache = redisCache;
    }

    /** 测试缝:替换环境变量读取。 */
    void setEnvironment(Function<String, String> environment)
    {
        this.environment = environment;
    }

    void setClock(Clock clock)
    {
        this.clock = clock;
    }

    /** 文本能否走第二通道(开关开 + 配置齐 + 市场允许 + provider 存在)。 */
    public boolean textUsable()
    {
        return settings(properties.getTextService()) != null;
    }

    /** 图片能否走第二通道(另需 images-enabled)。 */
    public boolean imagesUsable()
    {
        return properties.isImagesEnabled() && settings(properties.getImageService()) != null;
    }

    /**
     * 审文本。
     *
     * @param todayResult 第二通道不可用(关/未配置/市场不允许)时原样返回的「今天的」拒绝文案
     * @return null=放行;VIOLATION_MESSAGE;REVIEW_REQUIRED;MSG_BUSY(超时/未知/超限);或 todayResult
     */
    public String checkText(String content, Reason reason, String todayResult)
    {
        Settings settings = settings(properties.getTextService());
        ContentCheckProvider provider = provider();
        if (settings == null || provider == null)
        {
            record("none", "unavailable", reason);
            return todayResult;
        }
        String name = provider.name();
        List<String> chunks = split(content, Math.max(1, provider.maxTextChars()));
        if (chunks.size() > Math.max(1, properties.getMaxChunks()))
        {
            log.warn("[内容安全] 第二通道:文本过长超出切片上限,fail-close provider={} chunks={}", name, chunks.size());
            record(name, "too-long", reason);
            return IWxContentSecurityService.MSG_BUSY;
        }
        boolean review = false;
        for (String chunk : chunks)
        {
            Verdict verdict;
            try
            {
                verdict = checkOnce(provider, "text", chunk, settings);
            }
            catch (LimitReached e)
            {
                record(name, "limit", reason);
                return IWxContentSecurityService.MSG_BUSY;
            }
            catch (Unavailable e)
            {
                log.error("[内容安全] 第二通道文本无结论,fail-close provider={} reason={} cause={}",
                        name, reason, e.getMessage());
                record(name, "error", reason);
                return IWxContentSecurityService.MSG_BUSY;
            }
            if (verdict == Verdict.VIOLATION)
            {
                record(name, "violation", reason);
                return VIOLATION_MESSAGE;
            }
            review |= verdict == Verdict.REVIEW;
        }
        record(name, review ? "review" : "pass", reason);
        return review ? IWxContentSecurityService.REVIEW_REQUIRED : null;
    }

    /** 审单张图片(同步)。不可用 / 超限 / 超时 / 未知 = UNAVAILABLE,图片保持未公开、待人工。 */
    public ImageResult checkImage(String imageUrl, Reason reason)
    {
        if (!properties.isImagesEnabled())
        {
            record("none", "image-unavailable", reason);
            return ImageResult.UNAVAILABLE;
        }
        Settings settings = settings(properties.getImageService());
        ContentCheckProvider provider = provider();
        if (settings == null || provider == null || StringUtils.isBlank(imageUrl))
        {
            record("none", "image-unavailable", reason);
            return ImageResult.UNAVAILABLE;
        }
        String name = provider.name();
        try
        {
            Verdict verdict = checkOnce(provider, "image", imageUrl.trim(), settings);
            record(name, "image-" + verdict.name().toLowerCase(Locale.ROOT), reason);
            return verdict == Verdict.PASS ? ImageResult.PASS
                    : verdict == Verdict.VIOLATION ? ImageResult.RISKY : ImageResult.REVIEW;
        }
        catch (LimitReached e)
        {
            record(name, "image-limit", reason);
            return ImageResult.UNAVAILABLE;
        }
        catch (Unavailable e)
        {
            log.error("[内容安全] 第二通道图片无结论,保持待人工审核 provider={} reason={} cause={}",
                    name, reason, e.getMessage());
            record(name, "image-error", reason);
            return ImageResult.UNAVAILABLE;
        }
    }

    /** 一张待审图:抓取地址由服务端生成;identity = 稳定媒体身份(对象 key,私有上传带 #v=版本),去重按它。 */
    public record ImageJob(String fetchUrl, String identity)
    {
        @Override
        public String toString()
        {
            return "ImageJob";
        }
    }

    /**
     * 审单张图片,去重按稳定媒体身份(含版本)而不是抓取地址:预签名地址每次都不同,按地址去重等于不去重。
     * 发布前审过的同一张图,同一请求后面的 submitMediaCheck 与请求重试都直接复用结论,不再发出去。
     */
    public ImageResult checkImage(String fetchUrl, String identity, Reason reason)
    {
        return checkImage(fetchUrl, identity, reason, 0L);
    }

    /**
     * 同上,但整次调用(含重试)不超过 deadlineNanos(System.nanoTime 口径;0 = 不限):
     * 连接/读超时都压到剩余时间以内,剩余不够一次最短调用就不发。被取消的任务因此很快把线程还回池子。
     */
    ImageResult checkImage(String fetchUrl, String identity, Reason reason, long deadlineNanos)
    {
        if (StringUtils.isBlank(identity))
        {
            return checkImage(fetchUrl, reason);
        }
        if (!properties.isImagesEnabled())
        {
            record("none", "image-unavailable", reason);
            return ImageResult.UNAVAILABLE;
        }
        Settings settings = settings(properties.getImageService());
        ContentCheckProvider provider = provider();
        if (settings == null || provider == null || StringUtils.isBlank(fetchUrl))
        {
            record("none", "image-unavailable", reason);
            return ImageResult.UNAVAILABLE;
        }
        String name = provider.name();
        try
        {
            Verdict verdict = checkOnce(provider, "image", fetchUrl.trim(), settings, imageIdentityKey(provider, identity),
                    deadlineNanos);
            record(name, "image-" + verdict.name().toLowerCase(Locale.ROOT), reason);
            return imageResult(verdict);
        }
        catch (LimitReached e)
        {
            record(name, "image-limit", reason);
            return ImageResult.UNAVAILABLE;
        }
        catch (Unavailable e)
        {
            log.error("[内容安全] 第二通道图片无结论,保持待人工审核 provider={} reason={} cause={}",
                    name, reason, e.getMessage());
            record(name, "image-error", reason);
            return ImageResult.UNAVAILABLE;
        }
    }

    /** 去重窗口内这张图(按稳定身份)已有的结论;没有或读不到返回 null。不发任何请求、不计数。 */
    public ImageResult cachedImage(String identity)
    {
        ContentCheckProvider provider = provider();
        if (provider == null || StringUtils.isBlank(identity))
        {
            return null;
        }
        Verdict verdict = cachedVerdict(imageIdentityKey(provider, identity));
        return verdict == null ? null : imageResult(verdict);
    }

    /**
     * 同时审一组图。两层并发:一次发布最多 image-concurrency 张同时在审(默认 3);全服务器共用一个
     * image-server-concurrency 线程的池子(默认 16,有界队列)。整组一个总时限,到时没回答的按「无结论」(UNAVAILABLE);
     * 每次外呼的连接/读超时都不超过本次发布剩下的时间,取消的任务很快把线程还回去。
     * 只在没有数据库事务、没有行锁时调用(调用方负责);返回顺序与 jobs 一致。
     */
    public List<ImageResult> checkImages(List<ImageJob> jobs, Reason reason)
    {
        List<ImageResult> results = new ArrayList<>();
        if (jobs == null || jobs.isEmpty())
        {
            return results;
        }
        long deadline = System.nanoTime()
                + TimeUnit.MILLISECONDS.toNanos(Math.max(100, properties.getImageBatchTimeoutMillis()));
        java.util.concurrent.atomic.AtomicReferenceArray<ImageResult> answers =
                new java.util.concurrent.atomic.AtomicReferenceArray<>(jobs.size());
        AtomicInteger next = new AtomicInteger();
        int perPublish = Math.max(1, Math.min(MAX_PICTURES, properties.getImageConcurrency()));
        List<Future<?>> workers = new ArrayList<>();
        Runnable worker = () -> {
            for (int i = next.getAndIncrement(); i < jobs.size(); i = next.getAndIncrement())
            {
                if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadline)
                {
                    return;
                }
                ImageJob job = jobs.get(i);
                answers.set(i, checkImage(job.fetchUrl(), job.identity(), reason, deadline));
            }
        };
        for (int w = 0; w < Math.min(perPublish, jobs.size()); w++)
        {
            try
            {
                workers.add(imagePool().submit(worker));
            }
            catch (RejectedExecutionException busy)
            {
                record("none", "image-busy", reason);
            }
        }
        for (Future<?> future : workers)
        {
            try
            {
                future.get(Math.max(0L, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
            }
            catch (TimeoutException late)
            {
                record("none", "image-timeout", reason);
            }
            catch (InterruptedException interrupted)
            {
                Thread.currentThread().interrupt();
                break;
            }
            catch (ExecutionException | RuntimeException failed)
            {
                record("none", "image-error", reason);
            }
        }
        // 结论按此刻为准:时限后才到的回答不算(仍会进去重缓存,重试时可用)。
        for (int i = 0; i < answers.length(); i++)
        {
            ImageResult answer = answers.get(i);
            results.add(answer == null ? ImageResult.UNAVAILABLE : answer);
        }
        for (Future<?> future : workers)
        {
            future.cancel(true);
        }
        return results;
    }

    /**
     * 单人当日审图额度(Asia/Shanghai 日):本次要真发出去的 count 张逐张计入;超过上限或 Redis 不可用 → false,
     * 调用方按「无结论」留给人工。一个人不能把全站当日上限用完。
     */
    public boolean reservePersonImages(Long memberId, int count)
    {
        long limit = properties.getPersonDailyImageLimit();
        if (count <= 0)
        {
            return true;
        }
        if (memberId == null || memberId <= 0 || limit <= 0)
        {
            return false;
        }
        String key = PERSON_IMAGES_KEY + today() + ":" + memberId;
        for (int i = 0; i < count; i++)
        {
            Long used;
            try
            {
                used = redisCache.incrementWithinWindow(key, 2, TimeUnit.DAYS);
            }
            catch (RuntimeException e)
            {
                used = null;
            }
            if (used == null)
            {
                log.error("[内容安全告警] 第二通道单人审图计数不可用,fail-close");
                return false;
            }
            if (used > limit)
            {
                if (used == limit + 1)
                {
                    log.warn("[内容安全] 第二通道单人当日审图已达上限,之后留给人工 limit={}", limit);
                }
                record("none", "image-person-limit", Reason.NO_OPENID);
                return false;
            }
        }
        return true;
    }

    private ExecutorService imagePool()
    {
        ExecutorService pool = imagePool;
        if (pool == null)
        {
            synchronized (this)
            {
                pool = imagePool;
                if (pool == null)
                {
                    int threads = Math.max(1, Math.min(MAX_SERVER_THREADS, properties.getImageServerConcurrency()));
                    AtomicInteger seq = new AtomicInteger();
                    ThreadPoolExecutor created = new ThreadPoolExecutor(threads, threads, 60, TimeUnit.SECONDS,
                            new LinkedBlockingQueue<>(64), task -> {
                                Thread thread = new Thread(task, "content-check-image-" + seq.incrementAndGet());
                                thread.setDaemon(true);
                                return thread;
                            });
                    created.allowCoreThreadTimeOut(true);
                    imagePool = pool = created;
                }
            }
        }
        return pool;
    }

    private static ImageResult imageResult(Verdict verdict)
    {
        return verdict == Verdict.PASS ? ImageResult.PASS
                : verdict == Verdict.VIOLATION ? ImageResult.RISKY : ImageResult.REVIEW;
    }

    private static String imageIdentityKey(ContentCheckProvider provider, String identity)
    {
        return DEDUP_KEY + provider.name() + ":image-id:" + sha256(identity.trim());
    }

    /** 同一内容在去重窗口内复用结论;否则计入当日调用数后送检,超时/5xx 最多重试一次。 */
    private Verdict checkOnce(ContentCheckProvider provider, String kind, String payload, Settings settings)
            throws Unavailable, LimitReached
    {
        return checkOnce(provider, kind, payload, settings, DEDUP_KEY + provider.name() + ":" + kind + ":" + sha256(payload));
    }

    private Verdict checkOnce(ContentCheckProvider provider, String kind, String payload, Settings settings,
                              String dedupKey) throws Unavailable, LimitReached
    {
        return checkOnce(provider, kind, payload, settings, dedupKey, 0L);
    }

    /** 最短一次外呼要留的时间;剩余不够就不再发(连同重试)。 */
    private static final long MIN_CALL_NANOS = TimeUnit.MILLISECONDS.toNanos(100);

    private Verdict checkOnce(ContentCheckProvider provider, String kind, String payload, Settings settings,
                              String dedupKey, long deadlineNanos) throws Unavailable, LimitReached
    {
        Verdict cached = cachedVerdict(dedupKey);
        if (cached != null)
        {
            return cached;
        }
        int attempts = 1 + Math.min(1, Math.max(0, properties.getMaxRetries()));
        Unavailable last = null;
        for (int attempt = 0; attempt < attempts; attempt++)
        {
            Settings call = settings;
            if (deadlineNanos != 0L)
            {
                long left = deadlineNanos - System.nanoTime();
                if (left < MIN_CALL_NANOS || Thread.currentThread().isInterrupted())
                {
                    throw last != null ? last : new Unavailable("deadline", false);
                }
                int leftMillis = (int) Math.min(Integer.MAX_VALUE, TimeUnit.NANOSECONDS.toMillis(left));
                call = new Settings(settings.endpoint(), settings.regionId(), settings.accessKeyId(),
                        settings.accessKeySecret(), settings.service(),
                        Math.min(settings.connectTimeoutMillis(), leftMillis),
                        Math.min(settings.readTimeoutMillis(), leftMillis));
            }
            reserveCall(provider.name());
            try
            {
                String requestId = UUID.randomUUID().toString();
                Verdict verdict = "image".equals(kind)
                        ? provider.checkImage(payload, requestId, call)
                        : provider.checkText(payload, requestId, call);
                if (verdict == null)
                {
                    throw new Unavailable("null", false);
                }
                remember(dedupKey, verdict);
                return verdict;
            }
            catch (Unavailable e)
            {
                last = e;
                if (!e.isRetryable())
                {
                    break;
                }
            }
        }
        throw last;
    }

    /** 当日计数 +1;Redis 不可用或超出上限都 fail-closed。 */
    private void reserveCall(String providerName) throws LimitReached
    {
        long limit = properties.getDailyLimit();
        Long count;
        try
        {
            count = limit <= 0 ? null : redisCache.incrementWithinWindow(
                    CALLS_KEY + providerName + ":" + today(), 2, TimeUnit.DAYS);
        }
        catch (RuntimeException e)
        {
            count = null;
        }
        if (count == null)
        {
            log.error("[内容安全告警] 第二通道调用计数不可用或上限未配置,fail-close provider={}", providerName);
            throw new LimitReached();
        }
        if (count > limit)
        {
            if (count == limit + 1)
            {
                log.error("[内容安全告警] 第二通道当日调用已达上限,之后全部 fail-close provider={} limit={}",
                        providerName, limit);
            }
            throw new LimitReached();
        }
    }

    private Verdict cachedVerdict(String key)
    {
        if (properties.getDedupSeconds() <= 0)
        {
            return null;
        }
        try
        {
            Object value = redisCache.getCacheObject(key);
            return value == null ? null : Verdict.valueOf(value.toString());
        }
        catch (RuntimeException e)
        {
            return null;
        }
    }

    private void remember(String key, Verdict verdict)
    {
        if (properties.getDedupSeconds() <= 0)
        {
            return;
        }
        try
        {
            redisCache.setCacheObject(key, verdict.name(), properties.getDedupSeconds(), TimeUnit.SECONDS);
        }
        catch (RuntimeException ignored)
        {
            // 去重只是省钱,失败不影响结论。
        }
    }

    /** 每个 provider 每天每种结论一条计数器(content-check:stats:日期:provider:结论),并打一行不含内容的日志。 */
    public void record(String providerName, String outcome, Reason reason)
    {
        log.info("[内容安全统计] provider={} outcome={} reason={}", providerName, outcome, reason);
        try
        {
            redisCache.incrementWithinWindow(STATS_KEY + today() + ":" + providerName + ":" + outcome, 8, TimeUnit.DAYS);
        }
        catch (RuntimeException ignored)
        {
            // 统计失败不影响审核结论。
        }
    }

    private Settings settings(String service)
    {
        if (!properties.isEnabled() || provider() == null || !regionAllowed())
        {
            return null;
        }
        String keyId = env(properties.getAccessKeyIdEnv());
        String keySecret = env(properties.getAccessKeySecretEnv());
        if (StringUtils.isBlank(properties.getEndpoint()) || StringUtils.isBlank(properties.getRegionId())
                || StringUtils.isBlank(keyId) || StringUtils.isBlank(keySecret) || StringUtils.isBlank(service))
        {
            return null;
        }
        return new Settings(properties.getEndpoint().trim(), properties.getRegionId().trim(), keyId, keySecret,
                service.trim(), Math.max(100, properties.getConnectTimeoutMillis()),
                Math.max(100, properties.getReadTimeoutMillis()));
    }

    private boolean regionAllowed()
    {
        String region = properties.getDeploymentRegion();
        if (StringUtils.isBlank(region))
        {
            return false;
        }
        for (String allowed : properties.getAllowedRegions())
        {
            if (allowed != null && allowed.trim().equalsIgnoreCase(region.trim()))
            {
                return true;
            }
        }
        return false;
    }

    private ContentCheckProvider provider()
    {
        String wanted = properties.getProvider();
        for (ContentCheckProvider provider : providers)
        {
            if (provider.name().equalsIgnoreCase(wanted == null ? "" : wanted.trim()))
            {
                return provider;
            }
        }
        return null;
    }

    private String env(String name)
    {
        if (StringUtils.isBlank(name))
        {
            return null;
        }
        try
        {
            return environment.apply(name.trim());
        }
        catch (RuntimeException e)
        {
            return null;
        }
    }

    private String today()
    {
        return LocalDate.now(clock.withZone(DAY_ZONE)).format(DAY);
    }

    /**
     * 按字素簇切片:每片 UTF-16 长度 ≤ max,绝不把一个字符(含代理对与组合 emoji)切成两半。
     * 单个字素簇本身超过 max 时整簇成一片(只可能在 max 极小时出现)。
     */
    static List<String> split(String text, int max)
    {
        List<String> parts = new ArrayList<>();
        if (text == null || text.isEmpty())
        {
            return parts;
        }
        BreakIterator boundaries = BreakIterator.getCharacterInstance(Locale.ROOT);
        boundaries.setText(text);
        int start = 0;
        int lastBoundary = 0;
        for (int end = boundaries.next(); end != BreakIterator.DONE; end = boundaries.next())
        {
            if (end - start > max && lastBoundary > start)
            {
                parts.add(text.substring(start, lastBoundary));
                start = lastBoundary;
            }
            lastBoundary = end;
        }
        if (start < text.length())
        {
            parts.add(text.substring(start));
        }
        return parts;
    }

    private static String sha256(String value)
    {
        try
        {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        }
        catch (Exception e)
        {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }

    private static final class LimitReached extends Exception
    {
        private static final long serialVersionUID = 1L;

        LimitReached()
        {
            super(null, null, false, false);
        }
    }
}
