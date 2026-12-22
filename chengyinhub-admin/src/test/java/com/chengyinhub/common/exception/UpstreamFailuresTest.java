package com.chengyinhub.common.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.chengyinhub.common.utils.http.HttpRequestException;
import java.net.SocketTimeoutException;
import java.sql.SQLTransientConnectionException;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.jdbc.CannotGetJdbcConnectionException;

class UpstreamFailuresTest {
    @Test
    void classifiesDependencyOutagesThroughCauseChain() {
        assertEquals(UpstreamFailures.Dependency.DB, UpstreamFailures.classify(
                new RuntimeException("wrap", new CannotGetJdbcConnectionException("down"))));
        assertEquals(UpstreamFailures.Dependency.DB, UpstreamFailures.classify(new SQLTransientConnectionException("x")));
        assertEquals(UpstreamFailures.Dependency.REDIS, UpstreamFailures.classify(new RedisConnectionFailureException("x")));
        assertEquals(UpstreamFailures.Dependency.OSS, UpstreamFailures.classify(new com.aliyun.oss.ClientException("net")));
        assertEquals(UpstreamFailures.Dependency.NETWORK, UpstreamFailures.classify(
                new IllegalStateException(new SocketTimeoutException("read"))));
        assertEquals(UpstreamFailures.Dependency.HTTP, UpstreamFailures.classify(new HttpRequestException("x", 503, true)));
    }

    @Test
    void ordinaryBugsAndClientErrorsAreNotUpstream() {
        assertNull(UpstreamFailures.classify(new NullPointerException()));
        assertNull(UpstreamFailures.classify(new HttpRequestException("bad request", 400, false)));
        assertNull(UpstreamFailures.classify(null));
    }
}
