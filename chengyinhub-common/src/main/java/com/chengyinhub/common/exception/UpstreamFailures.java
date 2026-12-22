package com.chengyinhub.common.exception;

import java.util.Set;
import com.chengyinhub.common.utils.http.HttpRequestException;

/**
 * 判断一个异常是否属于「依赖暂时不可用」(数据库/Redis/OSS/第三方 HTTP 的连接失败或超时)。
 * 这类失败对用户统一为 {@link ErrorCode#UPSTREAM_UNAVAILABLE}(可重试),与代码缺陷区分开。
 *
 * <p>按类名(含父类)匹配,common 不必为了分类而硬依赖 JDBC/Lettuce/Druid/OSS 的具体版本。</p>
 */
public final class UpstreamFailures
{
    public enum Dependency { DB, REDIS, OSS, HTTP, NETWORK }

    private static final Set<String> DB_TYPES = Set.of(
            "org.springframework.jdbc.CannotGetJdbcConnectionException",
            "org.springframework.dao.DataAccessResourceFailureException",
            "org.springframework.dao.QueryTimeoutException",
            "org.springframework.dao.TransientDataAccessResourceException",
            "com.alibaba.druid.pool.GetConnectionTimeoutException",
            "java.sql.SQLTransientConnectionException",
            "java.sql.SQLTimeoutException",
            "java.sql.SQLNonTransientConnectionException");

    private static final Set<String> REDIS_TYPES = Set.of(
            "org.springframework.data.redis.RedisConnectionFailureException",
            "org.springframework.data.redis.connection.PoolException",
            "io.lettuce.core.RedisConnectionException",
            "io.lettuce.core.RedisCommandTimeoutException");

    private static final Set<String> OSS_TYPES = Set.of("com.aliyun.oss.ClientException");

    private static final Set<String> NETWORK_TYPES = Set.of(
            "java.net.SocketTimeoutException",
            "java.net.ConnectException",
            "java.net.UnknownHostException",
            "java.net.http.HttpTimeoutException",
            "java.util.concurrent.TimeoutException",
            "org.apache.http.conn.ConnectTimeoutException");

    private UpstreamFailures()
    {
    }

    /** 返回识别到的依赖类别;不是依赖故障返回 null。最多看 8 层 cause,防环。 */
    public static Dependency classify(Throwable failure)
    {
        for (int depth = 0; failure != null && depth < 8; depth++, failure = failure.getCause())
        {
            if (failure instanceof HttpRequestException)
            {
                HttpRequestException http = (HttpRequestException) failure;
                if (http.isRetryable() || http.getStatusCode() == 0 || http.getStatusCode() >= 500) return Dependency.HTTP;
                return null;
            }
            // Redis 的连接异常继承自 DataAccessResourceFailureException,必须先于 DB 判定。
            if (isA(failure, REDIS_TYPES)) return Dependency.REDIS;
            if (isA(failure, DB_TYPES)) return Dependency.DB;
            if (isA(failure, OSS_TYPES)) return Dependency.OSS;
            if (isA(failure, NETWORK_TYPES)) return Dependency.NETWORK;
            if (failure.getCause() == failure) break;
        }
        return null;
    }

    private static boolean isA(Throwable failure, Set<String> names)
    {
        for (Class<?> type = failure.getClass(); type != null && type != Object.class; type = type.getSuperclass())
        {
            if (names.contains(type.getName())) return true;
        }
        return false;
    }
}
