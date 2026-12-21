package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Approved;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Entry;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Pointer;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Switch;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioReleaseController;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.mock.web.MockHttpServletResponse;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Real release and channel decisions with isolated storage and identity boundaries. */
class StudioReleaseServiceTest {
    private static final long OWNER = 81, CAPTAIN = 17, PARTNER = 18, TEAM = 21;
    private final UUID submission = UUID.randomUUID();
    private final String id = submission.toString();
    private final StudioReleaseMapper versions = mock(StudioReleaseMapper.class);
    private final StudioChannelService channel = mock(StudioChannelService.class);
    private final StudioMetricsSnapshotMapper snapshots = mock(StudioMetricsSnapshotMapper.class);
    private final StudioReleaseService releases = new StudioReleaseService(versions, channel, snapshots);

    private Entry entry(long key, int revision, boolean listed) {
        return new Entry(key, key == 1 ? id : UUID.randomUUID().toString(), "渡口", 2, "a".repeat(64),
                revision, listed, 0, 0);
    }

    @Test void ownerPageExcludesLookaheadAndUsesLastDisplayedIdAsCursor() {
        var rows = LongStream.rangeClosed(1, 21).mapToObj(i -> entry(22 - i, 1, true)).toList();
        when(versions.mine(OWNER, null)).thenReturn(rows);
        when(versions.mine(OWNER, 2L)).thenReturn(List.of(rows.getLast()));
        var first = releases.mine(OWNER, null);
        assertTrue(first.hasMore());
        assertEquals(rows.subList(0, 20).stream().map(StudioReleaseService.Metadata::from).toList(), first.items());
        var last = releases.mine(OWNER, first.items().getLast().id());
        assertFalse(last.hasMore());
        assertEquals(List.of(StudioReleaseService.Metadata.from(rows.getLast())), last.items());
        denied(400, () -> releases.mine(0, null));
        denied(400, () -> releases.mine(OWNER, 0L));
        verify(versions).mine(OWNER, null);
        verify(versions).mine(OWNER, 2L);
        verifyNoMoreInteractions(versions);
    }

    @Test void onlyMatchingStateCanReplayAndStaleRevisionCannotPublishAgain() {
        var listed = entry(1, 1, true);
        var hidden = entry(1, 2, false);
        when(versions.change(OWNER, id, 0, true)).thenReturn(1, 0);
        when(versions.change(OWNER, id, 1, false)).thenReturn(1);
        when(versions.info(OWNER, id)).thenReturn(listed, listed, hidden);
        assertEquals(StudioReleaseService.Metadata.from(listed), releases.listing(OWNER, submission, 0, true));
        assertEquals(StudioReleaseService.Metadata.from(listed), releases.listing(OWNER, submission, 0, true));
        assertEquals(StudioReleaseService.Metadata.from(hidden), releases.listing(OWNER, submission, 1, false));
        denied(409, () -> releases.listing(OWNER, submission, 0, true));
        denied(409, () -> releases.listing(OWNER, submission, 0, false));
        denied(404, () -> releases.info(PARTNER, submission));
        denied(404, () -> releases.listing(PARTNER, submission, 2, true));
        verify(versions).change(PARTNER, id, 2, true);
        denied(400, () -> releases.listing(OWNER, submission, -1, true));
        denied(400, () -> releases.listing(OWNER, submission, 2, null));
    }

    @Test void noneOfTheVersionManagementEntrypointsExposeRawCounts() throws Exception {
        var row = new Entry(1, id, "渡口", 2, "a".repeat(64), 1, true, 1, 0);
        when(versions.info(OWNER, id)).thenReturn(row);
        when(versions.mine(OWNER, null)).thenReturn(List.of(row));
        when(versions.change(OWNER, id, 0, true)).thenReturn(1);
        var controller = new ApiStudioReleaseController(releases) {
            @Override public Long getAppUserId() { return OWNER; }
        };
        var response = new MockHttpServletResponse();
        var listing = new ApiStudioReleaseController.Listing(submission, 0, true);
        for (var result : List.of(controller.mine(null, response), controller.info(submission, response),
                controller.listing(listing, response))) {
            assertEquals(200, result.get("code"));
            String wire = new ObjectMapper().writeValueAsString(result.get("data"));
            assertTrue(wire.contains(id));
            assertFalse(wire.contains("runs"));
            assertFalse(wire.contains("completed"));
        }
        denied(404, () -> releases.journey(PARTNER, submission));
        verifyNoInteractions(snapshots);
    }

    @Test void unlistedCanOnlyCheckTheExactReceiptAndAlteredCopyNeverReachesChannel() {
        String original = new String(StudioVaultServiceTest.document("渡口"), UTF_8);
        UUID request = UUID.randomUUID();
        when(channel.resumeRelease(CAPTAIN, TEAM, request, submission, null))
                .thenThrow(new ServiceException("版本不可用", 404));
        when(versions.listedForUpdate(id)).thenReturn(null,
                new Approved(original + " ", CanonicalDigest.sha256Hex(original)));
        denied(404, () -> releases.launch(CAPTAIN, submission, TEAM, request));
        denied(404, () -> releases.launch(CAPTAIN, submission, TEAM, UUID.randomUUID()));
        denied(400, () -> releases.launch(CAPTAIN, submission, TEAM, null));
        verify(channel).resumeRelease(CAPTAIN, TEAM, request, submission, null);
        verifyNoMoreInteractions(channel);
    }

    @Test void ownerMustSupplyReasonAndCannotReuseSwitchRequestForAnotherIntent() {
        UUID request = UUID.randomUUID();
        String invite = UUID.randomUUID().toString();
        var switched = new Pointer(invite, id, 2, 1, true, "首轮邀请");
        when(versions.pointer(OWNER, id)).thenReturn(switched);
        when(versions.priorSwitch(OWNER, request.toString())).thenReturn(new Switch(id, 1, "首轮邀请"));
        assertEquals(switched, releases.switchDefault(OWNER, submission, 0, request, " 首轮邀请 "));
        denied(409, () -> releases.switchDefault(OWNER, submission, 0, request, "换一个原因"));
        denied(409, () -> releases.switchDefault(OWNER, submission, 1, UUID.randomUUID(), "重复指向"));
        denied(404, () -> releases.defaultInvite(PARTNER, submission));
        denied(404, () -> releases.switchDefault(PARTNER, submission, 1, UUID.randomUUID(), "跨账号"));
        for (String bad : List.of(" ", "字".repeat(201), "私信原文", "https://example.invalid", "１３８ ００００ ００００")) {
            denied(400, () -> releases.switchDefault(OWNER, submission, 1, UUID.randomUUID(), bad));
        }
        verify(versions, never()).advance(anyLong(), anyString(), anyInt());
        var controller = new ApiStudioReleaseController(releases) {
            @Override public Long getAppUserId() { return OWNER; }
        };
        var response = new MockHttpServletResponse();
        assertEquals(switched, controller.defaultInvite(submission, response).get("data"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
    }

    @Test void onlyTheOwnerCanTriggerRepairAndCountsAreReadAgainInTheSameTransaction() {
        var stale = entry(1, 2, false);
        var refreshed = new Entry(1, id, "渡口", 2, stale.digest(), 2, false, 1, 1);
        when(versions.info(OWNER, id)).thenReturn(stale, refreshed);
        when(channel.recoverVersion(id)).thenReturn(true);
        denied(404, () -> releases.info(PARTNER, submission));
        verifyNoInteractions(channel);
        assertEquals(StudioReleaseService.Metadata.from(refreshed), releases.info(OWNER, submission));
        verify(channel).recoverVersion(id);
        verify(versions, times(2)).info(OWNER, id);
    }

    @Test @SuppressWarnings("unchecked")
    void recoverOnlyBoundedAndMatchingAnonymousRoomFacts() throws Exception {
        var redis = mock(StringRedisTemplate.class);
        HashOperations<String, String, String> pending = mock(HashOperations.class);
        when(redis.<String, String>opsForHash()).thenReturn(pending);
        var runs = mock(StudioReleaseRunMapper.class);
        var journal = new StudioReleaseJournal(redis, runs);
        String digest = "d".repeat(64), key = "studio:pending:v1:" + id;
        var json = new ObjectMapper();
        Map<String, String> queue = new HashMap<>();
        for (int i = 0; i < 6; i++) {
            String room = UUID.randomUUID().toString();
            queue.put(room, json.writeValueAsString(new StudioReleaseJournal.Proof(id, room, digest, 10, 20,
                    List.of(1, 3), 0)));
        }
        when(pending.entries(key)).thenReturn(queue);
        when(runs.lockedRelease(anyString(), eq(digest))).thenReturn(id);
        assertTrue(journal.recoverVersion(id));
        verify(runs, times(4)).passed(anyString(), eq(List.of(1, 3)));
        verify(runs, times(4)).completeAt(eq(id), anyString(), eq(20L));
        clearInvocations(runs);
        Map<String, String> corrupt = new HashMap<>();
        for (int i = 0; i < 65; i++) corrupt.put(UUID.randomUUID().toString(), "invalid");
        when(pending.entries(key)).thenReturn(corrupt);
        denied(409, () -> journal.recoverVersion(id));
        verifyNoInteractions(runs);
        String room = queue.keySet().iterator().next();
        when(pending.entries(key)).thenReturn(Map.of(UUID.randomUUID().toString(), queue.get(room)));
        denied(409, () -> journal.recoverVersion(id));
        verifyNoInteractions(runs);
        when(pending.entries(key)).thenReturn(Map.of(room, queue.get(room)));
        when(runs.lockedRelease(room, digest)).thenReturn(UUID.randomUUID().toString());
        denied(409, () -> journal.recoverVersion(id));
        verify(runs, never()).passed(anyString(), anyList());
        verify(runs, never()).completeAt(anyString(), anyString(), anyLong());
    }

    @Test void expiredVaultDoesNotBreakReleaseAndDelistingOnlyBlocksNewRooms() throws Exception {
        var redis = storage();
        var time = new AtomicLong(1000);
        var previews = new StudioPreviewService();
        var vaults = new StudioVaultService(previews, redis, time::get, mock(StudioAdaptationOrigin.class));
        UUID vault = vaults.open(OWNER).vaultId(), project = UUID.randomUUID();
        var change = new StudioVaultService.Change(vault, project, 0, UUID.randomUUID());
        vaults.save(OWNER, change, StudioVaultServiceTest.document("渡口"));
        String text = vaults.read(OWNER, vault, project, 1).document();
        var approved = new Approved(text, CanonicalDigest.sha256Hex(text));
        time.addAndGet(Duration.ofHours(25).toMillis());
        denied(404, () -> vaults.read(OWNER, vault, project, 1));

        var teams = mock(PlayTeamMapper.class);
        var team = new PlayTeam();
        team.setId(TEAM);
        team.setLeaderMemberId(CAPTAIN);
        team.setStatus(PlayTeam.STATUS_STARTED);
        when(teams.selectPlayTeamById(TEAM)).thenReturn(team);
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(team);
        when(teams.selectActiveMembers(TEAM)).thenReturn(List.of(CAPTAIN, PARTNER).stream().map(member -> {
            var active = new PlayTeamMember();
            active.setTeamId(TEAM);
            active.setMemberId(member);
            active.setStatus(PlayTeamMember.STATUS_JOINED);
            return active;
        }).toList());
        var im = mock(IImService.class);
        when(im.readTeamChannel(anyLong(), eq(TEAM))).thenAnswer(call ->
                Map.of("exists", List.of(CAPTAIN, PARTNER).contains(call.getArgument(0, Long.class))));
        var runs = mock(StudioReleaseRunMapper.class);
        when(runs.lockedRelease(anyString(), eq(approved.digest()))).thenReturn(id);
        var live = new StudioChannelService(previews, teams, im, redis, runs, mock(StudioSiteBindingService.class));
        var service = new StudioReleaseService(versions, live, snapshots);
        when(versions.listedForUpdate(id)).thenReturn(approved);
        denied(404, () -> service.launch(PARTNER, submission, TEAM, UUID.randomUUID()));
        denied(404, () -> service.launch(OWNER, submission, TEAM, UUID.randomUUID()));
        verifyNoInteractions(runs);
        UUID request = UUID.randomUUID();
        UUID invite = UUID.randomUUID();
        when(versions.invitedForUpdate(invite.toString())).thenReturn(id);
        var room = service.launchDefault(CAPTAIN, invite, TEAM, request);
        verify(runs).opened(id, room.roomId());
        assertEquals(room.roomId(), service.launch(CAPTAIN, submission, TEAM, request).roomId());
        UUID another = UUID.randomUUID();
        when(versions.listedForUpdate(another.toString())).thenReturn(approved);
        denied(409, () -> service.launch(CAPTAIN, another, TEAM, request));
        when(versions.invitedForUpdate(invite.toString())).thenReturn(another.toString());
        assertEquals(room, service.launchDefault(CAPTAIN, invite, TEAM, request));
        UUID unrelated = UUID.randomUUID();
        when(versions.invitedForUpdate(unrelated.toString())).thenReturn(another.toString());
        denied(409, () -> service.launchDefault(CAPTAIN, unrelated, TEAM, request));
        assertFalse(new ObjectMapper().writeValueAsString(room).contains("信已送到"));

        when(versions.change(OWNER, id, 1, false)).thenReturn(1);
        when(versions.info(OWNER, id)).thenReturn(entry(1, 2, false));
        assertFalse(service.listing(OWNER, submission, 1, false).listed());
        when(versions.listedForUpdate(id)).thenReturn(null);
        denied(404, () -> service.launch(CAPTAIN, submission, TEAM, UUID.randomUUID()));
        when(versions.invitedForUpdate(invite.toString())).thenReturn(null);
        denied(404, () -> service.launchDefault(CAPTAIN, invite, TEAM, UUID.randomUUID()));
        assertEquals(room, service.launchDefault(CAPTAIN, invite, TEAM, request));
        assertEquals(room, service.launch(CAPTAIN, submission, TEAM, request));
        denied(404, () -> service.launch(PARTNER, submission, TEAM, request));
        assertEquals(room.roomId(), live.state(PARTNER, TEAM).roomId());
        var answer = new StudioChannelService.Answer(TEAM, UUID.fromString(room.roomId()), room.revision(),
                UUID.randomUUID(), "continue");
        assertTrue(live.answer(CAPTAIN, answer).finished());
        verify(runs).finish(room.roomId());
        assertTrue(live.state(PARTNER, TEAM).finished());
        assertEquals("信已送到", live.state(PARTNER, TEAM).feedback());
        when(versions.invitedForUpdate(invite.toString())).thenReturn(another.toString());
        when(runs.lockedRelease(anyString(), eq(approved.digest()))).thenReturn(another.toString());
        var next = service.launchDefault(CAPTAIN, invite, TEAM, UUID.randomUUID());
        assertNotEquals(room.roomId(), next.roomId());
        verify(runs).opened(another.toString(), next.roomId());
        denied(409, () -> service.launchDefault(CAPTAIN, invite, TEAM, request));
        denied(409, () -> live.answer(CAPTAIN, answer));
        verify(runs, never()).finish(next.roomId());

        // A wrong answer keeps the active stage and its revision. Its Redis proof must
        // outlive the throwing call and remain repairable on a subsequent read.
        var json = new ObjectMapper();
        var document = json.readTree(text);
        var quiz = (com.fasterxml.jackson.databind.node.ObjectNode) document.path("story").path("scenes").get(0);
        quiz.put("game", "quiz").put("items", "蓝色\n红色");
        String checked = document.toString(), hash = CanonicalDigest.sha256Hex(checked);
        var release = UUID.randomUUID();
        when(versions.listedForUpdate(release.toString())).thenReturn(new Approved(checked, hash));
        when(runs.lockedRelease(anyString(), eq(hash))).thenReturn(release.toString());
        var finish = new StudioChannelService.Answer(TEAM, UUID.fromString(next.roomId()), next.revision(),
                UUID.randomUUID(), "continue");
        assertTrue(live.answer(CAPTAIN, finish).finished());
        var opened = service.launch(CAPTAIN, release, TEAM, UUID.randomUUID());
        var rejected = new StudioChannelService.Answer(TEAM, UUID.fromString(opened.roomId()), opened.revision(),
                UUID.randomUUID(), "红色");
        denied(422, () -> live.answer(CAPTAIN, rejected));
        denied(422, () -> live.answer(CAPTAIN, rejected));
        var sameId = new StudioChannelService.Answer(TEAM, rejected.roomId(), rejected.revision(), rejected.requestId(), "蓝色");
        denied(409, () -> live.answer(CAPTAIN, sameId));
        var unchanged = live.state(CAPTAIN, TEAM);
        assertEquals(opened.scene(), unchanged.scene());
        assertEquals(opened.revision(), unchanged.revision());
        verify(runs, atLeastOnce()).measures(opened.roomId(), List.of(new StudioReleaseRunMapper.Measure(1, 1, null)));
        verify(runs, never()).finish(opened.roomId());
        var accepted = new StudioChannelService.Answer(TEAM, rejected.roomId(), rejected.revision(), UUID.randomUUID(), "蓝色");
        assertTrue(live.answer(CAPTAIN, accepted).finished());
    }

    @SuppressWarnings("unchecked")
    private static StringRedisTemplate storage() {
        var redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> values = mock(ValueOperations.class);
        HashOperations<String, String, String> pending = mock(HashOperations.class);
        when(redis.<String, String>opsForHash()).thenReturn(pending);
        Map<String, String> data = new HashMap<>();
        Map<String, String> facts = new HashMap<>();
        when(pending.get(anyString(), anyString())).thenAnswer(call ->
                facts.get(call.getArgument(0, String.class) + "/" + call.getArgument(1, String.class)));
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> data.get(call.getArgument(0, String.class)));
        when(values.setIfAbsent(anyString(), anyString(), any(Duration.class))).thenAnswer(call ->
                data.putIfAbsent(call.getArgument(0, String.class), call.getArgument(1, String.class)) == null);
        when(redis.execute(org.mockito.ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString(), anyString(),
                anyString(), anyString(), anyString())).thenAnswer(call -> {
            List<String> keys = call.getArgument(1);
            String old = call.getArgument(2), next = call.getArgument(3);
            if (!data.getOrDefault(keys.getFirst(), "").equals(old)) return 0L;
            data.put(keys.getFirst(), next);
            facts.put(keys.get(1) + "/" + call.getArgument(4, String.class), call.getArgument(5, String.class));
            return 1L;
        });
        when(redis.execute(org.mockito.ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString(), anyString()))
                .thenAnswer(call -> {
                    List<String> keys = call.getArgument(1);
                    return data.replace(keys.getFirst(), call.getArgument(2, String.class),
                            call.getArgument(3, String.class)) ? 1L : 0L;
                });
        return redis;
    }

    private static void denied(int code, Executable block) {
        assertEquals(code, assertThrows(ServiceException.class, block).getCode());
    }
}
