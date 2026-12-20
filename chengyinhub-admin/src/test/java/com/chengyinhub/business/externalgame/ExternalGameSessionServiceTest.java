package com.chengyinhub.business.externalgame;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.service.support.externalgame.ExternalGameService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSessionService;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSessionService.ResultRequest;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSessionService.StartRequest;
import com.chengyinhub.business.service.support.externalgame.ExternalGameSigner;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

class ExternalGameSessionServiceTest {
    private static final String ID = "EGS_12345678-1234-4321-8123-123456789abc";
    private static final String PREFIX = "external-game:trial:v1:";
    private static final String SHA = "c".repeat(64);
    private static final StartRequest TRIAL = new StartRequest("rpg.one", null, null, null);
    // Independent K60 vectors: SHA256("1:88:42000"), SHA256("0::6000"), and a game-supplied digest.
    private static final ResultRequest PASS = new ResultRequest("n-123", true, 88L, 42_000L,
            "f49bd0a75aa2c2e95224c9d6780b32ddfd7b426528c26e251a326633bfb4128f",
            "93fb76389f2da2e1e95c3daed428056cb5575a6aa5fae9806893cabd97a08b78");
    private static final ResultRequest FAIL = new ResultRequest("n-123", false, null, 6000L,
            "7dba8af6d027ab27aa5e124d7a6fb21b7c995600f35b187c7d2facb620287370",
            "de491eb35640bdcda665978ae1cd6c53c93c12673ed1e5b090fdf13a4c89d98e");
    private static final ResultRequest CUSTOM = new ResultRequest("n-123", true, 92L, 12_000L, "dig1",
            "cb4b6e562c407342e7735ebd88dd4bc86ed47742e3b852475501980daba46e83");
    private final ExternalGameService catalog = mock(ExternalGameService.class);
    private final ExternalGameSigner signer = mock(ExternalGameSigner.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final ExternalGameSessionService sessions = new ExternalGameSessionService(catalog, signer, redis);
    private final String state = JSON.toJSONString(Map.of("owner", 7, "game", "rpg.one",
            "release", "9|" + SHA, "nonce", "n-123"));

    @BeforeEach void setup() {
        when(catalog.catalogDetail("rpg.one")).thenReturn(Map.of("gameId", "rpg.one", "monetization", "NONE",
                "submissionId", "9", "sha256", SHA));
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(PREFIX + ID)).thenReturn(state);
    }

    @Test void signedTrialIsBoundToMemberAndPublishedPackageWithFixedExpiry() {
        when(signer.sign(anyString())).thenReturn("ticket-signature");
        var saved = ArgumentCaptor.forClass(String.class);
        when(values.setIfAbsent(anyString(), anyString(), eq(Duration.ofMinutes(30)))).thenReturn(true);
        var ticket = sessions.start(7L, TRIAL);
        assertEquals("rpg.one", ticket.get("gameId"));
        assertNull(ticket.get("nodeId"));
        assertEquals(SHA, ticket.get("sha256"));
        assertEquals("ticket-signature", ticket.get("sessionSignature"));
        assertTrue(ticket.get("sessionId").toString().matches("EGS_[a-f0-9-]{36}"));
        verify(values).setIfAbsent(eq(PREFIX + ticket.get("sessionId")), saved.capture(), eq(Duration.ofMinutes(30)));
        var stored = JSON.parseObject(saved.getValue());
        assertEquals(7L, stored.getLong("owner"));
        assertEquals(ticket.get("nonce"), stored.getString("nonce"));
        assertEquals(ticket.get("gameId"), stored.getString("game"));
        assertEquals("9|" + SHA, stored.getString("release"));
    }

    @Test void rejectsAnonymousStationContextUnavailableSigningAndPaidCatalog() {
        rejected(401, () -> sessions.start(null, TRIAL));
        rejected(400, () -> sessions.start(7L, new StartRequest("../bad", null, null, null)));
        rejected(409, () -> sessions.start(7L, new StartRequest("rpg.one", 501L, null, null)));
        rejected(409, () -> sessions.start(7L, new StartRequest("rpg.one", null, 1L, null)));
        rejected(409, () -> sessions.start(7L, new StartRequest("rpg.one", null, null, 2L)));
        verifyNoInteractions(catalog);
        when(signer.sign(anyString())).thenReturn("");
        rejected(503, () -> sessions.start(7L, TRIAL));
        when(catalog.catalogDetail("rpg.one")).thenReturn(Map.of("gameId", "rpg.one", "monetization", "PAID",
                "submissionId", "9", "sha256", SHA));
        rejected(403, () -> sessions.start(7L, TRIAL));
        verifyNoInteractions(values);
    }

    @Test void authenticatedReceiptNeverGrantsPointsTrafficOrStationProgress() {
        for (var request : List.of(PASS, FAIL, CUSTOM)) {
            when(redis.execute(anyScript(), eq(List.of(PREFIX + ID)), eq(state), contains(request.resultSignature())))
                    .thenReturn(1L, 2L);
            var first = sessions.result(7L, ID, request);
            assertEquals(Map.of("sessionId", ID, "gameId", "rpg.one", "passed", request.passed(), "replayed", false,
                    "xpAwarded", 0, "nodeCompleted", false, "trafficEligible", false), first);
            assertEquals(true, sessions.result(7L, ID, request).get("replayed"));
        }
    }

    @Test void staleReadRaceCanLoseToExpiryOrDifferentReceiptWithoutOverwritingIt() {
        when(redis.execute(anyScript(), eq(List.of(PREFIX + ID)), eq(state), contains(PASS.resultSignature())))
                .thenReturn(0L, -1L);
        rejected(410, () -> sessions.result(7L, ID, PASS));
        rejected(409, () -> sessions.result(7L, ID, PASS));
        var previous = JSON.parseObject(state);
        previous.put("receipt", PASS.resultSignature());
        when(values.get(PREFIX + ID)).thenReturn(previous.toJSONString());
        rejected(409, () -> sessions.result(7L, ID, FAIL));
        verify(redis, times(2)).execute(anyScript(), anyList(), anyString(), anyString());
    }

    @Test void rejectsOtherOwnersTamperedBodiesAndExpiredOrReplacedPackages() {
        rejected(403, () -> sessions.result(8L, ID, PASS));
        rejected(403, () -> sessions.result(7L, ID, new ResultRequest("other", true, 88L, 42_000L,
                PASS.resultDigest(), PASS.resultSignature())));
        rejected(403, () -> sessions.result(7L, ID, new ResultRequest("n-123", true, 89L, 42_000L,
                PASS.resultDigest(), PASS.resultSignature())));
        rejected(400, () -> sessions.result(7L, ID, new ResultRequest("n-123", true, 88L, 1_800_001L,
                PASS.resultDigest(), PASS.resultSignature())));
        when(catalog.catalogDetail("rpg.one")).thenReturn(Map.of("gameId", "rpg.one", "monetization", "NONE",
                "submissionId", "10", "sha256", SHA)).thenThrow(new ServiceException("游戏不在目录中", 404));
        rejected(410, () -> sessions.result(7L, ID, PASS));
        rejected(404, () -> sessions.result(7L, ID, PASS));
        when(values.get(PREFIX + ID)).thenReturn(null);
        rejected(410, () -> sessions.result(7L, ID, PASS));
        verify(redis, never()).execute(anyScript(), anyList(), anyString(), anyString());
    }

    @SuppressWarnings("unchecked")
    private static RedisScript<Long> anyScript() { return any(RedisScript.class); }

    private static void rejected(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }
}
