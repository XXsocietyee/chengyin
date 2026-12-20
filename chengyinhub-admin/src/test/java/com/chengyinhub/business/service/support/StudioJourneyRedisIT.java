package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Real Redis CAS and transaction callbacks. MySQL projection is separately covered by StudioReleaseMapperMySqlIT. */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_STUDIO_REDIS_IT", matches = "1")
class StudioJourneyRedisIT {
    @Test @Timeout(45)
    void rejectedAttemptSurvivesRollbackAndIsRecoveredExactlyOnce() throws Exception {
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
            long teamId = 1L + (UUID.randomUUID().getMostSignificantBits() & 0x3fffffffL);
            long captain = 11L;
            UUID release = UUID.randomUUID(), start = UUID.randomUUID();
            String board = "studio:trial:v1:" + teamId, pending = "studio:pending:v1:" + release;
            String marker = "studio:launch:v1:" + CanonicalDigest.sha256Hex(board + ":" + start);
            List<String> owned = List.of(board, pending, marker);
            for (String key : owned) assertEquals(false, redis.hasKey(key), "Refusing a pre-existing key");
            var tx = new TransactionTemplate(new DataSourceTransactionManager(new UnpooledDataSource(
                    "org.h2.Driver", "jdbc:h2:mem:journey_" + System.nanoTime(), "sa", "")));
            var teams = mock(PlayTeamMapper.class);
            var team = new PlayTeam();
            team.setId(teamId);
            team.setLeaderMemberId(captain);
            team.setStatus(PlayTeam.STATUS_STARTED);
            var player = new PlayTeamMember();
            player.setMemberId(captain);
            when(teams.selectPlayTeamById(teamId)).thenReturn(team);
            when(teams.selectPlayTeamByIdForUpdate(teamId)).thenReturn(team);
            when(teams.selectActiveMembers(teamId)).thenReturn(List.of(player));
            var im = mock(IImService.class);
            when(im.readTeamChannel(captain, teamId)).thenReturn(Map.of("exists", true));
            var runs = mock(StudioReleaseRunMapper.class);
            var channel = new StudioChannelService(new StudioPreviewService(), teams, im, redis, runs,
                    mock(StudioSiteBindingService.class));
            String document = """
                    {"format":"chein.studio/1","story":{"title":"灯","style":"paper","scenes":[
                    {"id":"%s","game":"quiz","prompt":"船灯的颜色","items":"蓝色\\n红色","route":"both",
                     "payoff":"已确认","hint":"","clueA":"","clueB":""}]}}
                    """.formatted(UUID.randomUUID());
            when(runs.lockedRelease(anyString(), eq(CanonicalDigest.sha256Hex(document)))).thenReturn(release.toString());
            try {
                var view = tx.execute(status -> channel.startRelease(captain, teamId, start,
                        document.getBytes(StandardCharsets.UTF_8), release, null));
                assertNotNull(view);
                var bad = new StudioChannelService.Answer(teamId, UUID.fromString(view.roomId()), view.revision(),
                        UUID.randomUUID(), "红色");
                var hash = redis.<String, String>opsForHash();
                assertNull(hash.get(pending, view.roomId()));
                clearInvocations(runs);
                assertEquals(422, assertThrows(ServiceException.class, () ->
                        tx.execute(status -> channel.answer(captain, bad))).getCode());
                verify(runs, never()).measures(anyString(), anyList());
                String facts = hash.get(pending, view.roomId());
                assertNotNull(facts);
                for (String secret : List.of("红色", "蓝色", "team", "member", "rejected", bad.requestId().toString()))
                    assertFalse(facts.contains(secret));
                assertEquals(1, new ObjectMapper().readTree(facts).path("measures").get(0).path("errors").asInt());
                assertEquals(422, assertThrows(ServiceException.class, () ->
                        tx.execute(status -> channel.answer(captain, bad))).getCode());
                assertEquals(facts, hash.get(pending, view.roomId()));
                clearInvocations(runs);
                assertEquals(view, tx.execute(status -> channel.state(captain, teamId)));
                assertNull(hash.get(pending, view.roomId()));
                assertEquals(view, tx.execute(status -> channel.state(captain, teamId)));
                verify(runs, times(1)).measures(view.roomId(), List.of(new StudioReleaseRunMapper.Measure(1, 1, null)));
                verify(runs, never()).finish(anyString());
            } finally {
                redis.delete(owned);
            }
        } finally {
            factory.destroy();
        }
    }
}
