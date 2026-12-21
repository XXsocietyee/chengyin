package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper.MemoryStage;
import com.chengyinhub.business.service.support.StudioMemoryService.Clear;
import com.chengyinhub.business.service.support.StudioMemoryService.Read;
import com.chengyinhub.business.service.support.StudioMemoryService.Save;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;

class StudioMemoryServiceTest {
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final StudioChannelService games = mock(StudioChannelService.class);
    private final StudioChannelService.View room = mock(StudioChannelService.View.class);
    private final StudioReleaseRunMapper runs = mock(StudioReleaseRunMapper.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    private final StudioMemoryService service = new StudioMemoryService(teams, games, runs, redis);
    private final UUID version = UUID.randomUUID(), source = UUID.randomUUID(), current = UUID.randomUUID();
    private final Read target = new Read(3L, UUID.randomUUID(), 10);
    private final String edition = UUID.randomUUID().toString(), submission = UUID.randomUUID().toString();
    private final Save save = new Save(3L, target.roomId(), 10, version, true);
    private final List<String> categories = List.of("COOP", "FORK", "ARCHIVE");

    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    private void connect(UUID work) {
        when(teams.selectPlayTeamByIdForUpdate(3L)).thenReturn(new PlayTeam());
        when(games.state(7L, 3L)).thenReturn(room);
        when(room.roomId()).thenReturn(target.roomId().toString());
        when(room.revision()).thenReturn(10);
        when(room.releaseId()).thenReturn(edition);
        when(room.publication()).thenReturn(new StudioChannelService.Reference(work.toString(), 9, 81, 91, null));
        when(room.stationPack()).thenReturn(new StudioStationCompiler.Pack(new byte[]{1}, new byte[]{2}));
        when(runs.publishedRelease(target.roomId().toString(), work.toString(), 9, edition)).thenReturn(submission);
    }

    // Only read projection here. StudioVaultRedisIT exercises the actual Lua, versions and TTL.
    @SuppressWarnings("unchecked")
    private void privateSummary(String json) {
        RedisScript<String> script = any(RedisScript.class);
        when(redis.execute(script, eq(List.of(StudioMemoryService.key(7))), eq(""), anyString())).thenReturn(json);
    }

    @Test void authenticationConsentAndCompleteCoordinatesAreRequiredBeforeLookingUpAnything() {
        denied(401, () -> service.read(null, target));
        denied(401, () -> service.clear(0L, new Clear(version)));
        denied(400, () -> service.read(7L, new Read(3L, null, 1)));
        denied(400, () -> service.remember(7L, new Save(3L, target.roomId(), 10, version, false)));
        denied(400, () -> service.remember(7L, new Save(3L, target.roomId(), 10, version, null)));
        denied(400, () -> service.remember(7L, new Save(3L, target.roomId(), 10, null, true)));
        denied(400, () -> service.clear(7L, new Clear(null)));
        verifyNoInteractions(teams, games, runs, redis);
    }

    @Test void inaccessiblePrivateUnsignedStaleOrUnboundRoomsCannotReadOrChangeMemory() {
        denied(404, () -> service.read(7L, target));
        connect(current);
        when(games.state(8L, 3L)).thenThrow(new ServiceException("不可用", 404));
        denied(404, () -> service.remember(8L, save));
        denied(409, () -> service.read(7L, new Read(3L, target.roomId(), 9)));
        denied(409, () -> service.read(7L, new Read(3L, UUID.randomUUID(), 10)));
        when(room.releaseId()).thenReturn(UUID.randomUUID().toString());
        denied(409, () -> service.read(7L, target));
        when(room.releaseId()).thenReturn(edition);
        when(room.stationPack()).thenReturn(null);
        denied(409, () -> service.remember(7L, save));
        when(room.publication()).thenReturn(null);
        denied(409, () -> service.read(7L, target));
        verifyNoInteractions(redis);
    }

    @Test void onlyParticipatingPlayersCanSavePassedStagesOfACompletedRun() {
        connect(current);
        denied(409, () -> service.remember(7L, save));
        when(room.finished()).thenReturn(true);
        denied(409, () -> service.remember(7L, save));
        when(room.lastAnswerRequestId()).thenReturn("");
        denied(409, () -> service.remember(7L, save));
        verify(runs, never()).completedStages(anyString(), anyString());
        when(room.lastAnswerRequestId()).thenReturn(UUID.randomUUID().toString());
        denied(409, () -> service.remember(7L, save));
        verifyNoInteractions(redis);
        when(runs.completedStages(submission, target.roomId().toString())).thenReturn(List.of(
                new MemoryStage("field", "site"), new MemoryStage("fork", ""), new MemoryStage("field", "walk"),
                new MemoryStage("partners", ""), new MemoryStage("partners", "")));
        privateSummary("{\"version\":\"" + version + "\"}");
        var state = service.read(7L, target);
        assertEquals(categories, state.available());
        assertTrue(state.effects().isEmpty() && state.facts().isEmpty());
        assertNull(state.expiresAt());
    }

    @Test void onlyMatchingCurrentSceneOfAnotherWorkGetsOneEffect() {
        connect(source);
        privateSummary("""
                {"version":"%s","origin":"%s","expiresAt":%d,"facts":["COOP","FORK","ARCHIVE"]}
                """.formatted(version, CanonicalDigest.sha256Hex("7:" + source), System.currentTimeMillis() + 60000));
        when(room.game()).thenReturn("partners");
        assertTrue(service.read(7L, target).effects().isEmpty()); // same work, another edition
        connect(current);
        assertEquals(List.of("COOP"), service.read(7L, target).effects());
        when(room.game()).thenReturn("fork");
        assertEquals(List.of("FORK"), service.read(7L, target).effects());
        when(room.game()).thenReturn("field");
        when(room.field()).thenReturn("walk");
        assertTrue(service.read(7L, target).effects().isEmpty());
        when(room.field()).thenReturn("site");
        assertEquals(List.of("ARCHIVE"), service.read(7L, target).effects());
        when(room.finished()).thenReturn(true);
        var finished = service.read(7L, target);
        assertTrue(finished.effects().isEmpty() && finished.available().isEmpty());
        assertEquals(categories, finished.facts());
    }

    @Test void unexpectedStoredValuesNeverReachClient() {
        privateSummary("""
                {"version":"%s","origin":"%s","expiresAt":%d,"facts":["UNKNOWN"]}
                """.formatted(version, CanonicalDigest.sha256Hex("7:" + source), System.currentTimeMillis() + 60000));
        denied(503, () -> service.read(7L, new Read(null, null, null)));
        verifyNoInteractions(teams, games, runs);
    }
}
