package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.mapper.StudioTesterInviteMapper;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Invite;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Look;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Target;
import com.chengyinhub.business.mapper.StudioTesterInviteMapper.Version;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

class StudioTesterInviteServiceTest {
    private static final long AUTHOR = 11, TESTER = 12;
    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");
    private final StudioTesterInviteMapper mapper = mock(StudioTesterInviteMapper.class);
    private final StudioTesterAttempts attempts = mock(StudioTesterAttempts.class);
    private final IImService channels = mock(IImService.class);
    private final StudioTesterInviteService service =
            new StudioTesterInviteService(mapper, attempts, channels, Clock.fixed(NOW, ZoneOffset.UTC));
    private final UUID submission = UUID.randomUUID();
    private final String id = submission.toString();

    private final java.util.concurrent.atomic.AtomicReference<String> lastCode = new java.util.concurrent.atomic.AtomicReference<>();

    @BeforeEach void accounts() {
        when(mapper.lockMember(anyLong())).thenAnswer(call -> call.getArgument(0));
        when(mapper.activeMember(anyLong())).thenAnswer(call -> call.getArgument(0));
        when(mapper.ownVersion(AUTHOR, id)).thenReturn(new Version(id, 3, "PENDING"));
        // join() locks the invite by primary key after the code lookup; the locked row carries that code.
        when(mapper.invite(id)).thenAnswer(call -> lastCode.get() == null ? null
                : new Invite(id, AUTHOR, lastCode.get(), lastCode.get(), "ACTIVE", in(60)));
    }

    private void stubCode(String code, Target target) {
        when(mapper.byLiveCode(code)).thenAnswer(call -> {
            lastCode.set(code);
            return target;
        });
    }

    private static Date in(long seconds) { return Date.from(NOW.plusSeconds(seconds)); }

    private Target target(String status, Date expires) { return new Target(id, AUTHOR, 3, status, expires); }

    @Test void codesUseSixReadableCharactersOnly() {
        for (int i = 0; i < 5000; i++) {
            String code = StudioTesterInviteService.code();
            assertTrue(code.matches("[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}"), code);
            assertFalse(code.matches(".*[01OIL].*"), code);
        }
        assertEquals(31, StudioTesterInviteService.ALPHABET.length());
    }

    @Test void createDefaultsToSevenDaysAndBoundsTheChoice() {
        when(mapper.insertInvite(eq(AUTHOR), eq(id), anyString(), any())).thenReturn(1);
        when(mapper.recordRequest(anyLong(), anyString(), anyString(), anyString())).thenReturn(1);
        service.create(AUTHOR, submission, UUID.randomUUID(), null);
        verify(mapper).insertInvite(eq(AUTHOR), eq(id), anyString(), eq(in(7 * 86400)));
        for (int bad : new int[] {0, -1, 31}) {
            var e = assertThrows(ServiceException.class, () -> service.create(AUTHOR, submission, UUID.randomUUID(), bad));
            assertEquals(400, e.getCode());
        }
    }

    @Test void onlyTheAuthorCanManageAnInvite() {
        when(mapper.ownVersion(TESTER, id)).thenReturn(null);
        for (Executable call : List.<Executable>of(
                () -> service.create(TESTER, submission, UUID.randomUUID(), 7),
                () -> service.renew(TESTER, submission, UUID.randomUUID(), 7),
                () -> service.withdraw(TESTER, submission, UUID.randomUUID()),
                () -> service.status(TESTER, submission))) {
            assertEquals(404, assertThrows(ServiceException.class, call).getCode());
        }
        verify(mapper, never()).insertInvite(anyLong(), anyString(), anyString(), any());
    }

    @Test void renewKeepsALiveCodeAndReplacesADeadOne() {
        when(mapper.recordRequest(anyLong(), anyString(), anyString(), anyString())).thenReturn(1);
        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "ABC234", "ABC234", "ACTIVE", in(60)));
        when(mapper.extend(eq(AUTHOR), eq(id), eq("ABC234"), any(), any())).thenReturn(1);
        service.renew(AUTHOR, submission, UUID.randomUUID(), 3);
        verify(mapper).extend(eq(AUTHOR), eq(id), eq("ABC234"), eq(in(3 * 86400)), any());
        verify(mapper, never()).reissue(anyLong(), anyString(), anyString(), any());

        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "ABC234", null, "WITHDRAWN", in(60)));
        when(mapper.reissue(eq(AUTHOR), eq(id), anyString(), any())).thenReturn(1);
        service.renew(AUTHOR, submission, UUID.randomUUID(), 3);
        verify(mapper).reissue(eq(AUTHOR), eq(id), anyString(), eq(in(3 * 86400)));
    }

    @Test void createRefusesASecondLiveInvite() {
        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "ABC234", "ABC234", "ACTIVE", in(60)));
        var e = assertThrows(ServiceException.class, () -> service.create(AUTHOR, submission, UUID.randomUUID(), 7));
        assertEquals(409, e.getCode());
        assertEquals("该版本已有有效邀请码，请续期或撤回", e.getMessage());
    }

    @Test void aDelayedWithdrawRetryCannotWithdrawARenewedInvite() {
        UUID request = UUID.randomUUID();
        when(mapper.requestIntent(AUTHOR, request.toString()))
                .thenReturn(id + ":" + CanonicalDigest.sha256Hex("withdraw"));
        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "XYZ789", "XYZ789", "ACTIVE", in(60)));
        assertEquals("LIVE", service.withdraw(AUTHOR, submission, request).state());
        verify(mapper, never()).withdraw(anyLong(), anyString(), any());
    }

    @Test void statusShowsTheCodeOnlyWhileLive() {
        when(mapper.testers(id)).thenReturn(List.of(new StudioTesterInviteMapper.Tester("小林", null, in(-5))));
        when(mapper.countTesters(id)).thenReturn(1);
        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "ABC234", "ABC234", "ACTIVE", in(-1)));
        var expired = service.status(AUTHOR, submission);
        assertEquals("EXPIRED", expired.state());
        assertNull(expired.code());
        assertEquals(1, expired.testers().size());
        assertEquals("小林", expired.testers().getFirst().nickname());
        when(mapper.invite(id)).thenReturn(new Invite(id, AUTHOR, "ABC234", "ABC234", "ACTIVE", in(60)));
        assertEquals("ABC234", service.status(AUTHOR, submission).code());
        when(mapper.invite(id)).thenReturn(null);
        assertEquals("NONE", service.status(AUTHOR, submission).state());
    }

    /** Wrong, malformed, expired, withdrawn and blocked all look the same, and every one counts as a try. */
    @Test void everyRefusedCodeGivesOneAnswerAndCountsAsATry() {
        stubCode("ABC234", target("ACTIVE", in(-1)));        // expired
        stubCode("DEF567", target("WITHDRAWN", in(60)));     // withdrawn
        stubCode("GHJ892", target("ACTIVE", in(60)));        // blocked
        when(channels.isBlockedBetween(TESTER, AUTHOR)).thenReturn(true);
        int tries = 0;
        for (String code : new String[] {"QQQQQQ", "abc234", "DEF567", "GHJ892", "ABC23O", "", null, "ABCDEFG"}) {
            var e = assertThrows(ServiceException.class, () -> service.join(TESTER, code, "198.51.100.7"), code);
            assertEquals(404, e.getCode(), code);
            assertEquals("邀请码无效或已失效", e.getMessage(), code);
            verify(attempts, times(++tries)).fail(TESTER, "198.51.100.7");
        }
        verify(mapper, never()).join(anyString(), anyLong(), any());
    }

    @Test void aBlockInEitherDirectionKeepsTheTesterOut() {
        stubCode("GHJ892", target("ACTIVE", in(60)));
        when(channels.isBlockedBetween(TESTER, AUTHOR)).thenReturn(true);
        assertEquals(404, assertThrows(ServiceException.class, () -> service.join(TESTER, "GHJ892", "a")).getCode());
        verify(mapper, never()).join(anyString(), anyLong(), any());
    }

    @Test void overTheLimitEvenACorrectCodeIsRefused() {
        when(attempts.blocked(TESTER, "a")).thenReturn(true);
        stubCode("GHJ892", target("ACTIVE", in(60)));
        var e = assertThrows(ServiceException.class, () -> service.join(TESTER, "GHJ892", "a"));
        assertEquals(429, e.getCode());
        verify(mapper, never()).byLiveCode(anyString());
    }

    @Test void theAuthorIsNeverATesterOfTheirOwnVersion() {
        stubCode("GHJ892", target("ACTIVE", in(60)));
        var e = assertThrows(ServiceException.class, () -> service.join(AUTHOR, "GHJ892", "a"));
        assertEquals(409, e.getCode());
        assertEquals("不能加入自己作品的试玩", e.getMessage());
        verify(mapper, never()).join(anyString(), anyLong(), any());
        verify(attempts, never()).fail(anyLong(), any());
    }

    @Test void joiningTwiceChangesNothing() {
        stubCode("GHJ892", target("ACTIVE", in(60)));
        when(mapper.joinedAt(id, TESTER)).thenReturn(in(-100));
        var joined = service.join(TESTER, " ghj892 ", "a");
        assertEquals(in(-100).getTime(), joined.joinedAt());
        assertEquals(3, joined.version());
        verify(mapper, never()).join(anyString(), anyLong(), any());
        verify(mapper, never()).countTesters(anyString());
    }

    @Test void theThirtySeventhTesterIsRefused() {
        stubCode("GHJ892", target("ACTIVE", in(60)));
        when(mapper.countTesters(id)).thenReturn(StudioTesterInviteService.MAX_TESTERS);
        var e = assertThrows(ServiceException.class, () -> service.join(TESTER, "GHJ892", "a"));
        assertEquals(409, e.getCode());
        assertEquals("试玩名额已满", e.getMessage());
        when(mapper.countTesters(id)).thenReturn(StudioTesterInviteService.MAX_TESTERS - 1);
        when(mapper.join(eq(id), eq(TESTER), any())).thenReturn(1);
        assertEquals(submission, service.join(TESTER, "GHJ892", "a").submissionId());
    }

    @Test void attemptKeysNeverHoldTheAddressInClear() {
        var keys = StudioTesterAttempts.keys(12, "198.51.100.7");
        assertEquals("studio:tester:fail:m:12", keys.get(0));
        assertFalse(keys.get(1).contains("198.51"));
    }

    // ---------- preview ----------

    private Look look(String status, Date expires, int testers, int joined, int blocked) {
        return new Look(id, AUTHOR, 3, status, expires, " 夜行 ", 4, "作者", "https://img.example/a.png",
                testers, joined, blocked);
    }

    private void stubLook(String code, Look look) {
        when(mapper.look(code, TESTER)).thenReturn(look);
        when(mapper.look(code, AUTHOR)).thenReturn(look);
    }

    @Test void previewShowsEachStateWithoutWriting() {
        when(mapper.recentTesters(id, TESTER, StudioTesterInviteService.PREVIEW_TESTERS)).thenReturn(List.of(
                new StudioTesterInviteMapper.Tester("新", "media-asset:12", in(-1)),
                new StudioTesterInviteMapper.Tester(" ", "https://img.example/b.png", in(-2))));
        when(mapper.recentTesters(id, AUTHOR, StudioTesterInviteService.PREVIEW_TESTERS)).thenReturn(List.of());
        stubLook("GHJ892", look("ACTIVE", in(60), 2, 0, 0));
        var open = service.preview(TESTER, " ghj892 ", "a");
        assertEquals("OPEN", open.state());
        assertEquals("夜行", open.title());
        assertEquals(4, open.chapterCount());
        assertEquals(3, open.version());
        assertNull(open.cover());
        assertNull(open.distanceMeters());
        assertNull(open.durationMinutes());
        assertEquals(new StudioTesterInviteService.Person("作者", "https://img.example/a.png"), open.author());
        assertEquals(2, open.testerCount());
        assertEquals(StudioTesterInviteService.MAX_TESTERS, open.maxTesters());
        assertEquals(in(60).getTime(), open.expiresAt());
        assertEquals(List.of(new StudioTesterInviteService.Person("新", null),
                new StudioTesterInviteService.Person(null, "https://img.example/b.png")), open.testers(),
                "an unresolved media reference and a blank nickname are left out");

        stubLook("GHJ892", look("ACTIVE", in(60), StudioTesterInviteService.MAX_TESTERS, 0, 0));
        assertEquals("FULL", service.preview(TESTER, "GHJ892", "a").state());
        stubLook("GHJ892", look("ACTIVE", in(60), StudioTesterInviteService.MAX_TESTERS, 1, 0));
        assertEquals("JOINED", service.preview(TESTER, "GHJ892", "a").state(), "a tester of a full version sees JOINED");
        stubLook("GHJ892", look("ACTIVE", in(60), StudioTesterInviteService.MAX_TESTERS - 1, 0, 0));
        assertEquals("OPEN", service.preview(TESTER, "GHJ892", "a").state());
        stubLook("GHJ892", look("ACTIVE", in(60), StudioTesterInviteService.MAX_TESTERS, 0, 0));
        assertEquals("OWN", service.preview(AUTHOR, "GHJ892", "a").state());

        verify(attempts, never()).fail(anyLong(), any());
        verify(mapper, never()).lockMember(anyLong());
        verify(mapper, never()).join(anyString(), anyLong(), any());
        verify(mapper, never()).invite(anyString());
        verify(mapper, never()).releaseExpiredCode(anyString(), any());
        verify(mapper, never()).recordRequest(anyLong(), anyString(), anyString(), anyString());
    }

    @Test void previewAnswerCarriesNoIdsOrStoryText() throws Exception {
        when(mapper.recentTesters(id, TESTER, StudioTesterInviteService.PREVIEW_TESTERS))
                .thenReturn(List.of(new StudioTesterInviteMapper.Tester("新", null, in(-1))));
        stubLook("GHJ892", look("ACTIVE", in(60), 1, 0, 0));
        var json = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(service.preview(TESTER, "GHJ892", "a"));
        var keys = new java.util.TreeSet<String>();
        json.fieldNames().forEachRemaining(keys::add);
        assertEquals(new java.util.TreeSet<>(List.of("state", "title", "cover", "author", "version", "chapterCount",
                "distanceMeters", "durationMinutes", "testerCount", "maxTesters", "testers", "expiresAt")), keys);
        var people = new java.util.TreeSet<String>();
        json.get("author").fieldNames().forEachRemaining(people::add);
        json.get("testers").get(0).fieldNames().forEachRemaining(people::add);
        assertEquals(new java.util.TreeSet<>(List.of("nickname", "avatar")), people);
        assertFalse(json.toString().contains(id), "no submission id");
    }

    /** Preview refuses exactly like join: one answer, one counted try, the same reads. */
    @Test void previewRefusalsMatchJoinAndCountAsTries() {
        stubCode("ABC234", target("ACTIVE", in(-1)));
        stubCode("DEF567", target("WITHDRAWN", in(60)));
        stubCode("GHJ892", target("ACTIVE", in(60)));
        when(channels.isBlockedBetween(TESTER, AUTHOR)).thenReturn(true);
        stubLook("ABC234", look("ACTIVE", in(-1), 0, 0, 0));
        stubLook("DEF567", look("WITHDRAWN", in(60), 0, 0, 0));
        stubLook("GHJ892", look("ACTIVE", in(60), 0, 0, 1));
        int tries = 0;
        for (String code : new String[] {"QQQQQQ", "ABC234", "DEF567", "GHJ892", "ABC23O", "", null, "ABCDEFG"}) {
            var joined = assertThrows(ServiceException.class, () -> service.join(TESTER, code, "198.51.100.7"), code);
            var looked = assertThrows(ServiceException.class, () -> service.preview(TESTER, code, "198.51.100.7"), code);
            assertEquals(joined.getCode(), looked.getCode(), code);
            assertEquals(joined.getMessage(), looked.getMessage(), code);
            assertEquals(404, looked.getCode(), code);
            tries += 2;
            verify(attempts, times(tries)).fail(TESTER, "198.51.100.7");
        }
        verify(mapper, never()).recentTesters(anyString(), anyLong(), anyInt());
    }

    @Test void previewRefusesEveryUnusableCodeWithTheSameReads() {
        stubLook("ABC234", look("ACTIVE", in(-1), 0, 0, 0));
        stubLook("DEF567", look("WITHDRAWN", in(60), 0, 0, 0));
        stubLook("GHJ892", look("ACTIVE", in(60), 0, 0, 1));
        for (String code : new String[] {"QQQQQQ", "ABC234", "DEF567", "GHJ892"}) {
            clearInvocations(mapper, attempts);
            var e = assertThrows(ServiceException.class, () -> service.preview(TESTER, code, "a"), code);
            assertEquals("邀请码无效或已失效", e.getMessage(), code);
            verify(mapper).activeMember(TESTER);
            verify(mapper).look(code, TESTER);
            verify(attempts).blocked(TESTER, "a");
            verify(attempts).fail(TESTER, "a");
            verifyNoMoreInteractions(mapper, attempts);
        }
    }

    @Test void previewOverTheLimitIsRefusedBeforeAnyRead() {
        when(attempts.blocked(TESTER, "a")).thenReturn(true);
        stubLook("GHJ892", look("ACTIVE", in(60), 0, 0, 0));
        assertEquals(429, assertThrows(ServiceException.class, () -> service.preview(TESTER, "GHJ892", "a")).getCode());
        verify(mapper, never()).look(anyString(), anyLong());
        when(mapper.activeMember(TESTER)).thenReturn(null);
        assertEquals(401, assertThrows(ServiceException.class, () -> service.preview(TESTER, "GHJ892", "a")).getCode());
    }

    /** One counter for both routes: any mix of wrong previews and wrong joins reaches the limit together. */
    @Test void previewAndJoinShareOneWrongTryCounter() {
        var shared = new StudioInviteReviewMySqlIT.MemoryAttempts();
        var both = new StudioTesterInviteService(mapper, shared, channels, Clock.fixed(NOW, ZoneOffset.UTC));
        stubCode("GHJ892", target("ACTIVE", in(60)));
        stubLook("GHJ892", look("ACTIVE", in(60), 0, 0, 0));
        when(mapper.recentTesters(anyString(), anyLong(), anyInt())).thenReturn(List.of());
        for (int i = 0; i < StudioTesterAttempts.MEMBER_LIMIT; i++) {
            final boolean viaPreview = i % 2 == 0;
            Executable wrong = viaPreview ? () -> both.preview(TESTER, "QQQQQQ", "a") : () -> both.join(TESTER, "QQQQQQ", "a");
            var e = assertThrows(ServiceException.class, wrong);
            assertEquals(404, e.getCode(), "try " + i);
            if (i == 1) assertEquals("OPEN", both.preview(TESTER, "GHJ892", "a").state(), "a right code does not reset");
        }
        assertEquals(429, assertThrows(ServiceException.class, () -> both.preview(TESTER, "GHJ892", "a")).getCode());
        assertEquals(429, assertThrows(ServiceException.class, () -> both.join(TESTER, "GHJ892", "a")).getCode());
        verify(mapper, never()).join(anyString(), anyLong(), any());
    }
}
