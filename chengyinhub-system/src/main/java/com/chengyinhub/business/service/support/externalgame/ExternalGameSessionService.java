package com.chengyinhub.business.service.support.externalgame;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

/** 仅供免费目录试玩。客户端持有 nonce，结果签名只检查报文一致性，不能证明通关。 */
@Service
public class ExternalGameSessionService {
    private static final Duration TTL = Duration.ofMinutes(30);
    private static final String PREFIX = "external-game:trial:v1:";
    // 同一个键原子地从未提交变为已提交。过期后不能复活，重复提交不续期。
    private static final DefaultRedisScript<Long> FINISH = new DefaultRedisScript<>("""
            local ttl = redis.call('PTTL', KEYS[1])
            if ttl <= 0 then return 0 end
            local state = redis.call('GET', KEYS[1])
            if state == ARGV[2] then return 2 end
            if state ~= ARGV[1] then return -1 end
            redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
            return 1
            """, Long.class);

    private final ExternalGameService catalog;
    private final ExternalGameSigner signer;
    private final StringRedisTemplate redis;

    public ExternalGameSessionService(ExternalGameService catalog, ExternalGameSigner signer, StringRedisTemplate redis) {
        this.catalog = catalog;
        this.signer = signer;
        this.redis = redis;
    }

    public record StartRequest(String gameId, Long nodeId, Long topicId, Long activityId) { }
    public record ResultRequest(String nonce, Boolean passed, Long score, Long durationMs,
                                String resultDigest, String resultSignature) { }

    public Map<String, Object> start(Long userId, StartRequest request) {
        requireMember(userId);
        if (request == null || !ExternalGamePackageValidator.isValidPackageId(request.gameId())) {
            throw new ServiceException("游戏标识无效", 400);
        }
        if (request.nodeId() != null || request.topicId() != null || request.activityId() != null) {
            throw new ServiceException("目录试玩不支持站点或活动结算", 409);
        }
        String game = request.gameId();
        Release pinned = freeRelease(game);
        String release = pinned.identity();
        String id = "EGS_" + UUID.randomUUID();
        String nonce = UUID.randomUUID().toString();
        long issued = System.currentTimeMillis();
        String signature = signer.sign("EXTGAME_TRIAL_V1|" + id + "|" + game + "|" + release + "|" + nonce + "|" + issued);
        if (signature == null || signature.isBlank()) throw new ServiceException("游戏签名暂不可用", 503);
        String state = JSON.toJSONString(Map.of("owner", userId, "game", game, "release", release, "nonce", nonce));
        if (!Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(PREFIX + id, state, TTL))) {
            throw new ServiceException("试玩会话创建失败", 503);
        }
        return Map.of("sessionId", id, "gameId", game, "nonce", nonce, "issuedAtMs", issued, "sessionSignature", signature, "sha256", pinned.sha256());
    }

    public Map<String, Object> result(Long userId, String sessionId, ResultRequest request) {
        requireMember(userId);
        if (sessionId == null || !sessionId.matches("EGS_[a-f0-9-]{36}") || request == null
                || request.passed() == null || request.durationMs() == null || request.durationMs() < 0
                || request.durationMs() > TTL.toMillis() || request.resultDigest() == null
                || request.resultDigest().isEmpty() || request.resultDigest().codePointCount(0, request.resultDigest().length()) > 128
                || request.resultSignature() == null || !request.resultSignature().matches("[0-9a-f]{64}")) {
            throw new ServiceException("试玩结果参数无效", 400);
        }
        String key = PREFIX + sessionId;
        String raw = redis.opsForValue().get(key);
        if (raw == null) throw new ServiceException("试玩会话已失效", 410);
        JSONObject state = JSON.parseObject(raw);
        if (!userId.equals(state.getLong("owner"))) throw new ServiceException("无权提交该试玩会话", 403);
        String game = state.getString("game");
        if (!state.getString("nonce").equals(request.nonce()) || !validSignature(sessionId, game, request)) {
            throw new ServiceException("试玩结果签名无效", 403);
        }
        if (!freeRelease(game).identity().equals(state.getString("release"))) throw new ServiceException("游戏版本已变化", 410);

        String previous = state.getString("receipt");
        if (previous != null && !previous.equals(request.resultSignature())) throw conflict();
        state.put("receipt", request.resultSignature());
        Long result = redis.execute(FINISH, List.of(key), raw, state.toJSONString());
        if (result == null) throw new ServiceException("试玩回执暂不可用", 503);
        if (result == 0) throw new ServiceException("试玩会话已失效", 410);
        if (result != 1 && result != 2) throw conflict();
        return Map.of("sessionId", sessionId, "gameId", game, "passed", request.passed(), "replayed", result == 2,
                "xpAwarded", 0, "nodeCompleted", false, "trafficEligible", false);
    }

    private record Release(String id, String sha256) {
        String identity() { return id + "|" + sha256; }
    }

    private Release freeRelease(String game) {
        Map<String, Object> fact = catalog.catalogDetail(game);
        if (!game.equals(fact.get("gameId")) || !"NONE".equals(fact.get("monetization"))
                || fact.get("submissionId") == null || !fact.get("submissionId").toString().matches("[1-9][0-9]*")
                || !(fact.get("sha256") instanceof String digest) || !digest.matches("[a-f0-9]{64}")) {
            throw new ServiceException("仅支持已发布的免费目录游戏", 403);
        }
        return new Release(fact.get("submissionId").toString(), digest);
    }

    private static boolean validSignature(String id, String game, ResultRequest result) {
        // Swift 允许自定义游戏摘要，缺省时才由客户端计算 SHA-256。可选 score 缺省时保留空字段。
        String payload = String.join("|", "EXTGAME_RESULT", id, game, result.nonce(), result.passed() ? "1" : "0",
                result.score() == null ? "" : result.score().toString(), result.durationMs().toString(), result.resultDigest());
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(result.nonce().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return MessageDigest.isEqual(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)),
                    HexFormat.of().parseHex(result.resultSignature()));
        } catch (GeneralSecurityException unavailable) {
            throw new IllegalStateException(unavailable);
        }
    }

    private static void requireMember(Long userId) {
        if (userId == null || userId <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException conflict() {
        return new ServiceException("该试玩会话已提交其他结果", 409);
    }
}
