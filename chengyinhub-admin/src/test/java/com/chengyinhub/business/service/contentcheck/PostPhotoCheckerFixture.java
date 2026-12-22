package com.chengyinhub.business.service.contentcheck;

import java.util.List;
import java.util.Map;

import com.chengyinhub.common.core.redis.RedisCache;

/** 测试用:包外造一个打本机假服务商的真 FallbackContentChecker,密钥只走注入的假环境。 */
public final class PostPhotoCheckerFixture
{
    private PostPhotoCheckerFixture()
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

    /** 与 FallbackContentCheckTest 相同的服务商应答格式。 */
    public static String providerAnswer(String riskLevel)
    {
        return FallbackContentCheckTest.riskLevel(riskLevel);
    }
}
