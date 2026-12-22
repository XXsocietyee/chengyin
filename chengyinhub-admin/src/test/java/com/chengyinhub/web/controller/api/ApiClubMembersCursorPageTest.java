package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.service.ICapabilityService;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubParticipationGuard;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** K1:/api/club/members 可选键集分页 —— 不传 pageSize 时出参与旧版逐字节一致(无 nextCursor 键)。 */
class ApiClubMembersCursorPageTest {

    private static final Long CLUB_ID = 73L;
    private static final Long OWNER_ID = 9L;

    private IClubService clubService;
    private IClubMemberService memberService;
    private ApiClubController controller;

    @BeforeEach
    void setUp() {
        clubService = mock(IClubService.class);
        memberService = mock(IClubMemberService.class);
        controller = spy(new ApiClubController());
        doReturn(OWNER_ID).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "clubService", clubService);
        ReflectionTestUtils.setField(controller, "clubMemberService", memberService);
        ReflectionTestUtils.setField(controller, "clubParticipationGuard", mock(IClubParticipationGuard.class));
        ReflectionTestUtils.setField(controller, "capabilityService", mock(ICapabilityService.class));
        ReflectionTestUtils.setField(controller, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(controller, "wxContentSecurityService", mock(IWxContentSecurityService.class));
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(OWNER_ID);
        club.setStatus(1L);
        when(clubService.selectClubById(CLUB_ID)).thenReturn(club);
    }

    private static ClubMember row(long id, Long joinMillis) {
        ClubMember m = new ClubMember();
        m.setId(id);
        m.setClubId(CLUB_ID);
        m.setMemberId(100 + id);
        m.setStatus(1);
        m.setJoinTime(joinMillis == null ? null : new Date(joinMillis));
        return m;
    }

    private AjaxResult call(Integer pageSize, String cursor) {
        ClubMember body = new ClubMember();
        body.setClubId(CLUB_ID);
        body.setPageSize(pageSize);
        body.setCursor(cursor);
        return controller.members(body);
    }

    @Test
    void withoutPageSizeTheFullRosterIsReturnedWithNoExtraKey() {
        List<ClubMember> all = new ArrayList<>();
        for (long i = 1; i <= 30; i++) all.add(row(i, 1_000L * (40 - i)));
        when(memberService.selectClubMemberList(any(ClubMember.class))).thenReturn(all);

        AjaxResult result = call(null, null);

        assertEquals(31, ((List<?>) result.get("data")).size(), "30 rows + synthesised owner, as before");
        assertFalse(result.containsKey("nextCursor"));
        ArgumentCaptor<ClubMember> q = ArgumentCaptor.forClass(ClubMember.class);
        verify(memberService).selectClubMemberList(q.capture());
        assertTrue(q.getValue().getParams().isEmpty(), "no paging params reach SQL");
        // 只剩访问判定那一次(viewer=主理人);没有为「主理人是否在册」额外查询。
        verify(memberService, times(1)).selectByClubAndMember(anyLong(), anyLong());
    }

    @Test
    void firstPageTrimsTheProbeRowEmitsCursorAndSynthesisesOwnerOnce() {
        List<ClubMember> fetched = new ArrayList<>();
        for (long i = 1; i <= 21; i++) fetched.add(row(i, 1_000L * (40 - i)));
        when(memberService.selectClubMemberList(any(ClubMember.class))).thenReturn(fetched);

        AjaxResult result = call(20, null);

        List<?> data = (List<?>) result.get("data");
        assertEquals(21, data.size(), "20 rows + owner on first page");
        assertTrue(Boolean.TRUE.equals(((ClubMember) data.get(0)).getIsOwner()));
        assertEquals((1_000L * 20) + "_20", result.get("nextCursor"));
        ArgumentCaptor<ClubMember> q = ArgumentCaptor.forClass(ClubMember.class);
        verify(memberService).selectClubMemberList(q.capture());
        assertEquals(21, q.getValue().getParams().get("pageLimit"));
        assertNull(q.getValue().getParams().get("cursorId"));
        // 访问判定一次 + 首页「主理人是否在册」一次。
        verify(memberService, times(2)).selectByClubAndMember(CLUB_ID, OWNER_ID);
    }

    @Test
    void laterPagePassesKeysetAndDoesNotRepeatOwner() {
        when(memberService.selectClubMemberList(any(ClubMember.class)))
                .thenReturn(new ArrayList<>(List.of(row(30, null), row(29, null))));

        AjaxResult result = call(20, "20000_20");

        assertEquals(2, ((List<?>) result.get("data")).size());
        assertTrue(result.containsKey("nextCursor"));
        assertNull(result.get("nextCursor"), "last page");
        ArgumentCaptor<ClubMember> q = ArgumentCaptor.forClass(ClubMember.class);
        verify(memberService).selectClubMemberList(q.capture());
        assertEquals(20L, q.getValue().getParams().get("cursorId"));
        assertEquals(new Date(20_000L), q.getValue().getParams().get("cursorJoinTime"));
        verify(memberService, times(1)).selectByClubAndMember(anyLong(), anyLong()); // 仅访问判定
    }

    @Test
    void nullJoinTimeCursorAndSizeClampAndBadCursor() {
        when(memberService.selectClubMemberList(any(ClubMember.class))).thenReturn(new ArrayList<>());
        call(5000, "n_7");
        ArgumentCaptor<ClubMember> q = ArgumentCaptor.forClass(ClubMember.class);
        verify(memberService).selectClubMemberList(q.capture());
        assertEquals(101, q.getValue().getParams().get("pageLimit"), "pageSize clamps to 100");
        assertEquals(7L, q.getValue().getParams().get("cursorId"));
        assertTrue(q.getValue().getParams().containsKey("cursorJoinTime"));
        assertNull(q.getValue().getParams().get("cursorJoinTime"));

        assertEquals(500, call(20, "garbage").get("code"));
        assertEquals(500, call(20, "12_").get("code"));
    }
}
