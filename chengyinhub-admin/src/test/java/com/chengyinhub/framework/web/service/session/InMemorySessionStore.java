package com.chengyinhub.framework.web.service.session;

import com.chengyinhub.business.service.IAppSessionRegistryService;
import com.chengyinhub.common.constant.CacheConstants;
import com.chengyinhub.common.core.domain.model.LoginAppUser;
import com.chengyinhub.common.core.redis.RedisCache;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * 内存版 Redis：只实现会话路径用到的几条命令，语义与生产一致
 * （setIfPresent = SET XX，原子；delete 即刻生效）。会话索引为每会员一个集合。
 */
final class InMemorySessionStore {

    final Map<String, Object> values = new ConcurrentHashMap<>();
    final Map<Long, Set<String>> index = new ConcurrentHashMap<>();
    final Map<Long, AtomicLong> epochs = new ConcurrentHashMap<>();
    final Map<String, AtomicLong> counters = new ConcurrentHashMap<>();

    final RedisCache cache = new RedisCache() {
        @Override
        public <T> void setCacheObject(String key, T value, Integer timeout, TimeUnit timeUnit) {
            values.put(key, value);
        }

        @Override
        public Boolean setIfPresent(String key, Object value, Integer timeout, TimeUnit timeUnit) {
            return values.replace(key, value) != null;
        }

        @Override
        @SuppressWarnings("unchecked")
        public <T> T getCacheObject(String key) {
            return (T) values.get(key);
        }

        @Override
        public boolean deleteObject(String key) {
            return values.remove(key) != null;
        }

        @Override
        public Long incrementWithinWindow(String key, Integer timeout, TimeUnit timeUnit) {
            return counters.computeIfAbsent(key, k -> new AtomicLong()).incrementAndGet();
        }
    };

    final IAppSessionRegistryService registry = new IAppSessionRegistryService() {
        @Override
        public long currentOrCreateEpoch(Long memberId) {
            return epochs.computeIfAbsent(memberId, k -> new AtomicLong(1)).get();
        }

        @Override
        public boolean isCurrentEpoch(Long memberId, Long epoch) {
            return epoch != null && currentOrCreateEpoch(memberId) == epoch;
        }

        @Override
        public void registerToken(Long memberId, String token, long ttlMillis) {
            index.computeIfAbsent(memberId, k -> ConcurrentHashMap.newKeySet()).add(token);
        }

        @Override
        public void unregisterToken(Long memberId, String token) {
            Set<String> tokens = index.get(memberId);
            if (tokens != null) {
                tokens.remove(token);
            }
        }

        @Override
        public Set<String> listTokens(Long memberId) {
            Set<String> tokens = index.get(memberId);
            return tokens == null ? Set.of() : Set.copyOf(tokens);
        }

        @Override
        public void revokeAll(Long memberId) {
            epochs.computeIfAbsent(memberId, k -> new AtomicLong(1)).incrementAndGet();
            Set<String> tokens = index.remove(memberId);
            if (tokens != null) {
                tokens.forEach(token -> values.remove(CacheConstants.LOGIN_APP_TOKEN_KEY + token));
            }
        }

        /** 与生产一致：推进代次，当前会话换到新代次留下，其余会话与索引条目删除。 */
        @Override
        public boolean endOtherSessions(LoginAppUser session) {
            Long memberId = session.getUserId();
            if (session.getSessionEpoch() == null || !isCurrentEpoch(memberId, session.getSessionEpoch())
                    || !values.containsKey(key(session.getToken()))) {
                return false;
            }
            session.setSessionEpoch(epochs.get(memberId).incrementAndGet());
            values.put(key(session.getToken()), session);
            Set<String> tokens = index.get(memberId);
            if (tokens != null) {
                for (String token : Set.copyOf(tokens)) {
                    if (!token.equals(session.getToken())) {
                        values.remove(key(token));
                        tokens.remove(token);
                    }
                }
            }
            return true;
        }

        @Override
        public String beginMemberMutation(Long memberId) {
            revokeAll(memberId);
            return "mutation";
        }

        @Override
        public void finishMemberMutation(Long memberId, String mutationId) {
        }

        @Override
        public void finishMemberMutationAfterTransaction(Long memberId, String mutationId) {
        }
    };

    String key(String token) {
        return CacheConstants.LOGIN_APP_TOKEN_KEY + token;
    }
}
