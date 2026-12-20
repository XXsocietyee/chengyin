package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioChannelService.Answer;
import com.chengyinhub.business.service.support.StudioChannelService.View;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

class StudioChannelServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long TEAM = 700, OTHER = 800, CAPTAIN = 300, B = 200, C = 400, LATE = 500;
    private static final UUID START = UUID.randomUUID();
    private final PlayTeamMapper teams = mock(PlayTeamMapper.class);
    private final IImService channels = mock(IImService.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final StudioChannelService service = new StudioChannelService(new StudioPreviewService(), teams, channels, redis);
    private final Map<String, String> rooms = new ConcurrentHashMap<>();
    private final Set<Long> active = ConcurrentHashMap.newKeySet();
    private volatile CyclicBarrier simultaneousSaves;

    @BeforeEach void setup() {
        active.addAll(List.of(CAPTAIN, B, C));
        for (long id : List.of(TEAM, OTHER)) {
            PlayTeam team = new PlayTeam();
            team.setId(id);
            team.setLeaderMemberId(CAPTAIN);
            team.setStatus(PlayTeam.STATUS_STARTED);
            when(teams.selectPlayTeamById(id)).thenReturn(team);
            when(teams.selectPlayTeamByIdForUpdate(id)).thenReturn(team);
            when(teams.selectActiveMembers(id)).thenAnswer(call -> active.stream().map(player -> {
                PlayTeamMember member = new PlayTeamMember();
                member.setTeamId(id);
                member.setMemberId(player);
                member.setStatus(PlayTeamMember.STATUS_JOINED);
                return member;
            }).toList());
            when(channels.readTeamChannel(anyLong(), eq(id))).thenAnswer(call ->
                    Map.of("exists", active.contains(call.getArgument(0, Long.class))));
        }
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> rooms.get(call.getArgument(0, String.class)));
        when(values.setIfAbsent(anyString(), anyString(), eq(Duration.ofHours(2)))).thenAnswer(call ->
                rooms.putIfAbsent(call.getArgument(0, String.class), call.getArgument(1, String.class)) == null);
        // Model the atomic old-value comparison. Both racing writers must reach this point
        // with their own actual serialized room; the fixture never supplies game outcomes.
        when(redis.execute(anyScript(), anyList(), anyString(), anyString())).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            assertEquals(1, keys.size());
            CyclicBarrier barrier = simultaneousSaves;
            if (barrier != null) barrier.await(10, TimeUnit.SECONDS);
            return rooms.replace(keys.getFirst(), call.getArgument(2, String.class),
                    call.getArgument(3, String.class)) ? 1L : 0L;
        });
    }

    @SuppressWarnings("unchecked")
    private static RedisScript<Long> anyScript() { return any(RedisScript.class); }

    private static ObjectNode scene(String game, String items) {
        return JSON.createObjectNode().put("id", UUID.randomUUID().toString()).put("game", game)
                .put("prompt", "检查接线盘").put("items", items).put("route", "both")
                .put("payoff", "灯亮了").put("hint", "").put("clueA", "").put("clueB", "");
    }

    private static byte[] story(ObjectNode... nodes) {
        ObjectNode root = JSON.createObjectNode().put("format", "chein.studio/1");
        var scenes = root.putObject("story").put("title", "试局").put("style", "paper").putArray("scenes");
        for (var node : nodes) scenes.add(node);
        return root.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static byte[] paired() {
        return story(scene("partners", "蓝三\n红三\n蓝一").put("clueA", "甲独有：红线断了").put("clueB", "乙独有：一号停用"));
    }

    private static Answer answer(View view, String text) {
        return new Answer(TEAM, UUID.fromString(view.roomId()), view.revision(), UUID.randomUUID(), text);
    }

    private static void denied(int code, Executable action) {
        assertEquals(code, assertThrows(ServiceException.class, action).getCode());
    }

    @Test void creationRequiresValidatedStoryActiveLeaderAndEnoughPartners() {
        byte[] document = paired();
        denied(400, () -> service.start(CAPTAIN, TEAM, START, story(scene("field", "unreviewed"))));
        denied(401, () -> service.start(null, TEAM, START, document));
        denied(404, () -> service.start(B, TEAM, START, document));
        denied(404, () -> service.start(CAPTAIN, 999L, START, document));
        active.clear();
        denied(404, () -> service.start(CAPTAIN, TEAM, START, document));
        active.add(CAPTAIN);
        denied(409, () -> service.start(CAPTAIN, TEAM, START, document));
        assertTrue(rooms.isEmpty());
    }

    @Test void cluesArePrivateAndTwoNonLeadersCannotFinishTheSameRole() {
        View leader = service.start(CAPTAIN, TEAM, START, paired());
        View other = service.state(B, TEAM);
        assertEquals("甲独有：红线断了", leader.clue());
        assertEquals("乙独有：一号停用", other.clue());
        assertFalse(leader.toString().contains("乙独有"));
        assertFalse(other.toString().contains("甲独有"));
        assertEquals(Set.of("蓝三", "红三", "蓝一"), Set.copyOf(other.options()));
        assertEquals("", leader.feedback());
        denied(422, () -> service.answer(B, answer(other, "红三")));
        Answer contribution = answer(other, "蓝三");
        View pending = service.answer(B, contribution);
        assertEquals(1, pending.revision());
        assertEquals(1, pending.scene());
        assertTrue(pending.waiting());
        assertTrue(service.state(C, TEAM).waiting());
        assertFalse(service.state(CAPTAIN, TEAM).waiting());
        assertEquals("", pending.feedback());
        assertEquals(1, service.answer(B, contribution).revision());
        denied(409, () -> service.answer(B, answer(pending, "蓝三")));
        denied(409, () -> service.answer(C, answer(pending, "蓝三")));
        denied(422, () -> service.answer(CAPTAIN, answer(pending, "蓝一")));
        // Identical client UUIDs from two accounts must not share a receipt.
        View result = service.answer(CAPTAIN, new Answer(TEAM, contribution.roomId(), 1,
                contribution.requestId(), "蓝三"));
        assertTrue(result.finished());
        assertEquals(2, result.revision());
        assertEquals("灯亮了", result.feedback());
        assertEquals("", result.clue());
        assertTrue(result.options().isEmpty());
        assertEquals(result, service.answer(B, contribution));
    }

    @Test void revokedPlayersCannotReadReplayOrCompleteAndLateJoinersCannotAcquireClues() {
        View initial = service.start(CAPTAIN, TEAM, START, paired());
        denied(404, () -> service.state(LATE, TEAM));
        active.add(LATE);
        denied(404, () -> service.state(LATE, TEAM));
        denied(404, () -> service.answer(LATE, answer(initial, "蓝三")));
        Answer first = answer(initial, "蓝三");
        View pending = service.answer(B, first);
        active.remove(B);
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.answer(B, first));
        View replacement = service.answer(CAPTAIN, answer(pending, "蓝三"));
        assertFalse(replacement.finished());
        assertTrue(replacement.waiting());
        assertEquals(2, replacement.revision());
        assertEquals(1, replacement.scene());
        assertFalse(service.state(C, TEAM).waiting());
        active.add(B);
        assertEquals(initial.roomId(), service.state(B, TEAM).roomId());
        View replay = service.answer(B, first);
        assertEquals(2, replay.revision());
        assertFalse(replay.finished());
        assertFalse(replay.waiting());
        assertTrue(service.answer(C, answer(replay, "蓝三")).finished());
        active.remove(CAPTAIN);
        denied(404, () -> service.state(CAPTAIN, TEAM));
    }

    @Test void retryIsBoundToRequestActorRevisionAndExactAnswer() {
        byte[] doc = story(scene("quiz", "开\n关"), scene("order", "甲\n乙"));
        View initial = service.start(CAPTAIN, TEAM, START, doc);
        assertEquals(initial.roomId(), service.start(CAPTAIN, TEAM, START, doc).roomId());
        denied(409, () -> service.start(CAPTAIN, TEAM, START, story(scene("shake", ""))));
        denied(409, () -> service.start(CAPTAIN, TEAM, UUID.randomUUID(), doc));
        denied(400, () -> service.answer(B, answer(initial, "x".repeat(8193))));
        denied(422, () -> service.answer(B, answer(initial, "关")));
        assertEquals(0, service.state(B, TEAM).revision());
        Answer correct = answer(initial, "开");
        View second = service.answer(B, correct);
        assertEquals(2, second.scene());
        assertEquals(1, service.answer(B, correct).revision());
        assertEquals(2, service.start(CAPTAIN, TEAM, START, doc).scene());
        denied(409, () -> service.answer(B, new Answer(TEAM, correct.roomId(), 0, correct.requestId(), "关")));
        denied(409, () -> service.answer(B, new Answer(TEAM, correct.roomId(), 1, correct.requestId(), "开")));
        denied(409, () -> service.answer(C, correct));
        denied(409, () -> service.answer(B, answer(initial, "甲\n乙")));
        denied(422, () -> service.answer(B, answer(second, "乙\n甲")));
        View end = service.answer(C, answer(second, "甲\n乙"));
        assertTrue(end.finished());
        assertEquals(2, end.revision());
        assertEquals(end, service.answer(B, correct));
        denied(409, () -> service.answer(B, answer(end, "continue")));
    }

    @Test void parallelTeamsBranchIndependentlyAndRejoinWithoutCrossRoomWrites() {
        byte[] doc = story(scene("fork", "甲路\n乙路"),
                scene("quiz", "左\n右").put("route", "first"),
                scene("quiz", "后\n前").put("route", "second"), scene("shake", ""));
        View one = service.start(CAPTAIN, TEAM, START, doc);
        View two = service.start(CAPTAIN, OTHER, START, doc);
        assertNotEquals(one.roomId(), two.roomId());
        assertEquals(List.of("甲路", "乙路"), one.options());
        denied(409, () -> service.answer(B, answer(two, "甲路")));
        Answer first = answer(one, "甲路");
        View left = service.answer(B, first);
        assertEquals(2, left.scene());
        assertEquals(0, service.state(B, OTHER).revision());
        UUID room = UUID.fromString(two.roomId());
        View right = service.answer(B, new Answer(OTHER, room, 0, first.requestId(), "乙路"));
        assertEquals(3, right.scene());
        assertEquals(4, service.answer(C, answer(left, "左")).scene());
        assertEquals(4, service.answer(C, new Answer(OTHER, room, 1, UUID.randomUUID(), "后")).scene());
        assertEquals(2, rooms.size());
    }

    @Test void staleReceiptsCannotReopenEitherFinishedRoomOrOverwriteNewGame() {
        byte[] doc = story(scene("shake", ""));
        View first = service.start(CAPTAIN, TEAM, START, doc);
        Answer old = answer(first, "continue");
        View end = service.answer(CAPTAIN, old);
        assertTrue(end.finished());
        assertEquals(end, service.start(CAPTAIN, TEAM, START, doc));
        UUID next = UUID.randomUUID();
        View second = service.start(CAPTAIN, TEAM, next, doc);
        assertNotEquals(first.roomId(), second.roomId());
        assertEquals(0, second.revision());
        denied(409, () -> service.answer(CAPTAIN, old));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, doc));
        View secondEnd = service.answer(CAPTAIN, answer(second, "continue"));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, doc));
        denied(409, () -> service.answer(CAPTAIN, old));
        assertEquals(secondEnd, service.state(B, TEAM));
        assertEquals(secondEnd, service.start(CAPTAIN, TEAM, next, doc));
    }

    @Test void leaderChangeInvalidatesTheRoomInsteadOfExposingSwappedPrivateRoles() {
        View initial = service.start(CAPTAIN, TEAM, START, paired());
        teams.selectPlayTeamById(TEAM).setLeaderMemberId(B);
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.state(CAPTAIN, TEAM));
        denied(404, () -> service.answer(B, answer(initial, "蓝三")));
        denied(404, () -> service.start(B, TEAM, UUID.randomUUID(), paired()));
    }

    @Test void expiredRoomCannotBeResurrectedByReadingOrReplayingAnAnswer() {
        View initial = service.start(CAPTAIN, TEAM, START, story(scene("shake", "")));
        Answer receipt = answer(initial, "continue");
        assertTrue(service.answer(B, receipt).finished());
        rooms.clear();
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.answer(B, receipt));
        assertTrue(rooms.isEmpty());
    }

    @Test void previewAndGameplayAgreeOnUnicodeLineBreaksAndEquivalentSpellings() {
        View initial = service.start(CAPTAIN, TEAM, START, story(scene("quiz", "é\u2028甲")));
        assertEquals(Set.of("é", "甲"), Set.copyOf(initial.options()));
        assertTrue(service.answer(B, answer(initial, "e\u0301")).finished());
    }

    @Test void onlyOneConcurrentAnswerCanCommitAtTheSameRevision() throws Exception {
        View initial = service.start(CAPTAIN, TEAM, START, story(scene("shake", ""), scene("shake", "")));
        Answer one = answer(initial, "continue"), two = answer(initial, "continue");
        simultaneousSaves = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var a = executor.submit(() -> attempt(B, one));
            var b = executor.submit(() -> attempt(C, two));
            int left = a.get(15, TimeUnit.SECONDS), right = b.get(15, TimeUnit.SECONDS);
            assertEquals(Set.of(200, 409), Set.copyOf(List.of(left, right)));
            simultaneousSaves = null;
            assertEquals(1, service.answer(left == 200 ? B : C, left == 200 ? one : two).revision());
            denied(409, () -> service.answer(left == 409 ? B : C, left == 409 ? one : two));
        }
        View latest = service.state(CAPTAIN, TEAM);
        assertEquals(1, latest.revision());
        assertEquals(2, latest.scene());
        assertFalse(latest.finished());
        verify(redis, times(2)).execute(anyScript(), anyList(), anyString(), anyString());
    }

    private int attempt(long actor, Answer answer) {
        try {
            service.answer(actor, answer);
            return 200;
        } catch (ServiceException e) {
            return e.getCode();
        }
    }
    @Test void siteUsesEvidenceButNeverShowsAnswerOrTakesAContinueAsProof() {
        var place = scene("field", "site").put("clueA", "上海 公共休息点")
                .put("clueB", "虚构档案\n左边一根柱，右边两根柱。\n答案：3|三");
        View start = service.start(CAPTAIN, TEAM, START, story(place));
        assertEquals("site", start.field());
        assertTrue(start.clue().contains("虚构档案"));
        assertFalse(start.clue().contains("答案"));
        assertFalse(start.clue().contains("3"));
        denied(422, () -> service.answer(B, answer(start, "continue")));
        assertTrue(service.answer(B, answer(start, "３")).finished());
    }

    @Test void disbandedTeamLosesAccessEvenWhenCachedChannelSaysYes() {
        View start = service.start(CAPTAIN, TEAM, START, paired());
        teams.selectPlayTeamById(TEAM).setStatus(PlayTeam.STATUS_DISBANDED);
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.answer(CAPTAIN, answer(start, "蓝三")));
    }
}
