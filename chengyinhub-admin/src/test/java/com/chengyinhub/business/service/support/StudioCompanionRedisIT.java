package com.chengyinhub.business.service.support;

import static com.chengyinhub.business.service.support.StudioCompanionService.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Production Lua against the same opt-in scratch runner as StudioVaultRedisIT. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_STUDIO_REDIS_IT", matches = "1")
class StudioCompanionRedisIT {
    @Test @Timeout(40)
    void casReadBarrierMarkerDeadlineAndWithdrawal() throws Exception {
        assertEquals("github-hosted", System.getenv("RUNNER_ENVIRONMENT"));
        assertEquals("127.0.0.1", System.getenv("CHENGYIN_AI_REDIS_IT_HOST"));
        assertEquals("15", System.getenv("CHENGYIN_AI_REDIS_IT_DATABASE"));
        int port = Integer.parseInt(System.getenv("CHENGYIN_AI_REDIS_IT_PORT"));
        assertTrue(port > 0 && port <= 65535);
        var config = new RedisStandaloneConfiguration("127.0.0.1", port);
        config.setDatabase(15);
        String password = System.getenv("CHENGYIN_AI_REDIS_IT_PASSWORD");
        if (password != null && !password.isEmpty()) config.setPassword(password);
        var factory = new LettuceConnectionFactory(config);
        factory.afterPropertiesSet();
        try {
            var redis = new StringRedisTemplate(factory);
            UUID room = UUID.randomUUID();
            String scope = CanonicalDigest.sha256Hex(room.toString());
            String root = "studio:companion:fixture:" + room;
            String pair = "studio:companion:v1:" + room + ":" + scope;
            String marks = pair + ":area";
            assertFalse(Boolean.TRUE.equals(redis.hasKey(pair)));
            assertFalse(Boolean.TRUE.equals(redis.hasKey(marks)));
            String live = "{\"roomId\":\"" + room + "\"}";
            assertEquals(Boolean.TRUE, redis.opsForValue().setIfAbsent(root, live, Duration.ofSeconds(55)));
            try {
                var rooms = mock(StudioChannelService.class);
                when(rooms.companionActor(10L, 7L, room, 2)).thenReturn(new Actor(root, 1, "B", scope, 0, 0));
                when(rooms.companionActor(20L, 7L, room, 1)).thenReturn(new Actor(root, 2, "A", scope, 0, 0));
                var service = new StudioCompanionService(rooms, redis);
                var offer = new Command(7L, room, 2, scope, 0, Feature.AREA, Action.OFFER, null);
                try (var pool = Executors.newFixedThreadPool(2)) {
                    var a = pool.submit(() -> offered(service, offer));
                    var b = pool.submit(() -> offered(service, offer));
                    assertNotEquals(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS));
                }
                var accept = new Command(7L, room, 1, scope, 1, Feature.AREA, Action.ACCEPT, null);
                assertEquals(Status.MUTUAL, service.act(20L, accept).area());
                var cell = new Cell(6123, 1024);
                service.act(10L, new Command(7L, room, 2, scope, 2, Feature.AREA, Action.MARK, cell));
                assertEquals(cell, service.state(20L, 7L, room, 1).peerArea());
                for (var key : List.of(pair, marks)) {
                    long left = redis.getExpire(key, TimeUnit.MILLISECONDS);
                    assertTrue(left > 0 && left <= 55000);
                }
                assertFalse(redis.opsForValue().get(pair).contains("column"));
                // Simulate a mute committed after actor lookup: the Lua read barrier must still refuse.
                redis.opsForValue().set(root, "{\"roomId\":\"" + room +
                        "\",\"mutes\":{\"2\":{\"revision\":1,\"slots\":{\"1\":true}}}}", Duration.ofSeconds(45));
                assertThrows(ServiceException.class, () -> service.state(10L, 7L, room, 2));
                redis.opsForValue().set(root, live, Duration.ofSeconds(40));
                service.act(20L, new Command(7L, room, 1, scope, 3, Feature.AREA, Action.WITHDRAW, null));
                assertEquals(Boolean.FALSE, redis.hasKey(marks));
                assertNull(service.state(10L, 7L, room, 2).myArea());
                redis.delete(root);
                assertThrows(ServiceException.class, () -> service.state(20L, 7L, room, 1));
            } finally {
                redis.delete(List.of(root, pair, marks));
            }
        } finally {
            factory.destroy();
        }
    }

    private static boolean offered(StudioCompanionService service, Command input) {
        try { return service.act(10L, input).area() == Status.SENT; }
        catch (ServiceException ex) { assertEquals(409, ex.getCode()); return false; }
    }
}
