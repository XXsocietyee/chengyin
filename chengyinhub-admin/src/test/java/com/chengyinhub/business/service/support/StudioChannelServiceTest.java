package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.support.StudioChannelService.Answer;
import com.chengyinhub.business.service.support.StudioChannelService.Mute;
import com.chengyinhub.business.service.support.StudioChannelService.View;
import com.chengyinhub.business.service.support.StudioChannelService.Signal;
import com.chengyinhub.business.service.support.StudioChannelService.Peer;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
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
    private final StudioChannelService service = new StudioChannelService(new StudioPreviewService(), teams, channels, redis, mock(StudioReleaseRunMapper.class), mock(StudioSiteBindingService.class));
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
        var launches = ConcurrentHashMap.<String>newKeySet();
        when(redis.execute(anyScript(), anyList(), anyString(), anyString(), eq("7200000"))).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            assertEquals(2, keys.size());
            CyclicBarrier barrier = simultaneousSaves;
            if (barrier != null) barrier.await(10, TimeUnit.SECONDS);
            synchronized (rooms) {
                if (!rooms.getOrDefault(keys.getFirst(), "").equals(call.getArgument(2, String.class))
                        || !launches.add(keys.getLast())) return 0L;
                rooms.put(keys.getFirst(), call.getArgument(3, String.class));
                return 1L;
            }
        });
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

    @Test void privateClipReferenceIsNeverAPlayerClueAndNoVideoProofIsRequired() {
        String receipt = "bc".repeat(32);
        var field = scene("field", "clip").put("clueA", "audio:11:0:" + receipt).put("clueB", "信号短暂停顿");
        var view = service.start(CAPTAIN, TEAM, START, story(field));
        assertEquals("检查接线盘\n信号短暂停顿", view.prompt());
        assertTrue(view.clue().isEmpty() && view.directorA().isEmpty() && view.directorB().isEmpty());
        assertFalse(JSON.valueToTree(view).toString().contains(receipt));
        denied(404, () -> service.clipStage(CAPTAIN, TEAM, UUID.fromString(view.roomId()), view.revision(), 1));
        assertTrue(service.answer(CAPTAIN, answer(view, "field:clip")).finished());
    }

    @Test void clipValidationRejectsAliasesMissingAlternativesLeaksAndForeignAssets() {
        var inspector = new StudioPreviewService();
        String receipt = "0123456789abcdef".repeat(4);
        String token = "audio:11:0:" + receipt;
        var field = scene("field", "clip").put("clueA", token).put("clueB", "钟响了两次");
        var checked = inspector.inspect(story(field));
        assertTrue(checked.playable());
        assertEquals("field.clip", checked.requiredGames().getFirst().key());
        for (String invalid : List.of("audio:0:0:", "audio:01:2:", "image:1:0:", "video:1:-1:",
                "video:9223372036854775808:0:", "audio:2:03:", "ftp://")) {
            assertFalse(inspector.inspect(story(field.deepCopy().put("clueA", invalid + receipt))).playable());
        }
        for (String key : List.of("payoff", "prompt", "hint", "clueB")) {
            assertFalse(inspector.inspect(story(field.deepCopy().put(key, "提示 " + token))).playable());
        }
        assertFalse(inspector.inspect(story(field.deepCopy().put("clueB", " "))).playable());
        assertFalse(inspector.inspect(story(field.deepCopy().put("clueB", "a".repeat(4096)))).playable());
        var source = mock(StudioClipSource.class);
        var binding = new StudioClipBinding(source, mock(com.chengyinhub.business.mapper.StudioSubmissionMapper.class));
        doThrow(new ServiceException("不可见", 404)).when(source).require(eq(CAPTAIN), any());
        var document = new String(story(scene("shake", ""), field), StandardCharsets.UTF_8);
        var refusal = assertThrows(ServiceException.class, () -> binding.require(CAPTAIN, document));
        assertEquals(422, refusal.getCode());
        assertTrue(refusal.getMessage().contains("第 2 场"));
        assertFalse(refusal.getMessage().contains(receipt));
        verify(source, never()).read(anyLong(), any(), anyLong());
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

    private static void sameBoard(View expected, View actual, Answer expectedLast, Answer actualLast) {
        // Board data is shared. Acknowledgements belong to the requesting member alone.
        assertEquals(expectedLast == null ? null : expectedLast.requestId().toString(), expected.lastAnswerRequestId());
        assertEquals(actualLast == null ? null : actualLast.requestId().toString(), actual.lastAnswerRequestId());
        ObjectNode left = JSON.valueToTree(expected);
        ObjectNode right = JSON.valueToTree(actual);
        var personal = List.of("mySlot", "peers", "lastAnswerRequestId");
        left.remove(personal);
        right.remove(personal);
        assertEquals(left, right);
    }

    private static Signal signal(View room, int target, String kind) {
        return new Signal(TEAM, UUID.fromString(room.roomId()), room.revision(), UUID.randomUUID(), target, kind);
    }

    private static Signal point(View room, int target, String kind, int option) {
        return new Signal(TEAM, UUID.fromString(room.roomId()), room.revision(), UUID.randomUUID(), target, kind, option);
    }

    @Test void oldSignalWireStaysCompatibleAndOptionMustBeAnInteger() throws Exception {
        View a = service.start(CAPTAIN, TEAM, START, paired());
        Signal legacy = signal(a, service.state(B, TEAM).mySlot(), "help");
        ObjectNode payload = JSON.valueToTree(legacy);
        assertFalse(payload.has("option"));
        assertEquals(legacy, JSON.treeToValue(payload, Signal.class));
        assertEquals(legacy, JSON.treeToValue(payload.putNull("option"), Signal.class));
        var old = service.signal(CAPTAIN, legacy).signals().getFirst();
        assertFalse(JSON.valueToTree(old).has("option"));
        assertEquals(old, JSON.treeToValue(JSON.valueToTree(old), StudioChannelService.Interaction.class));
        Signal numbered = JSON.treeToValue(payload.put("option", 1), Signal.class);
        assertEquals(1, numbered.option());
        denied(409, () -> service.signal(CAPTAIN, numbered));
        for (String raw : List.of("\"1\"", "\"\"", "1.5", "true", "[]", "{}", "2147483648")) {
            payload.set("option", JSON.readTree(raw));
            assertThrows(java.io.IOException.class, () -> JSON.readValue(payload.toString(), Signal.class));
        }
    }

    @Test void optionIsPrivateToOppositeSeatsAndNeverJudgesOrAnswersThePuzzle() {
        var pair = scene("partners", "蓝三\n红三\n蓝一").put("clueA", "甲的私页").put("clueB", "乙的私页");
        var next = scene("partners", "东\n西").put("clueA", "甲的下一页").put("clueB", "乙的下一页");
        View a = service.start(CAPTAIN, TEAM, START, story(pair, next));
        View b = service.state(B, TEAM), third = service.state(C, TEAM);
        assertEquals(a.options(), b.options());
        int position = a.options().indexOf("红三") + 1;
        Signal proposal = point(a, b.mySlot(), "ready", position);
        View sent = service.signal(CAPTAIN, proposal);
        assertEquals(a.revision(), sent.revision());
        assertFalse(sent.waiting());
        assertNull(sent.lastAnswerRequestId());
        assertEquals(47, sent.remainingSignals());
        assertEquals(sent, service.signal(CAPTAIN, proposal));
        var event = sent.signals().getFirst();
        assertEquals(position, event.option());
        assertEquals(position, JSON.valueToTree(event).path("option").intValue());
        View received = service.state(B, TEAM);
        assertEquals(sent.signals(), received.signals());
        assertEquals("红三", received.options().get(event.option() - 1));
        assertFalse(received.toString().contains("甲的私页"));
        assertFalse(sent.toString().contains("乙的私页"));
        assertEquals(third, service.state(C, TEAM));
        int other = position == 1 ? 2 : 1;
        denied(409, () -> service.signal(CAPTAIN, new Signal(TEAM, proposal.roomId(), a.revision(),
                proposal.requestId(), b.mySlot(), "ready", other)));
        denied(409, () -> service.signal(CAPTAIN, new Signal(TEAM, proposal.roomId(), a.revision(),
                proposal.requestId(), b.mySlot(), "ready")));
        denied(429, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "ready", other)));
        denied(422, () -> service.answer(B, answer(b, "红三")));
        View waiting = service.answer(CAPTAIN, answer(a, "蓝三"));
        assertTrue(waiting.waiting());
        assertTrue(waiting.discussionEnabled());
        assertEquals(sent.signals(), waiting.signals());
        denied(409, () -> service.answer(CAPTAIN, answer(waiting, "蓝三")));
        denied(409, () -> service.signal(B, point(b, a.mySlot(), "hint", position)));
        View reply = service.signal(B, point(waiting, a.mySlot(), "help", position));
        assertEquals(waiting.revision(), reply.revision());
        assertEquals(2, reply.signals().size());
        View advanced = service.answer(B, answer(reply, "蓝三"));
        assertEquals(2, advanced.scene());
        assertTrue(advanced.signals().isEmpty());
        assertTrue(service.signal(CAPTAIN, proposal).signals().isEmpty());
        assertEquals(47, service.state(CAPTAIN, TEAM).remainingSignals());
        var proof = service.receivedSignal(B, TEAM, proposal.roomId(), UUID.fromString(event.id()), true);
        assertEquals(1, proof.scene());
        assertEquals(CAPTAIN, proof.sender());
        denied(404, () -> service.receivedSignal(C, TEAM, proposal.roomId(), UUID.fromString(event.id()), false));
    }

    @Test void optionNeedsActualPersistedPartnerBoardAndOppositeActiveRole() throws Exception {
        View a = service.start(CAPTAIN, TEAM, START, paired());
        View b = service.state(B, TEAM), third = service.state(C, TEAM);
        assertTrue(a.discussionEnabled());
        assertTrue(JSON.valueToTree(b).path("discussionEnabled").booleanValue());
        denied(400, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "ready", 0)));
        denied(400, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "hint", 9)));
        denied(400, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "thanks", 1)));
        denied(409, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "help", 4)));
        denied(404, () -> service.signal(B, point(b, third.mySlot(), "hint", 1)));
        when(channels.isBlockedBetween(B, CAPTAIN)).thenReturn(true);
        denied(404, () -> service.signal(B, point(b, a.mySlot(), "help", 1)));
        when(channels.isBlockedBetween(B, CAPTAIN)).thenReturn(false);
        active.remove(B);
        denied(404, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "ready", 1)));
        active.add(B);
        assertEquals(a, service.state(CAPTAIN, TEAM));

        // Legacy rooms had no persisted board. A temporary shuffle cannot define a shared index.
        String key = rooms.keySet().iterator().next();
        ObjectNode room = (ObjectNode) JSON.readTree(rooms.get(key));
        room.remove("board");
        rooms.put(key, room.toString());
        var legacy = service.state(B, TEAM);
        assertFalse(legacy.discussionEnabled());
        assertEquals(b.options().size(), legacy.options().size());
        denied(409, () -> service.signal(CAPTAIN, point(a, b.mySlot(), "ready", 1)));
        assertEquals(room, JSON.readTree(rooms.get(key)));
        assertNull(service.signal(B, signal(b, third.mySlot(), "help")).signals().getFirst().option());
        var waiting = service.answer(CAPTAIN, answer(a, "蓝三"));
        assertFalse(waiting.discussionEnabled());
        assertFalse(JSON.readTree(rooms.get(key)).has("board"));
        assertFalse(service.state(B, TEAM).discussionEnabled());

        rooms.clear();
        var quiz = service.start(CAPTAIN, TEAM, UUID.randomUUID(), story(scene("quiz", "甲\n乙")));
        assertFalse(JSON.valueToTree(quiz).has("discussionEnabled"));
        denied(409, () -> service.signal(CAPTAIN, point(quiz, b.mySlot(), "ready", 1)));
    }

    @Test void mutedOptionDoesNotBackfillAndAlreadyDeliveredOptionRemainsReportable() {
        var a = service.start(CAPTAIN, TEAM, START, paired());
        var b = service.state(B, TEAM);
        UUID room = UUID.fromString(a.roomId());
        var first = service.signal(CAPTAIN, point(a, b.mySlot(), "hint", 1)).signals().getFirst();
        assertTrue(service.mute(B, new Mute(TEAM, room, a.mySlot(), true, 0, UUID.randomUUID())).signals().isEmpty());
        var hidden = service.signal(CAPTAIN, point(a, b.mySlot(), "ready", 2)).signals().getLast();
        assertEquals("hint", service.receivedSignal(B, TEAM, room, UUID.fromString(first.id()), true).kind());
        denied(404, () -> service.receivedSignal(B, TEAM, room, UUID.fromString(hidden.id()), true));
        var resumed = service.mute(B, new Mute(TEAM, room, a.mySlot(), false, 1, UUID.randomUUID()));
        assertEquals(List.of(first), resumed.signals());
        assertTrue(service.state(C, TEAM).signals().isEmpty());
    }

    @Test void numberedSignalsShareTheSameQuotaAndCannotReuseScrolledOutReceipts() {
        for (long member = 501; member <= 511; member++) active.add(member);
        var pair = scene("partners", "甲\n乙\n丙\n丁\n戊\n己\n庚\n辛").put("clueA", "甲私页").put("clueB", "乙私页");
        View a = service.start(CAPTAIN, TEAM, START, story(pair));
        assertEquals(13, a.peers().size());
        Signal first = point(a, a.peers().getFirst().slot(), "ready", 8);
        for (int i = 0; i < 12; i++) {
            int target = a.peers().get(i).slot();
            service.signal(CAPTAIN, i == 0 ? first : point(a, target, "ready", 8));
            service.signal(CAPTAIN, point(a, target, "hint", 2));
            service.signal(CAPTAIN, point(a, target, "help", 3));
            service.signal(CAPTAIN, signal(a, target, "thanks"));
        }
        var full = service.state(CAPTAIN, TEAM);
        assertEquals(24, full.signals().size());
        assertEquals(0, full.remainingSignals());
        assertEquals(full, service.signal(CAPTAIN, first));
        denied(409, () -> service.signal(CAPTAIN, new Signal(TEAM, first.roomId(), first.revision(),
                first.requestId(), first.toSlot(), first.kind(), 1)));
        denied(429, () -> service.signal(CAPTAIN, point(a, a.peers().getLast().slot(), "help", 1)));
    }

    @Test void currentAuthorHintIsSharedButPrivateRolesAndAnswerKeysAreNeverFallbacks() {
        var shared = scene("partners", "蓝三\n红三").put("clueA", "甲的私页").put("clueB", "乙的私页")
                .put("hint", "各自排除一种颜色");
        var next = scene("shake", "").put("hint", "轻点三次");
        View leader = service.start(CAPTAIN, TEAM, START, story(shared, next));
        assertEquals("各自排除一种颜色", leader.hint());
        assertEquals(leader.hint(), service.state(B, TEAM).hint());
        assertFalse(leader.toString().contains("轻点三次"));
        var waiting = service.answer(CAPTAIN, answer(leader, "蓝三"));
        assertEquals(leader.hint(), waiting.hint());
        View advanced = service.answer(B, answer(waiting, "蓝三"));
        assertEquals("轻点三次", advanced.hint());
        assertEquals("", service.answer(B, answer(advanced, "continue")).hint());
        for (String leak : List.of("甲的私页", "先读乙的私页", "选择蓝三", "答案是某物", "x".repeat(4097)))
            assertEquals("", StudioChannelService.publicHint(shared.put("hint", leak)));
        var site = scene("field", "site").put("clueB", "档案证据\n答案：保密词|别名");
        assertEquals("", StudioChannelService.publicHint(site.put("hint", "输入别 名")));
        var kit = scene("kit", "typeIn").put("clueB", "1234");
        assertEquals("", StudioChannelService.publicHint(kit.put("hint", "填１２３４")));
        String maximum = "🌙".repeat(4096);
        assertEquals(maximum, StudioChannelService.publicHint(kit.put("hint", maximum)));
    }

    @Test void onlyBothPartiesSeeFixedMessagesAndThePuzzleStillNeedsBothPrivateRoles() {
        View leader = service.start(CAPTAIN, TEAM, START, paired());
        View partner = service.state(B, TEAM);
        View third = service.state(C, TEAM);
        assertEquals(List.of(new Peer(partner.mySlot(), "B"), new Peer(third.mySlot(), "B")), leader.peers());
        assertTrue(partner.peers().contains(new Peer(leader.mySlot(), "A")));
        Signal call = signal(leader, partner.mySlot(), "help");
        View sent = service.signal(CAPTAIN, call);
        assertEquals(leader.revision(), sent.revision());
        assertEquals(48, leader.remainingSignals());
        assertEquals(47, sent.remainingSignals());
        assertEquals(48, service.state(B, TEAM).remainingSignals());
        assertFalse(sent.waiting());
        assertEquals(leader.clue(), sent.clue());
        assertEquals(1, sent.signals().size());
        var line = sent.signals().getFirst();
        assertEquals(leader.mySlot(), line.fromSlot());
        assertEquals(partner.mySlot(), line.toSlot());
        assertEquals("help", line.kind());
        assertEquals(1, line.scene());
        assertNotEquals(call.requestId().toString(), line.id());
        assertEquals(sent, service.signal(CAPTAIN, call));
        assertEquals(sent.signals(), service.state(B, TEAM).signals());
        assertEquals(third, service.state(C, TEAM));
        denied(409, () -> service.signal(CAPTAIN, new Signal(TEAM, call.roomId(), 0, call.requestId(), call.toSlot(), "hint")));
        denied(409, () -> service.signal(CAPTAIN, new Signal(TEAM, call.roomId(), 0, call.requestId(), third.mySlot(), "help")));
        View reply = service.signal(B, new Signal(TEAM, call.roomId(), 0, call.requestId(), leader.mySlot(), "ready"));
        assertEquals(2, reply.signals().size());
        assertEquals(reply.signals(), service.state(CAPTAIN, TEAM).signals());
        assertEquals(partner.clue(), reply.clue());
        assertFalse(reply.toString().contains("甲独有"));
        assertTrue(service.answer(B, answer(partner, "蓝三")).waiting());
        assertEquals(1, service.signal(CAPTAIN, call).revision());
        denied(409, () -> service.signal(CAPTAIN, signal(leader, partner.mySlot(), "hint")));
        View waiting = service.state(B, TEAM);
        View ask = service.signal(B, signal(waiting, leader.mySlot(), "hint"));
        assertTrue(ask.waiting());
        assertEquals(1, ask.revision());
        View done = service.answer(CAPTAIN, answer(ask, "蓝三"));
        denied(409, () -> service.signal(B, signal(done, leader.mySlot(), "ready")));
        View thanks = service.signal(B, signal(done, leader.mySlot(), "thanks"));
        assertTrue(thanks.finished());
        assertEquals(2, thanks.revision());
        assertEquals("灯亮了", thanks.feedback());
        assertEquals(0, thanks.signals().getLast().scene());
        assertEquals(thanks.signals(), service.state(CAPTAIN, TEAM).signals());
        assertTrue(service.state(C, TEAM).signals().isEmpty());
    }

    @Test void muteIsPrivateDoesNotAdvanceGameAndNeverBackfillsSuppressedEvents() {
        View a = service.start(CAPTAIN, TEAM, START, paired());
        View b = service.state(B, TEAM);
        var room = UUID.fromString(a.roomId());
        var first = service.signal(CAPTAIN, signal(a, b.mySlot(), "help")).signals().getFirst();
        var mute = new Mute(TEAM, room, a.mySlot(), true, 0, UUID.randomUUID());
        View quiet = service.mute(B, mute);
        assertEquals(1, quiet.muteRevision());
        assertEquals(b.revision(), quiet.revision());
        assertEquals(List.of(a.mySlot()), quiet.mutedSlots());
        assertTrue(quiet.signals().isEmpty());
        assertEquals(quiet, service.mute(B, mute));
        assertEquals(quiet, service.mute(B, new Mute(TEAM, room, a.mySlot(), true, 1, UUID.randomUUID())));
        assertEquals(0, service.state(CAPTAIN, TEAM).muteRevision());
        assertTrue(service.state(C, TEAM).mutedSlots().isEmpty());
        denied(409, () -> service.mute(B, new Mute(TEAM, room, a.mySlot(), false, 0, mute.requestId())));
        denied(404, () -> service.mute(B, new Mute(TEAM, room, b.mySlot(), true, 1, UUID.randomUUID())));
        denied(404, () -> service.mute(B, new Mute(TEAM, room, 999, true, 1, UUID.randomUUID())));
        denied(409, () -> service.mute(B, new Mute(TEAM, UUID.randomUUID(), a.mySlot(), true, 1, UUID.randomUUID())));
        var hidden = service.signal(CAPTAIN, signal(a, b.mySlot(), "ready")).signals().getLast();
        assertTrue(service.state(B, TEAM).signals().isEmpty());
        var reply = service.signal(C, signal(a, b.mySlot(), "hint")).signals().getFirst();
        assertEquals(List.of(reply), service.state(B, TEAM).signals());
        var resumed = service.mute(B, new Mute(TEAM, room, a.mySlot(), false, 1, UUID.randomUUID()));
        assertEquals(2, resumed.muteRevision());
        assertEquals(List.of(first, reply), resumed.signals());
        denied(409, () -> service.mute(B, mute));
        denied(404, () -> service.receivedSignal(B, TEAM, room, UUID.fromString(hidden.id()), true));
    }

    @Test void reportEvidenceRequiresActualRecipientLiveRosterAndExactRoom() {
        View a = service.start(CAPTAIN, TEAM, START, paired());
        View other = service.start(CAPTAIN, OTHER, START, paired());
        var input = signal(a, service.state(B, TEAM).mySlot(), "help");
        var line = service.signal(CAPTAIN, input).signals().getFirst();
        UUID id = UUID.fromString(line.id()), room = input.roomId();
        var proof = service.receivedSignal(B, TEAM, room, id, true);
        assertEquals(CAPTAIN, proof.sender());
        assertEquals("help", proof.kind());
        assertEquals(1, proof.scene());
        denied(404, () -> service.receivedSignal(CAPTAIN, TEAM, room, id, true));
        denied(404, () -> service.receivedSignal(C, TEAM, room, id, false));
        denied(404, () -> service.receivedSignal(B, TEAM, room, input.requestId(), true));
        denied(409, () -> service.receivedSignal(B, OTHER, room, id, true));
        denied(404, () -> service.receivedSignal(B, OTHER, UUID.fromString(other.roomId()), id, true));
        active.remove(B);
        denied(404, () -> service.receivedSignal(B, TEAM, room, id, false));
        active.add(B);
        var waiting = service.answer(CAPTAIN, answer(a, "蓝三"));
        assertTrue(service.answer(B, answer(waiting, "蓝三")).finished());
        service.start(CAPTAIN, TEAM, UUID.randomUUID(), paired());
        denied(409, () -> service.receivedSignal(B, TEAM, room, id, true));
    }

    @Test void signalsRespectMembershipBlocksRoomIsolationAndReplacement() {
        View a = service.start(CAPTAIN, TEAM, START, paired());
        View other = service.start(CAPTAIN, OTHER, START, paired());
        int target = service.state(B, TEAM).mySlot();
        Signal thank = signal(a, target, "thanks");
        denied(401, () -> service.signal(null, thank));
        denied(400, () -> service.signal(CAPTAIN, signal(a, target, "custom text")));
        denied(400, () -> service.signal(CAPTAIN, signal(a, 0, "help")));
        denied(404, () -> service.signal(CAPTAIN, signal(a, a.mySlot(), "help")));
        denied(404, () -> service.signal(CAPTAIN, signal(a, 999, "help")));
        denied(409, () -> service.signal(CAPTAIN, signal(other, target, "help")));
        View sent = service.signal(CAPTAIN, thank);
        assertTrue(service.state(B, OTHER).signals().isEmpty());
        when(channels.isBlockedBetween(CAPTAIN, B)).thenReturn(true);
        when(channels.isBlockedBetween(B, CAPTAIN)).thenReturn(true);
        denied(404, () -> service.signal(CAPTAIN, thank));
        denied(404, () -> service.signal(B, signal(a, a.mySlot(), "help")));
        assertTrue(service.state(B, TEAM).signals().isEmpty());
        assertTrue(service.state(CAPTAIN, TEAM).signals().isEmpty());
        when(channels.isBlockedBetween(CAPTAIN, B)).thenReturn(false);
        when(channels.isBlockedBetween(B, CAPTAIN)).thenReturn(false);
        active.remove(B);
        active.add(LATE);
        denied(404, () -> service.signal(CAPTAIN, thank));
        denied(404, () -> service.signal(B, signal(a, a.mySlot(), "ready")));
        denied(404, () -> service.signal(LATE, signal(a, a.mySlot(), "ready")));
        View changed = service.state(CAPTAIN, TEAM);
        assertTrue(changed.signals().isEmpty());
        assertEquals(47, changed.remainingSignals());
        assertEquals(List.of(new Peer(service.state(C, TEAM).mySlot(), "B")), changed.peers());
        active.add(B);
        assertEquals(sent, service.signal(CAPTAIN, thank));
        active.removeAll(List.of(B, C));
        View fresh = service.start(CAPTAIN, TEAM, UUID.randomUUID(), paired());
        assertTrue(fresh.signals().isEmpty());
        denied(409, () -> service.signal(CAPTAIN, thank));
        Signal latest = signal(fresh, service.state(LATE, TEAM).mySlot(), "ready");
        service.signal(CAPTAIN, latest);
        rooms.clear();
        denied(404, () -> service.signal(CAPTAIN, latest));
        assertTrue(rooms.isEmpty());
    }

    @Test void identicalSignalsAreIdempotentAndRepeatedActionsAreThrottled() {
        View initial = service.start(CAPTAIN, TEAM, START, paired());
        int target = service.state(B, TEAM).mySlot();
        Signal input = signal(initial, target, "thanks");
        View sent = service.signal(CAPTAIN, input);
        denied(429, () -> service.signal(CAPTAIN, signal(initial, target, "thanks")));
        assertEquals(sent, service.signal(CAPTAIN, input));
        when(channels.readTeamChannel(B, TEAM)).thenReturn(Map.of("exists", false));
        denied(404, () -> service.signal(CAPTAIN, input));
        assertTrue(service.state(CAPTAIN, TEAM).signals().isEmpty());
        verify(redis, times(1)).execute(anyScript(), anyList(), anyString(), anyString());
    }

    @Test void aSignalCannotOverwriteAConcurrentAnswerAndTheLoserCanResync() throws Exception {
        View leader = service.start(CAPTAIN, TEAM, START, paired());
        Signal message = signal(leader, service.state(B, TEAM).mySlot(), "help");
        Answer answer = answer(leader, "蓝三");
        simultaneousSaves = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var send = pool.submit(() -> {
                try {
                    service.signal(CAPTAIN, message);
                    return 200;
                } catch (ServiceException e) {
                    return e.getCode();
                }
            });
            var solve = pool.submit(() -> attempt(B, answer));
            int msg = send.get(15, TimeUnit.SECONDS);
            int solution = solve.get(15, TimeUnit.SECONDS);
            simultaneousSaves = null;
            assertEquals(Set.of(200, 409), Set.copyOf(List.of(msg, solution)));
            View current = service.state(CAPTAIN, TEAM);
            if (msg == 200) {
                assertEquals(0, current.revision());
                assertEquals(1, current.signals().size());
                assertTrue(service.answer(B, answer).waiting());
            } else {
                assertEquals(1, current.revision());
                assertTrue(current.signals().isEmpty());
                denied(409, () -> service.signal(CAPTAIN, message));
                service.signal(CAPTAIN, signal(current, message.toSlot(), "help"));
            }
        }
        View result = service.state(B, TEAM);
        assertTrue(result.waiting());
        assertEquals(1, result.revision());
        assertEquals(1, result.signals().size());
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
        assertNull(pending.recap());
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
        assertEquals(new StudioChannelService.Recap(1, List.of(1), List.of()), result.recap());
        assertEquals("灯亮了", result.feedback());
        assertEquals("", result.clue());
        assertTrue(result.options().isEmpty());
        sameBoard(result, service.answer(B, contribution), contribution, contribution);
    }

    @Test void remainingOriginalPartnerCanTakeOverBeforeCaptainAnswersButABlockIsNotADeparture() {
        View start = service.start(CAPTAIN, TEAM, START, paired());
        View first = service.answer(B, answer(start, "蓝三"));
        when(channels.isBlockedBetween(C, B)).thenReturn(true);
        View blocked = service.state(C, TEAM);
        assertFalse(blocked.peers().stream().anyMatch(peer -> peer.slot() == first.mySlot()));
        assertTrue(blocked.waiting());
        denied(409, () -> service.answer(C, answer(blocked, "蓝三")));

        active.remove(B);
        View takeover = service.state(C, TEAM);
        assertFalse(takeover.waiting());
        assertEquals(start.roomId(), takeover.roomId());
        assertEquals(first.revision(), takeover.revision());
        assertEquals(first.clue(), takeover.clue());
        denied(422, () -> service.answer(C, answer(takeover, "红三")));
        assertEquals(takeover, service.state(C, TEAM));
        verify(redis, times(1)).execute(anyScript(), anyList(), anyString(), anyString());

        Answer claim = answer(takeover, "蓝三");
        View pending = service.answer(C, claim);
        assertEquals(takeover.revision() + 1, pending.revision());
        assertTrue(pending.waiting());
        assertFalse(pending.finished());
        assertEquals(pending, service.answer(C, claim));
        denied(409, () -> service.answer(C, answer(pending, "蓝三")));
        assertTrue(service.answer(CAPTAIN, answer(pending, "蓝三")).finished());
    }

    @Test void captainContributionStaysValidWhenAPartnerLeavesAndCannotReplaceTheOtherRole() {
        View start = service.start(CAPTAIN, TEAM, START, paired());
        View first = service.answer(CAPTAIN, answer(start, "蓝三"));
        active.remove(B);
        active.add(LATE);
        assertTrue(service.state(CAPTAIN, TEAM).waiting());
        denied(409, () -> service.answer(CAPTAIN, answer(first, "蓝三")));
        denied(404, () -> service.answer(LATE, answer(first, "蓝三")));
        View other = service.state(C, TEAM);
        assertFalse(other.waiting());
        assertTrue(service.answer(C, answer(other, "蓝三")).finished());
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
        Answer finalAnswer = answer(second, "甲\n乙");
        View end = service.answer(C, finalAnswer);
        assertTrue(end.finished());
        assertEquals(2, end.revision());
        sameBoard(end, service.answer(B, correct), finalAnswer, correct);
        denied(409, () -> service.answer(B, answer(end, "continue")));
    }

    @Test void onlyAnExplicitForkMayRecommendAndOnlyAnExistingChoiceAdvances() {
        byte[] doc = story(scene("fork", "问人\n查档").put("clueA", "studio.directed.v1"),
                scene("shake", "").put("route", "first"), scene("shake", "").put("route", "second"));
        View view = service.start(CAPTAIN, TEAM, START, doc);
        assertEquals("studio.directed.v1", view.clue());
        denied(422, () -> service.answer(CAPTAIN, answer(view, "AI 自动通过")));
        assertEquals(3, service.answer(CAPTAIN, answer(view, "查档")).scene());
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

    @Test void recapCountsOnlyVisitedCooperationAndNeverIncludesPrivateCluesOrAnswers() {
        var doc = story(scene("fork", "等车\n上船"),
                scene("partners", "甲答案\n甲干扰").put("route", "first").put("clueA", "甲私页").put("clueB", "乙私页"),
                scene("partners", "乙答案\n乙干扰").put("route", "second").put("clueA", "甲记录").put("clueB", "乙记录"),
                scene("shake", ""));
        View start = service.start(CAPTAIN, TEAM, START, doc);
        assertFalse(JSON.valueToTree(start).has("recap"));
        View shared = service.answer(CAPTAIN, answer(start, "上船"));
        assertEquals(3, shared.scene());
        assertNull(shared.recap());
        View waiting = service.answer(B, answer(shared, "乙答案"));
        assertNull(waiting.recap());
        denied(409, () -> service.answer(C, answer(waiting, "乙答案")));
        View last = service.answer(CAPTAIN, answer(waiting, "乙答案"));
        assertNull(last.recap());
        Answer finish = answer(last, "continue");
        View end = service.answer(B, finish);
        var expected = new StudioChannelService.Recap(3, List.of(3),
                List.of(new StudioChannelService.Decision(1, "second", "上船")));
        assertEquals(expected, end.recap());
        assertEquals(expected, service.state(CAPTAIN, TEAM).recap());
        assertEquals(expected, service.answer(B, finish).recap());
        assertNull(service.start(CAPTAIN, TEAM, UUID.randomUUID(), doc).recap());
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
        Answer latest = answer(second, "continue");
        View secondEnd = service.answer(CAPTAIN, latest);
        denied(409, () -> service.start(CAPTAIN, TEAM, START, doc));
        denied(409, () -> service.answer(CAPTAIN, old));
        sameBoard(secondEnd, service.state(B, TEAM), latest, null);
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

    @Test void departedLeaderAllowsOnlyTheCurrentCaptainToStartAnIndependentRoom() {
        byte[] original = paired();
        View first = service.start(CAPTAIN, TEAM, START, original);
        Answer oldAnswer = answer(first, "蓝三");
        service.answer(B, oldAnswer);
        active.remove(CAPTAIN);
        teams.selectPlayTeamById(TEAM).setLeaderMemberId(B);
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.start(C, TEAM, UUID.randomUUID(), paired()));
        denied(409, () -> service.start(B, TEAM, START, original));

        UUID fresh = UUID.randomUUID();
        byte[] next = story(scene("partners", "新线索\n旧线索").put("clueA", "新甲").put("clueB", "新乙"));
        View restarted = service.start(B, TEAM, fresh, next);
        assertNotEquals(first.roomId(), restarted.roomId());
        assertEquals(0, restarted.revision());
        assertFalse(restarted.waiting());
        assertEquals("新甲", restarted.clue());
        assertEquals("新乙", service.state(C, TEAM).clue());
        active.add(CAPTAIN);
        denied(404, () -> service.state(CAPTAIN, TEAM));
        denied(404, () -> service.start(CAPTAIN, TEAM, START, original));
        denied(409, () -> service.answer(B, oldAnswer));
        View progress = service.answer(B, answer(restarted, "新线索"));
        assertTrue(progress.waiting());
        assertEquals(progress, service.start(B, TEAM, fresh, next));
        denied(409, () -> service.start(B, TEAM, START, original));
        assertTrue(service.answer(C, answer(progress, "新线索")).finished());
        verify(redis, times(1)).execute(anyScript(), anyList(), eq(""), anyString(), eq("7200000"));
    }

    @Test void onlyLossOfAllOriginalPartnersAllowsTheExplicitReplacementStart() {
        active.remove(C);
        byte[] document = paired();
        View initial = service.start(CAPTAIN, TEAM, START, document);
        Answer first = answer(initial, "蓝三");
        View progress = service.answer(CAPTAIN, first);
        active.add(LATE);
        denied(409, () -> service.start(CAPTAIN, TEAM, UUID.randomUUID(), document));
        assertEquals(progress, service.state(CAPTAIN, TEAM));
        active.remove(B);
        denied(404, () -> service.state(CAPTAIN, TEAM));
        denied(404, () -> service.state(LATE, TEAM));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, document));
        // A GET or denied replay must not destroy the old captain's partial contribution.
        active.add(B);
        assertEquals(progress, service.state(CAPTAIN, TEAM));
        active.remove(B);

        UUID fresh = UUID.randomUUID();
        View replacement = service.start(CAPTAIN, TEAM, fresh, document);
        assertNotEquals(initial.roomId(), replacement.roomId());
        assertEquals(0, replacement.revision());
        assertFalse(replacement.waiting());
        active.add(B);
        denied(404, () -> service.state(B, TEAM));
        denied(409, () -> service.answer(CAPTAIN, first));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, document));
        assertEquals(replacement, service.state(CAPTAIN, TEAM));
        View firstNew = service.answer(LATE, answer(replacement, "蓝三"));
        assertTrue(firstNew.waiting());
        assertTrue(service.answer(CAPTAIN, answer(firstNew, "蓝三")).finished());
        verify(redis, times(1)).execute(anyScript(), anyList(), eq(""), anyString(), eq("7200000"));
    }

    @Test void hiddenTeamRowsCannotSupplyTheSecondSeatEvenForALaterCooperativeStage() {
        when(channels.readTeamChannel(B, TEAM)).thenReturn(Map.of("exists", false));
        when(channels.readTeamChannel(C, TEAM)).thenReturn(Map.of("exists", false));
        var document = story(scene("shake", ""), scene("partners", "蓝三\n红三")
                .put("clueA", "甲线索").put("clueB", "乙线索"));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, document));
        verify(teams).selectPlayTeamByIdForUpdate(TEAM);
        assertTrue(rooms.isEmpty());
        verify(channels, never()).getOrCreateTeamGroup(anyLong(), anyLong());

        View solo = service.start(CAPTAIN, TEAM, UUID.randomUUID(), story(scene("shake", "")));
        assertTrue(solo.peers().isEmpty());
        assertTrue(service.answer(CAPTAIN, answer(solo, "continue")).finished());
    }

    @Test void oneAccessiblePartnerCanFinishWithoutExposingOrRestoringTheHiddenSeat() {
        when(channels.readTeamChannel(B, TEAM)).thenReturn(Map.of("exists", false));
        byte[] document = paired();
        View initial = service.start(CAPTAIN, TEAM, START, document);
        View partner = service.state(C, TEAM);
        assertEquals(List.of(new Peer(partner.mySlot(), "B")), initial.peers());
        assertEquals(List.of(new Peer(initial.mySlot(), "A")), partner.peers());
        denied(404, () -> service.state(B, TEAM));
        View waiting = service.answer(CAPTAIN, answer(initial, "蓝三"));
        assertTrue(waiting.waiting());
        assertEquals(waiting, service.start(CAPTAIN, TEAM, START, document));
        assertTrue(service.answer(C, answer(service.state(C, TEAM), "蓝三")).finished());
        verify(channels, never()).getOrCreateTeamGroup(anyLong(), anyLong());
    }

    @Test void aHiddenPartnerAfterStartDoesNotInvalidateTheOriginalReceiptOrTransferTheSeat() {
        active.remove(C);
        byte[] document = paired();
        View initial = service.start(CAPTAIN, TEAM, START, document);
        when(channels.readTeamChannel(B, TEAM)).thenReturn(Map.of("exists", false));
        View replay = service.start(CAPTAIN, TEAM, START, document);
        assertEquals(initial.roomId(), replay.roomId());
        assertEquals(initial.options(), replay.options());
        assertTrue(replay.peers().isEmpty());
        active.add(LATE);
        denied(404, () -> service.state(LATE, TEAM));
        verify(redis, times(1)).execute(anyScript(), anyList(), eq(""), anyString(), eq("7200000"));
    }

    @Test void teamChangeWithoutAnAuthorizedPartnerCannotEraseALiveRoom() {
        active.remove(C);
        View old = service.start(CAPTAIN, TEAM, START, paired());
        active.remove(B);
        denied(409, () -> service.start(CAPTAIN, TEAM, UUID.randomUUID(), paired()));
        active.add(LATE);
        when(channels.readTeamChannel(LATE, TEAM)).thenReturn(Map.of("exists", false));
        denied(409, () -> service.start(CAPTAIN, TEAM, UUID.randomUUID(), paired()));
        active.add(B);
        assertEquals(old, service.state(CAPTAIN, TEAM));
        verify(redis, never()).execute(anyScript(), anyList(), anyString(), anyString());
    }

    @Test void changedRosterCannotResetAPlayableNonCooperativeStage() {
        View old = service.start(CAPTAIN, TEAM, START, story(scene("shake", ""), scene("quiz", "甲\n乙")));
        Answer advance = answer(old, "continue");
        View next = service.answer(CAPTAIN, advance);
        active.removeAll(List.of(B, C));
        active.add(LATE);
        denied(409, () -> service.start(CAPTAIN, TEAM, UUID.randomUUID(), paired()));
        sameBoard(next, service.state(CAPTAIN, TEAM), advance, advance);
        assertTrue(service.answer(CAPTAIN, answer(next, "甲")).finished());
    }

    @Test void racingIndependentStartsKeepOnlyTheWinningRoomAndItsReceipts() throws Exception {
        byte[] document = paired();
        View old = service.start(CAPTAIN, TEAM, START, document);
        active.removeAll(List.of(B, C));
        active.add(LATE);
        UUID a = UUID.randomUUID(), b = UUID.randomUUID();
        simultaneousSaves = new CyclicBarrier(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var left = executor.submit(() -> attemptStart(a, document));
            var right = executor.submit(() -> attemptStart(b, document));
            int x = left.get(15, TimeUnit.SECONDS), y = right.get(15, TimeUnit.SECONDS);
            assertEquals(Set.of(200, 409), Set.copyOf(List.of(x, y)));
            simultaneousSaves = null;
            View current = service.state(CAPTAIN, TEAM);
            assertNotEquals(old.roomId(), current.roomId());
            View progress = service.answer(CAPTAIN, answer(current, "蓝三"));
            assertEquals(progress, service.start(CAPTAIN, TEAM, x == 200 ? a : b, document));
            denied(409, () -> service.start(CAPTAIN, TEAM, x == 409 ? a : b, document));
            denied(409, () -> service.start(CAPTAIN, TEAM, START, document));
            assertEquals(progress, service.state(CAPTAIN, TEAM));
        }
    }

    private int attemptStart(UUID request, byte[] document) {
        try {
            service.start(CAPTAIN, TEAM, request, document);
            return 200;
        } catch (ServiceException e) {
            return e.getCode();
        }
    }

    @Test void expiredRoomCannotBeResurrectedByReadingOrReplayingAnAnswerOrStart() {
        byte[] manuscript = story(scene("shake", ""));
        View initial = service.start(CAPTAIN, TEAM, START, manuscript);
        Answer receipt = answer(initial, "continue");
        assertTrue(service.answer(B, receipt).finished());
        rooms.clear();
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.answer(B, receipt));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, manuscript));
        denied(409, () -> service.start(CAPTAIN, TEAM, START, paired()));
        assertTrue(rooms.isEmpty());
        View fresh = service.start(CAPTAIN, TEAM, UUID.randomUUID(), manuscript);
        assertNotEquals(initial.roomId(), fresh.roomId());
        assertEquals(0, fresh.revision());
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

    @Test void bothPlayersReadBackOneBoardAndTheSameFinalPayoffAfterTheSecondRoleAnswers() {
        var board = scene("find", "椅子\n船票\n铅笔\n棉线\n望远镜");
        var together = scene("partners", "同意\n拒绝").put("clueA", "甲方依据")
                .put("clueB", "乙方依据").put("payoff", "候鸟回来了");
        View captain = service.start(CAPTAIN, TEAM, START, story(board, together));
        View other = service.state(B, TEAM);
        sameBoard(captain, other, null, null);
        assertEquals(9, other.options().size());
        assertEquals(1, java.util.Collections.frequency(other.options(), "椅子"));
        for (String label : List.of("船票", "铅笔", "棉线", "望远镜")) {
            assertEquals(2, java.util.Collections.frequency(other.options(), label));
        }
        denied(422, () -> service.answer(B, answer(other, "铅笔")));
        assertEquals(captain, service.state(CAPTAIN, TEAM));
        View leaderClue = service.answer(CAPTAIN, answer(captain, "椅子"));
        assertEquals("甲方依据", leaderClue.clue());
        assertFalse(leaderClue.toString().contains("乙方依据"));
        Answer lead = answer(leaderClue, "同意");
        assertTrue(service.answer(CAPTAIN, lead).waiting());
        View partnerClue = service.state(B, TEAM);
        assertFalse(partnerClue.waiting());
        assertEquals("乙方依据", partnerClue.clue());
        assertFalse(partnerClue.toString().contains("甲方依据"));
        Answer follow = answer(partnerClue, "同意");
        View finished = service.answer(B, follow);
        assertTrue(finished.finished());
        assertEquals("候鸟回来了", finished.feedback());
        sameBoard(finished, service.state(CAPTAIN, TEAM), follow, lead);
        assertEquals(finished, service.state(B, TEAM));
    }

    @Test void fieldPuzzlesRequireActualResultsAndRejectBareNamesWithoutAdvancing() {
        var view = service.start(CAPTAIN, TEAM, START, story(
                scene("field", "dial"), scene("field", "tape"), scene("field", "beacon"),
                scene("field", "duet"), scene("field", "filter"), scene("field", "filter"),
                scene("field", "beacon").put("prompt", "e\u0301👣开场")));
        view = checkField(view, "200", "001", "0020", "００２", "002\n", "2".repeat(24) + "002");
        view = checkField(view, "1", "2", "01", "１", "1:");
        view = checkField(view, "120", "102", "110", "1200");
        view = checkField(view, "3867", "6738", "38:67", "3868");
        view = checkField(view, "4500", "4499", "5501", "NaN", "+4500", "４５００");
        view = checkField(view, "5500", "05000", "50.0");
        // The rendered prompt can look identical after NFC, but its UTF-8 bytes seed the board.
        view = checkField(view, "102", "021");
        assertTrue(view.finished());
    }

    private View checkField(View current, String result, String... wrong) {
        String key = "field:" + current.field();
        denied(422, () -> service.answer(CAPTAIN, answer(current, key)));
        denied(422, () -> service.answer(CAPTAIN, answer(current, key + ":")));
        for (String value : wrong)
            denied(422, () -> service.answer(CAPTAIN, answer(current, key + ":" + value)));
        assertEquals(current, service.state(CAPTAIN, TEAM));
        var valid = answer(current, key + ":" + result);
        View next = service.answer(CAPTAIN, valid);
        assertEquals(current.revision() + 1, next.revision());
        assertEquals(next, service.answer(CAPTAIN, valid));
        return next;
    }

    @Test void localInteractionReceiptsAreScopedAndDirectorNeverGetsTheSiteAnswer() {
        var site = scene("field", "site").put("clueA", "上海 地标")
                .put("clueB", "档案证据\n答案：保密词|别名");
        var director = scene("field", "director").put("clueA", "人物").put("clueB", "物件");
        var sound = scene("field", "sound").put("clueA", "未使用").put("clueB", "勿投影");
        View scratch = service.start(CAPTAIN, TEAM, START, story(scene("scratch", "暗号"),
                director, sound, scene("field", "beacon"), scene("field", "filter"), site));
        assertEquals("暗号", scratch.clue());
        denied(422, () -> service.answer(B, answer(scratch, "continue")));
        View first = service.answer(B, answer(scratch, "reveal:scratch"));
        assertEquals("人物", first.directorA());
        assertEquals("物件", first.directorB());
        assertEquals("", first.clue());
        assertFalse(first.toString().contains("保密词"));
        denied(422, () -> service.answer(B, answer(first, "field:sound")));
        Answer choice = answer(first, "field:director");
        View next = service.answer(CAPTAIN, choice);
        Answer last = null;
        for (String key : List.of("sound", "beacon", "filter")) {
            View current = next;
            assertEquals(key, current.field());
            assertEquals("", current.directorA());
            assertEquals("", current.directorB());
            assertFalse(current.toString().contains("勿投影"));
            denied(422, () -> service.answer(B, answer(current, "continue")));
            last = answer(current, switch (key) {
                case "sound" -> "field:sound";
                case "beacon" -> "field:beacon:120";
                case "filter" -> "field:filter:5000";
                default -> throw new AssertionError(key);
            });
            next = service.answer(B, last);
        }
        View place = service.state(CAPTAIN, TEAM);
        sameBoard(next, place, last, choice);
        assertEquals("上海 地标\n档案证据", place.clue());
        assertFalse(place.toString().contains("保密词"));
        assertFalse(place.toString().contains("别名"));
        denied(422, () -> service.answer(B, answer(place, "field:site")));
        Answer siteAnswer = answer(place, "别名");
        View end = service.answer(CAPTAIN, siteAnswer);
        assertTrue(end.finished());
        sameBoard(end, service.state(B, TEAM), siteAnswer, last);
    }

    @Test void disbandedTeamLosesAccessEvenWhenCachedChannelSaysYes() {
        View start = service.start(CAPTAIN, TEAM, START, paired());
        teams.selectPlayTeamById(TEAM).setStatus(PlayTeam.STATUS_DISBANDED);
        denied(404, () -> service.state(B, TEAM));
        denied(404, () -> service.answer(CAPTAIN, answer(start, "蓝三")));
    }

    // Same public teaching file used in the iOS bundle, including the two archive-only sites.
    @Test void twoDifferentEndingsSurviveFourteenSceneRehearsalAndReconnect() throws Exception {
        byte[] script;
        try (var stream = getClass().getResourceAsStream("/fixtures/studio-platform.json")) {
            assertNotNull(stream);
            script = stream.readAllBytes();
        }
        var report = new StudioPreviewService().inspect(script);
        assertTrue(report.playable());
        assertEquals(2, report.paths().size());
        String lastRoom = null;
        for (int path = 0; path < 2; path++) {
            View v = service.start(CAPTAIN, TEAM, UUID.randomUUID(), script);
            assertNotEquals(lastRoom, v.roomId());
            lastRoom = v.roomId();
            var visited = new java.util.ArrayList<Integer>();
            for (String action : List.of("reveal:scratch", "field:director", "field:sound", "红", "二", "2",
                    "field:beacon:120", "field:filter:5000", "左", path == 0 ? "下车" : "留下",
                    path == 0 ? "星" : "甲\n乙\n丙\n丁", path == 0 ? "红" : "日")) {
                assertFalse(v.finished());
                visited.add(v.scene());
                if ("partners".equals(v.game())) {
                    var first = service.answer(CAPTAIN, answer(v, action));
                    assertTrue(first.waiting());
                    v = service.state(B, TEAM);
                    assertEquals(first.revision(), v.revision());
                    assertFalse(v.waiting());
                    assertNotEquals(first.clue(), v.clue());
                }
                var attempt = answer(v, action);
                v = service.answer(B, attempt);
                assertEquals(v.revision(), service.answer(B, attempt).revision());
                assertEquals(v.revision(), service.state(CAPTAIN, TEAM).revision());
            }
            assertEquals(report.paths().get(path).scenes(), visited);
            assertTrue(v.finished());
            assertEquals(path == 0 ? "月台亮起" : "列车启程", service.state(CAPTAIN, TEAM).feedback());
        }
    }

    @Test void everySupportedFindSizePreservesAllCardsAndHasOnlyOneUnpairedTarget() {
        for (int size = 2; size <= 8; size++) {
            var options = java.util.stream.IntStream.rangeClosed(1, size).mapToObj(String::valueOf).toList();
            var trial = service.start(CAPTAIN, TEAM, UUID.randomUUID(), story(scene("find", String.join("\n", options))));
            var board = service.state(B, TEAM).options();
            assertEquals(trial.options(), board);
            assertEquals(Math.max(9, size * 2 - 1), board.size());
            assertEquals(Set.copyOf(options), Set.copyOf(board));
            assertEquals(1, java.util.Collections.frequency(board, "1"));
            for (var distractor : options.subList(1, size)) {
                assertEquals(0, java.util.Collections.frequency(board, distractor) % 2);
            }
            assertTrue(service.answer(B, answer(trial, "1")).finished());
        }
    }

    // ---- chein.studio/3 display fields. Secrets live only in payoff-side entries and in later chapters and places.
    private static final List<String> LATER = List.of("后章雾港", "后港码头");

    private static ObjectNode displayed(ObjectNode scene, int number, int chapter, String title, String place) {
        scene.putObject("chapter").put("number", chapter).put("title", title);
        if (place != null)
            scene.putObject("place").put("name", place).put("latitude", 30.25).put("longitude", 120.5).put("radius", 60);
        scene.putArray("styles").addObject().put("in", "prompt").put("from", 0).put("length", 2).put("style", "heading");
        scene.putArray("lines").addObject().put("in", "prompt").put("from", 2).put("length", 3).put("speaker", "船长");
        scene.putArray("clues").addObject().put("in", "prompt").put("title", "船票").put("body", "三号码头");
        scene.withArray("styles").addObject().put("in", "payoff").put("from", 0).put("length", 3).put("style", "letter");
        scene.withArray("styles").addObject().put("in", "payoff").put("from", 0).put("length", 1).put("style", "bold");
        scene.withArray("lines").addObject().put("in", "payoff").put("from", 0).put("length", 2).put("speaker", "秘说话人" + number);
        scene.withArray("clues").addObject().put("in", "payoff").put("title", "秘潮汐表" + number).put("body", "秘回应线索#" + number);
        scene.putArray("pictures");
        return scene;
    }

    private static ObjectNode displayStory() {
        ObjectNode root = JSON.createObjectNode().put("format", "chein.studio/3");
        var scenes = root.putObject("story").put("title", "雾港").put("style", "paper").putArray("scenes");
        var fork = scene("fork", "南岸\n北岸");
        scenes.add(displayed(scene("shake", ""), 1, 1, "启程", "示例码头一"));
        scenes.add(displayed(fork, 2, 1, "启程", null));
        scenes.add(displayed(scene("shake", "").put("route", "first"), 3, 2, "后章雾港", "后港码头"));
        scenes.add(displayed(scene("shake", "").put("route", "second"), 4, 2, "后章雾港", "后港码头"));
        var echo = displayed(scene("scratch", "一枚铜钥匙"), 5, 3, "终章", null);
        echo.putObject("echo").put("source", fork.get("id").asText()).put("first", "你选了南岸").put("second", "你选了北岸");
        scenes.add(echo);
        scenes.add(displayed(scene("field", "clip").put("clueA", "audio:11:0:" + "de".repeat(32)).put("clueB", "门响了两下"),
                6, 3, "终章", null));
        return root;
    }

    // The same manuscript without any payoff-side entry. Its open views must be byte-identical.
    private static ObjectNode withoutPayoffEntries(ObjectNode root) {
        var copy = root.deepCopy();
        for (var scene : copy.withArray("/story/scenes")) {
            for (String key : List.of("styles", "lines", "clues")) {
                var kept = JSON.createArrayNode();
                for (var entry : scene.withArray(key)) if ("prompt".equals(entry.path("in").asText())) kept.add(entry);
                ((ObjectNode) scene).set(key, kept);
            }
        }
        return copy;
    }

    private String open(View view) throws Exception {
        var tree = (ObjectNode) JSON.valueToTree(view);
        tree.remove("feedbackDisplay");
        return tree.toString().replace(view.roomId(), "ROOM");
    }

    private JsonNode theme(long team) throws Exception {
        var room = (ObjectNode) JSON.readTree(rooms.get("studio:trial:v1:" + team));
        room.put("release", UUID.randomUUID().toString()).put("approvedId", 9);
        var compiler = new StudioStationCompiler(java.security.KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPrivate());
        return JSON.readTree(compiler.issue(room).theme());
    }

    private static void noPayoffSecret(String text, String where) {
        for (String secret : List.of("秘说话人", "秘潮汐表", "秘回应线索", "letter")) assertFalse(text.contains(secret), where + ": " + secret);
    }

    @Test void thirdFormatSharedPlayReleasesPayoffDisplayOnlyWithItsSolvedScene() throws Exception {
        var secret = displayStory();
        var plain = withoutPayoffEntries(secret);
        byte[] bytes = secret.toString().getBytes(StandardCharsets.UTF_8);
        var report = new StudioPreviewService().inspect(bytes);
        assertTrue(report.playable(), report.toString());
        noPayoffSecret(JSON.valueToTree(report).toString(), "report");
        noPayoffSecret(JSON.valueToTree(StudioChannelService.rehearse(secret.toString(), report, 1)).toString(), "rehearsal");
        View a = service.start(CAPTAIN, TEAM, START, bytes);
        View z = service.start(CAPTAIN, OTHER, START, plain.toString().getBytes(StandardCharsets.UTF_8));
        var steps = List.of("continue", "南岸", "continue", "reveal:scratch", "field:clip");
        var visited = List.of(1, 2, 3, 5, 6);
        String payoff = "灯亮了";
        for (int step = 0; step < steps.size(); step++) {
            int number = visited.get(step);
            assertEquals(number, a.scene());
            // Every view of the open scene, for every seat and the signed station, matches the stripped story.
            for (long seat : List.of(CAPTAIN, B, C)) {
                View mine = service.state(seat, TEAM), stripped = service.state(seat, OTHER);
                assertEquals(open(stripped), open(mine), "seat " + seat + " scene " + number);
                if (step > 0) assertNotNull(mine.feedbackDisplay());
            }
            var themeSecret = theme(TEAM);
            var themePlain = theme(OTHER);
            ((ObjectNode) themeSecret.at("/chapters/0/stations/0")).remove("afterDisplay");
            ((ObjectNode) themePlain.at("/chapters/0/stations/0")).remove("afterDisplay");
            assertEquals(themePlain, themeSecret);
            String current = open(a) + themeSecret;
            noPayoffSecret(current, "scene " + number);
            if (number < 3) for (String later : LATER) assertFalse(current.contains(later), later);
            assertEquals("船票", a.display().at("/clues/0/title").asText());
            assertFalse(a.display().has("scene"));
            // A wrong answer reveals nothing either.
            if (number == 5) {
                var wrong = assertThrows(ServiceException.class, () -> service.answer(CAPTAIN, answer(service.state(CAPTAIN, TEAM), "nope")));
                noPayoffSecret(wrong.getMessage(), "error");
            }
            UUID request = UUID.randomUUID();
            a = service.answer(CAPTAIN, new Answer(TEAM, UUID.fromString(a.roomId()), a.revision(), request, steps.get(step)));
            z = service.answer(CAPTAIN, new Answer(OTHER, UUID.fromString(z.roomId()), z.revision(), request, steps.get(step)));
            // Solved: exactly this scene's payoff entries arrive with its payoff, and nothing of any other scene.
            var solved = a.feedbackDisplay();
            assertEquals(number, solved.path("scene").asInt());
            assertNull(z.feedbackDisplay());
            String released = solved.toString();
            assertTrue(released.contains("秘回应线索#" + number) && released.contains("秘说话人" + number));
            for (int other = 1; other <= 6; other++) if (other != number) assertFalse(released.contains("#" + other));
            assertFalse(released.contains("船票"));
            // Ranges count the author's payoff from its start, even when the server appends an echo line.
            assertTrue(a.feedback().startsWith(payoff));
            for (var style : solved.path("styles"))
                assertTrue(style.path("from").asInt() + style.path("length").asInt() <= payoff.length());
            if (number == 5) assertEquals("灯亮了\n你选了南岸", a.feedback());
            var station = theme(TEAM).at("/chapters/0/stations/0");
            assertEquals(solved, station.path("afterDisplay"));
            assertEquals(a.feedback(), station.path("after").asText());
        }
        assertTrue(a.finished());
        assertNull(a.display());
        assertEquals(6, a.feedbackDisplay().path("scene").asInt());
    }

    @Test void thirdFormatClipPromptRangesStillReferToTheAuthorsPrompt() {
        var story = displayStory();
        var scenes = story.withArray("/story/scenes");
        var clip = scenes.get(5).deepCopy();
        var root = JSON.createObjectNode().put("format", "chein.studio/3");
        root.putObject("story").put("title", "雾港").put("style", "paper").putArray("scenes").add(clip);
        View view = service.start(CAPTAIN, TEAM, START, root.toString().getBytes(StandardCharsets.UTF_8));
        assertEquals("检查接线盘\n门响了两下", view.prompt());
        assertEquals("检查接线盘".substring(0, 2), view.prompt().substring(0, view.display().at("/styles/0/length").asInt()));
        assertFalse(JSON.valueToTree(view).toString().contains("de".repeat(32)));
    }

    @Test void thirdFormatWithoutDisplayFieldsPlaysExactlyLikeTheSecondFormat() throws Exception {
        ObjectNode second = JSON.createObjectNode().put("format", "chein.studio/2");
        var scenes = second.putObject("story").put("title", "雾港").put("style", "paper").putArray("scenes");
        var fork = scene("fork", "南岸\n北岸");
        scenes.add(scene("shake", "")).add(fork).add(scene("shake", "").put("route", "first"))
                .add(scene("shake", "").put("route", "second"));
        var echo = scene("scratch", "钥匙");
        echo.putObject("echo").put("source", fork.get("id").asText()).put("first", "南岸回应").put("second", "北岸回应");
        scenes.add(echo);
        var third = second.deepCopy().put("format", "chein.studio/3");
        var inspector = new StudioPreviewService();
        var r2 = inspector.inspect(second.toString().getBytes(StandardCharsets.UTF_8));
        var r3 = inspector.inspect(third.toString().getBytes(StandardCharsets.UTF_8));
        assertEquals(JSON.valueToTree(r2), JSON.valueToTree(r3));
        View a = service.start(CAPTAIN, TEAM, START, second.toString().getBytes(StandardCharsets.UTF_8));
        View b = service.start(CAPTAIN, OTHER, START, third.toString().getBytes(StandardCharsets.UTF_8));
        for (String step : List.of("continue", "北岸", "continue", "reveal:scratch")) {
            assertEquals(open(a), open(b));
            assertFalse(JSON.valueToTree(b).has("display") || JSON.valueToTree(b).has("feedbackDisplay"));
            UUID request = UUID.randomUUID();
            a = service.answer(CAPTAIN, new Answer(TEAM, UUID.fromString(a.roomId()), a.revision(), request, step));
            b = service.answer(CAPTAIN, new Answer(OTHER, UUID.fromString(b.roomId()), b.revision(), request, step));
        }
        assertTrue(a.finished() && b.finished());
        assertEquals(open(a), open(b));
        assertEquals(theme(TEAM), theme(OTHER));
    }

    @Test void thirdFormatSoloPlayFinishes() {
        active.retainAll(List.of(CAPTAIN));
        View view = service.start(CAPTAIN, TEAM, START, displayStory().toString().getBytes(StandardCharsets.UTF_8));
        for (String step : List.of("continue", "北岸", "continue", "reveal:scratch", "field:clip"))
            view = service.answer(CAPTAIN, answer(view, step));
        assertTrue(view.finished());
        assertEquals(List.of(1, 2, 4, 5, 6), StudioReleaseJournal.passed(read(rooms.get("studio:trial:v1:" + TEAM))));
        assertEquals("灯亮了", view.feedback());
        assertEquals(6, service.state(CAPTAIN, TEAM).feedbackDisplay().path("scene").asInt());
    }

    private static ObjectNode read(String raw) {
        try {
            return (ObjectNode) JSON.readTree(raw);
        } catch (Exception e) {
            throw new AssertionError(e);
        }
    }
}
