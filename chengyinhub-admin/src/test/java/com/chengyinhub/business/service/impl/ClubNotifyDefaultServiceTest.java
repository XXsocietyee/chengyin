package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.ClubNotifyDefault;
import com.chengyinhub.business.domain.ClubNotifyDefaultRequest;
import com.chengyinhub.business.mapper.ClubNotifyDefaultMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 club-notify-level:归属、版本 CAS 与 request_id 幂等。 */
class ClubNotifyDefaultServiceTest {

    private static final String RID = "req-0123456789abcdef";
    private final ClubNotifyDefaultMapper mapper = mock(ClubNotifyDefaultMapper.class);
    private final IClubService clubs = mock(IClubService.class);
    private final IClubMemberService members = mock(IClubMemberService.class);
    private final ISysConfigService config = mock(ISysConfigService.class);

    private ClubNotifyDefaultService service() {
        ClubNotifyDefaultService s = new ClubNotifyDefaultService();
        ReflectionTestUtils.setField(s, "mapper", mapper);
        ReflectionTestUtils.setField(s, "clubService", clubs);
        ReflectionTestUtils.setField(s, "clubMemberService", members);
        ReflectionTestUtils.setField(s, "configService", config);
        PlatformTransactionManager tm = mock(PlatformTransactionManager.class);
        when(tm.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        s.setTransactionManager(tm);
        Club club = new Club();
        club.setId(5L);
        club.setMemberId(100L);
        when(clubs.selectClubById(5L)).thenReturn(club);
        return s;
    }

    private static Map<String, Object> body(Object clubId, Object level, Object version) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("request_id", RID);
        b.put("clubId", clubId);
        b.put("level", level);
        b.put("version", version);
        return b;
    }

    private static ClubNotifyDefault row(int level, long version) {
        ClubNotifyDefault d = new ClubNotifyDefault();
        d.setClubId(5L);
        d.setLevel(level);
        d.setVersion(version);
        d.setUpdateTime(new Date(1_766_000_000_000L));
        return d;
    }

    @Test
    void flagDefaultsOff() {
        assertFalse(service().enabled());
        when(config.selectConfigByKey(ClubNotifyDefaultService.FLAG_KEY)).thenReturn("true");
        assertTrue(service().enabled());
    }

    @Test
    void unconfiguredReadMatchesIosInvariant() {
        ClubNotifyDefaultService s = service();
        when(mapper.selectByClubId(5L)).thenReturn(null);
        Map<String, Object> v = s.read(100L, 5L);
        assertEquals("5", v.get("club_id"));
        assertEquals(1, v.get("level"));
        assertEquals(0L, v.get("version"));
        assertEquals(false, v.get("configured"));
        assertNull(v.get("updated_at"));
    }

    @Test
    void activeMemberCanReadOutsiderCannot() {
        ClubNotifyDefaultService s = service();
        when(mapper.selectByClubId(5L)).thenReturn(row(0, 3));
        ClubMember active = new ClubMember();
        active.setStatus(1);
        when(members.selectMembershipRecord(5L, 200L)).thenReturn(active);
        Map<String, Object> v = s.read(200L, 5L);
        assertEquals(true, v.get("configured"));
        assertEquals(3L, v.get("version"));
        assertNotNull(v.get("updated_at"));

        ClubNotifyDefaultService.Rejected e = assertThrows(ClubNotifyDefaultService.Rejected.class, () -> s.read(300L, 5L));
        assertEquals(403, e.getCode());
    }

    @Test
    void nonOwnerWriteIsForbiddenBeforeAnyWrite() {
        ClubNotifyDefaultService s = service();
        ClubNotifyDefaultService.Rejected e = assertThrows(ClubNotifyDefaultService.Rejected.class,
                () -> s.save(200L, ClubNotifyDefaultService.parse(body("5", 0, 0))));
        assertEquals(403, e.getCode());
        verify(mapper, never()).insertRequest(any());
        verify(mapper, never()).updateIfVersion(any(), anyInt(), anyLong(), any());
    }

    @Test
    void firstWriteInsertsVersionOne() {
        ClubNotifyDefaultService s = service();
        when(mapper.selectByClubIdForUpdate(5L)).thenReturn(null);
        when(mapper.insertFirst(5L, 0, 100L)).thenReturn(1);
        Map<String, Object> r = s.save(100L, ClubNotifyDefaultService.parse(body("5", 0, 0)));
        assertEquals("APPLIED", r.get("status"));
        assertEquals("CLUB_DEFAULT", r.get("operation"));
        assertEquals(2, r.get("scope_type"));
        assertEquals("5", r.get("scope_id"));
        assertEquals(false, r.get("result_redacted"));
        assertEquals(1L, ((Map<?, ?>) r.get("result")).get("version"));
        verify(mapper).insertRequest(any());
    }

    @Test
    void staleVersionIsRejectedWithConflictReceipt() {
        ClubNotifyDefaultService s = service();
        when(mapper.selectByClubIdForUpdate(5L)).thenReturn(row(1, 4));
        Map<String, Object> r = s.save(100L, ClubNotifyDefaultService.parse(body("5", 0, 3)));
        assertEquals("REJECTED", r.get("status"));
        assertEquals("REJECTED", r.get("outcome"));
        assertEquals(true, r.get("must_refresh_state"));
        assertEquals("CLUB_DEFAULT_VERSION_CONFLICT", ((Map<?, ?>) r.get("result")).get("rejection_code"));
        verify(mapper, never()).updateIfVersion(any(), anyInt(), anyLong(), any());
    }

    @Test
    void casLossIsConflictNotSuccess() {
        ClubNotifyDefaultService s = service();
        when(mapper.selectByClubIdForUpdate(5L)).thenReturn(row(1, 4));
        when(mapper.updateIfVersion(5L, 0, 4L, 100L)).thenReturn(0);
        Map<String, Object> r = s.save(100L, ClubNotifyDefaultService.parse(body("5", 0, 4)));
        assertEquals("REJECTED", r.get("status"));
    }

    @Test
    void replayReturnsStoredReceiptWithoutWriting() {
        ClubNotifyDefaultService s = service();
        ClubNotifyDefaultRequest stored = new ClubNotifyDefaultRequest();
        stored.setRequestId(RID);
        stored.setClubId(5L);
        stored.setLevel(0);
        stored.setBaseVersion(4L);
        stored.setStatus("APPLIED");
        stored.setResultVersion(5L);
        when(mapper.selectRequest(100L, RID)).thenReturn(stored);
        Map<String, Object> r = s.save(100L, ClubNotifyDefaultService.parse(body("5", 0, 4)));
        assertEquals("APPLIED", r.get("status"));
        assertEquals(5L, ((Map<?, ?>) r.get("result")).get("version"));
        verify(mapper, never()).selectByClubIdForUpdate(any());

        ClubNotifyDefaultService.Rejected e = assertThrows(ClubNotifyDefaultService.Rejected.class,
                () -> s.save(100L, ClubNotifyDefaultService.parse(body("5", 1, 4))));
        assertEquals("REQUEST_ID_REUSED", e.getErrorCode());
    }

    @Test
    void concurrentReplayFallsBackToStoredReceipt() {
        ClubNotifyDefaultService s = service();
        ClubNotifyDefaultRequest stored = new ClubNotifyDefaultRequest();
        stored.setRequestId(RID);
        stored.setClubId(5L);
        stored.setLevel(0);
        stored.setBaseVersion(4L);
        stored.setStatus("APPLIED");
        stored.setResultVersion(5L);
        when(mapper.selectRequest(100L, RID)).thenReturn(null, stored);
        when(mapper.selectByClubIdForUpdate(5L)).thenReturn(row(1, 4));
        when(mapper.updateIfVersion(5L, 0, 4L, 100L)).thenReturn(1);
        when(mapper.insertRequest(any())).thenThrow(new DuplicateKeyException("uk_club_notify_request"));
        Map<String, Object> r = s.save(100L, ClubNotifyDefaultService.parse(body("5", 0, 4)));
        assertEquals("APPLIED", r.get("status"));
        verify(mapper, times(2)).selectRequest(100L, RID);
    }

    @Test
    void parseMatchesIosBodyExactly() {
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(body(5, 0, 0)));
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(body("05", 0, 0)));
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(body("5", 2, 0)));
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(body("5", true, 0)));
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(body("5", 0, -1)));
        Map<String, Object> extra = body("5", 0, 0);
        extra.put("memberId", 1);
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(extra));
        Map<String, Object> shortId = body("5", 0, 0);
        shortId.put("request_id", "short");
        assertThrows(ClubNotifyDefaultService.Rejected.class, () -> ClubNotifyDefaultService.parse(shortId));
    }
}
