package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

class StudioGraphChannelTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static ObjectNode stage(String game, String route) {
        return JSON.createObjectNode().put("id", UUID.randomUUID().toString()).put("game", game)
                .put("prompt", "沿哪条航道出海？").put("items", "fork".equals(game) ? "南岸\n北岸" : "")
                .put("payoff", "船灯亮起。").put("hint", "").put("clueA", "").put("clueB", "").put("route", route);
    }

    private static ObjectNode document(int forks) {
        var root = JSON.createObjectNode().put("format", "chein.studio/1");
        var scenes = root.putObject("story").put("title", "群岛").put("style", "paper").putArray("scenes");
        for (int i = 0; i < forks; i++) {
            scenes.add(stage("fork", "both"));
            scenes.add(stage("shake", "second"));
            scenes.add(stage("shake", "both"));
            scenes.add(stage("shake", "first"));
        }
        return root;
    }

    @Test @SuppressWarnings("unchecked")
    void allSixteenPreviewsMatchLiveReconnectionAndRecoveryAfterEveryChoice() throws Exception {
        var redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> values = mock(ValueOperations.class);
        Map<String, String> boards = new HashMap<>();
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> boards.get(call.getArgument(0, String.class)));
        var launches = new java.util.HashSet<String>();
        when(redis.execute(org.mockito.ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString(), anyString(),
                eq("7200000"))).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            if (!boards.getOrDefault(keys.getFirst(), "").equals(call.getArgument(2, String.class))
                    || !launches.add(keys.getLast())) return 0L;
            boards.put(keys.getFirst(), call.getArgument(3, String.class));
            return 1L;
        });
        when(redis.execute(org.mockito.ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString(), anyString()))
                .thenAnswer(call -> {
                    List<String> keys = call.getArgument(1);
                    return boards.replace(keys.getFirst(), call.getArgument(2, String.class),
                            call.getArgument(3, String.class)) ? 1L : 0L;
                });
        var team = new PlayTeam();
        team.setId(5L);
        team.setLeaderMemberId(7L);
        team.setStatus(PlayTeam.STATUS_STARTED);
        var teams = mock(PlayTeamMapper.class);
        when(teams.selectPlayTeamByIdForUpdate(5L)).thenReturn(team);
        when(teams.selectPlayTeamById(5L)).thenReturn(team);
        when(teams.selectActiveMembers(5L)).thenReturn(List.of(7L, 8L).stream().map(id -> {
            var player = new PlayTeamMember();
            player.setMemberId(id);
            player.setTeamId(5L);
            player.setStatus(PlayTeamMember.STATUS_JOINED);
            return player;
        }).toList());
        var im = mock(IImService.class);
        when(im.readTeamChannel(anyLong(), eq(5L))).thenReturn(Map.of("exists", true));
        var preview = new StudioPreviewService();
        var service = new StudioChannelService(preview, teams, im, redis,
                mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
        byte[] bytes = JSON.writeValueAsBytes(document(4));
        var paths = preview.inspect(bytes).paths();
        assertEquals(16, paths.size());
        for (int mask = 0; mask < 16; mask++) {
            var path = paths.get(mask);
            var live = service.start(7L, 5L, UUID.randomUUID(), bytes);
            List<Integer> actual = new ArrayList<>();
            List<String> choices = new ArrayList<>();
            while (!live.finished()) {
                actual.add(live.scene());
                String answer = "continue";
                if ("fork".equals(live.game())) {
                    boolean first = (mask & (8 >> choices.size())) == 0;
                    choices.add(first ? "first" : "second");
                    answer = first ? "南岸" : "北岸";
                }
                var input = new StudioChannelService.Answer(5L, UUID.fromString(live.roomId()),
                        live.revision(), UUID.randomUUID(), answer);
                var accepted = service.answer(7L, input);
                assertEquals(accepted, service.answer(7L, input));
                live = service.state(8L, 5L);
                assertEquals(accepted.scene(), live.scene());
                var room = (ObjectNode)JSON.readTree(boards.values().iterator().next());
                var evidence = StudioReleaseJournal.proof(room);
                assertEquals(actual, evidence.passed());
                assertEquals(live.scene(), evidence.current());
                assertEquals(choices.size(), room.path("forkChoices").size());
            }
            assertEquals(String.join("/", choices), path.route());
            assertEquals(path.scenes(), actual);
        }
    }

    @Test void oldSingleChoiceRoomsStillRecoverButIncompleteMultiForkEvidenceIsRejected() {
        ObjectNode legacy = document(1).put("index", 4).put("route", "second");
        assertEquals(List.of(1,2,3), StudioReleaseJournal.proof(legacy).passed());
        ObjectNode broken = document(2).put("index", 8).put("route", "first");
        assertThrows(ServiceException.class, () -> StudioReleaseJournal.proof(broken));
        broken.putArray("forkChoices").add("first");
        assertThrows(ServiceException.class, () -> StudioReleaseJournal.proof(broken));
        broken.withArray("forkChoices").add("second");
        assertThrows(ServiceException.class, () -> StudioReleaseJournal.proof(broken));
        broken.put("route", "second");
        assertEquals(List.of(1,3,4,5,6,7), StudioReleaseJournal.proof(broken).passed());
    }
}
