package com.chengyinhub.business.service.ai.impl;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import com.chengyinhub.business.service.ai.AiProviderOutcomeUnknownException;
import com.chengyinhub.business.service.ai.AiServiceException;
import com.chengyinhub.business.service.support.CanonicalDigest;

/** Shared LLM call ceilings, independent of the user's refundable entitlement. No monetary estimates. */
@Component
public class AiProviderDailyBudget {
    private static final String PREFIX = "ai:{llm}:";
    private final RedisTemplate<Object,Object> redis;
    private final int providerLimit;
    private final int topicLimit;

    public AiProviderDailyBudget(RedisTemplate<Object,Object> redis,
            @Value("${ai.model.providerDailyCalls:1000}") int providerLimit,
            @Value("${ai.model.topicDailyCalls:100}") int topicLimit) {
        this.redis = redis;
        this.providerLimit = providerLimit;
        this.topicLimit = topicLimit;
    }

    // Keep the original stage identity across midnight, topic moves and provider switches.
    // Durable request replay remains owned by NPC and theme-draft services.
    record Attempt(List<Object> keys, int day, String trace) {
        static Attempt model(long member, String request, String trace, String provider, Long topic) {
            if (member <= 0 || request == null || request.isBlank() || trace == null || trace.isBlank()
                    || provider == null || provider.isBlank() || (topic != null && topic <= 0))
                throw new IllegalArgumentException("Invalid model dispatch");
            int day = Math.toIntExact(LocalDate.now(AiGatewayServiceImpl.QUOTA_ZONE).toEpochDay());
            String id = PREFIX + "attempt:" + CanonicalDigest.sha256Hex(member + "|llm|" + request.trim().toLowerCase(Locale.ROOT));
            String supplier = PREFIX + day + ":provider:" +
                    CanonicalDigest.sha256Hex(provider.trim().toLowerCase(Locale.ROOT));
            return new Attempt(topic == null ? List.of(id, supplier)
                    : List.of(id, supplier, PREFIX + day + ":topic:" + topic), day, trace);
        }
    }

    // Check both scopes before writing either. Set members are request digests, never prompts or user IDs.
    // Also check membership on loss of an individual receipt. A lost reply is not a new dispatch permit.
    private static final DefaultRedisScript<Long> RESERVE = new DefaultRedisScript<>("""
            if redis.call('EXISTS',KEYS[1]) == 1 then return -1 end
            if math.floor((tonumber(redis.call('TIME')[1]) + 28800) / 86400) ~= tonumber(ARGV[3]) then return -2 end
            for i=2,#KEYS do
                if redis.call('SISMEMBER',KEYS[i],KEYS[1]) == 1 then return -1 end
                if redis.call('SCARD',KEYS[i]) >= tonumber(ARGV[i-1]) then return 0 end
            end
            redis.call('SET',KEYS[1],ARGV[4],'EX',172800)
            for i=2,#KEYS do
                redis.call('SADD',KEYS[i],KEYS[1])
                redis.call('EXPIRE',KEYS[i],172800)
            end
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> RELEASE = new DefaultRedisScript<>("""
            if redis.call('GET',KEYS[1]) ~= ARGV[1] then return 0 end
            redis.call('SET',KEYS[1],'NOT_SENT','EX',172800)
            for i=2,#KEYS do redis.call('SREM',KEYS[i],KEYS[1]) end
            return 1
            """, Long.class);

    void reserve(Attempt attempt) {
        Long result = redis.execute(RESERVE, attempt.keys(), providerLimit, topicLimit, attempt.day(), attempt.trace());
        if (Long.valueOf(-1).equals(result))
            throw new AiProviderOutcomeUnknownException("请回查原请求，不能重复发送", null);
        if (Long.valueOf(0).equals(result))
            throw new AiServiceException(AiServiceException.Reason.RATE_LIMITED, "今日模型调用次数已用完");
        if (!Long.valueOf(1).equals(result)) throw new IllegalStateException("Model call allowance unavailable");
    }

    void releaseNotSent(Attempt attempt) {
        if (!Long.valueOf(1).equals(redis.execute(RELEASE, attempt.keys(), attempt.trace())))
            throw new IllegalStateException("Model call release unconfirmed");
    }
}
