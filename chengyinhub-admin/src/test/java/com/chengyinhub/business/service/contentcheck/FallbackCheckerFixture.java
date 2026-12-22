package com.chengyinhub.business.service.contentcheck;

import java.util.List;
import java.util.Map;

import com.chengyinhub.common.core.redis.RedisCache;

/** 测试用:包外(IM 测试)造一个打本机假服务商的真 FallbackContentChecker,密钥只走注入的假环境。 */
public final class FallbackCheckerFixture
{
    private FallbackCheckerFixture()
    {
    }

    public static FallbackContentChecker create(FallbackContentCheckProperties properties, RedisCache redisCache)
    {
        FallbackContentChecker checker = new FallbackContentChecker(properties,
                List.of(new AliyunGreenContentCheckProvider()), redisCache);
        Map<String, String> env = Map.of(properties.getAccessKeyIdEnv(), "fake-key-id-for-tests",
                properties.getAccessKeySecretEnv(), "test-key-secret-value");
        checker.setEnvironment(env::get);
        return checker;
    }
}
