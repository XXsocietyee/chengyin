package com.chengyinhub.business.service.push;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * 一次 APNs 请求(HTTP/2,JDK 自带 HttpClient)。只负责发与把苹果的回答归类,不碰数据库。线程安全:
 * 发送任务在多个线程上共用同一个实例(HTTP/2 同一连接多路复用)。
 * 每次 send 最长 requestTimeout(含读正文),超时按 RETRY/TIMEOUT 返回。
 * 设备令牌只出现在请求路径里,不进日志与异常信息。
 */
public final class ApnsClient
{
    public enum Outcome
    {
        /** 200:苹果已接收。 */
        SENT,
        /** 410,或 400 BadDeviceToken / DeviceTokenNotForTopic:这个令牌不能再用。 */
        TOKEN_GONE,
        /** 403 ExpiredProviderToken / InvalidProviderToken:重签 provider token 后重试。 */
        PROVIDER_TOKEN_REJECTED,
        /** 429、5xx、超时、断连:稍后重试。 */
        RETRY,
        /** 其他 4xx:不重试。 */
        PERMANENT
    }

    public record Result(Outcome outcome, int status, String reason, Long timestampMillis) { }

    private final HttpClient http;
    private final Duration requestTimeout;

    public ApnsClient(HttpClient http, Duration requestTimeout)
    {
        this.http = http;
        this.requestTimeout = requestTimeout;
    }

    public static HttpClient defaultHttpClient()
    {
        return HttpClient.newBuilder().version(HttpClient.Version.HTTP_2)
                .connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    }

    public Result send(String baseUrl, String deviceToken, String topic, String providerToken, String payloadJson,
                       long expirationEpochSeconds, String collapseId)
    {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + "/3/device/" + deviceToken))
                .timeout(requestTimeout)
                .version(HttpClient.Version.HTTP_2)
                .header("authorization", "bearer " + providerToken)
                .header("apns-topic", topic)
                .header("apns-push-type", "alert")
                .header("apns-priority", "10")
                .header("apns-expiration", String.valueOf(expirationEpochSeconds))
                .header("content-type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payloadJson, StandardCharsets.UTF_8));
        if (collapseId != null && !collapseId.isEmpty()) request.header("apns-collapse-id", collapseId);
        HttpResponse<String> response;
        // HttpRequest.timeout 只管到响应头;正文迟迟不来时 send() 可以一直挂着。这里给整个请求(含正文)一个硬上限,
        // 发送任务的租约计算依赖它(ApnsPushSender.SEND_DEADLINE_MILLIS)。
        CompletableFuture<HttpResponse<String>> pending =
                http.sendAsync(request.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        try
        {
            response = pending.get(requestTimeout.toMillis(), TimeUnit.MILLISECONDS);
        }
        catch (TimeoutException hardTimeout)
        {
            pending.cancel(true);
            return new Result(Outcome.RETRY, 0, "TIMEOUT", null);
        }
        catch (ExecutionException failed)
        {
            pending.cancel(true);
            if (failed.getCause() instanceof HttpTimeoutException) return new Result(Outcome.RETRY, 0, "TIMEOUT", null);
            return new Result(Outcome.RETRY, 0, "CONNECTION", null);
        }
        catch (InterruptedException interrupted)
        {
            pending.cancel(true);
            Thread.currentThread().interrupt();
            return new Result(Outcome.RETRY, 0, "INTERRUPTED", null);
        }
        return classify(response.statusCode(), response.body());
    }

    static Result classify(int status, String body)
    {
        String reason = null;
        Long timestamp = null;
        try
        {
            JSONObject json = body == null || body.isBlank() ? null : JSON.parseObject(body);
            if (json != null)
            {
                reason = json.getString("reason");
                timestamp = json.getLong("timestamp");
            }
        }
        catch (RuntimeException ignored)
        {
            reason = null;
        }
        reason = safeReason(reason, status);
        if (status == 200) return new Result(Outcome.SENT, status, "OK", null);
        if (status == 410) return new Result(Outcome.TOKEN_GONE, status, reason, timestamp);
        if (status == 400 && ("BadDeviceToken".equals(reason) || "DeviceTokenNotForTopic".equals(reason)))
            return new Result(Outcome.TOKEN_GONE, status, reason, null);
        if (status == 403 && ("ExpiredProviderToken".equals(reason) || "InvalidProviderToken".equals(reason)))
            return new Result(Outcome.PROVIDER_TOKEN_REJECTED, status, reason, null);
        if (status == 429 || status >= 500) return new Result(Outcome.RETRY, status, reason, null);
        return new Result(Outcome.PERMANENT, status, reason, null);
    }

    /** 落库/日志用:只保留苹果 reason 的字母数字,截到 48 个字符。 */
    static String safeReason(String reason, int status)
    {
        if (reason == null || !reason.matches("[A-Za-z0-9_]{1,48}")) return "HTTP_" + status;
        return reason;
    }
}
