package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.ClubLeader;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.ClubLeaderMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.service.impl.ClubServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * routes16 P1(真机 member 100096):club_leader 有 uk_club_leader_member(member_id),
 * 该会员留着一条软删的旧档(status 1 / del_flag 1),become-leader 直接 insert 撞唯一键 → 500「系统繁忙」。
 * 现在:旧档整行复活成这次申请;原始唯一键错误一律换成能看懂的 409。
 */
class ClubLeaderReviveOnBecomeLeaderTest {
    private static final long MEMBER_ID = 100096L;

    private ClubLeaderMapper leaders;
    private IRoleService roles;
    private ClubServiceImpl service;

    @BeforeEach
    void setUp() {
        leaders = mock(ClubLeaderMapper.class);
        roles = mock(IRoleService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        UmsMember account = new UmsMember();
        account.setId(MEMBER_ID);
        account.setStatus(1L);
        account.setDelFlag(0);
        when(members.lockMemberById(MEMBER_ID)).thenReturn(MEMBER_ID);
        when(members.selectUmsMemberById(MEMBER_ID)).thenReturn(account);
        MmsMerchantMapper merchants = mock(MmsMerchantMapper.class);
        when(merchants.countMerchantIdentityRowsByMemberIdForUpdate(MEMBER_ID)).thenReturn(0);

        service = new ClubServiceImpl();
        ReflectionTestUtils.setField(service, "clubLeaderMapper", leaders);
        ReflectionTestUtils.setField(service, "mmsMerchantMapper", merchants);
        ReflectionTestUtils.setField(service, "merchantOperatorMapper", mock(MerchantOperatorMapper.class));
        ReflectionTestUtils.setField(service, "umsMemberService", members);
        ReflectionTestUtils.setField(service, "capabilityService", mock(ICapabilityService.class));
        ReflectionTestUtils.setField(service, "roleService", roles);
    }

    private static ClubLeader application() {
        ClubLeader p = new ClubLeader();
        p.setLeaderName("新主理人");
        p.setPhone("13800000000");
        p.setExperience("1-3年");
        return p;
    }

    private static ClubLeader softDeletedRow() {
        ClubLeader old = new ClubLeader();
        old.setId(2L);
        old.setMemberId(MEMBER_ID);
        old.setStatus(1);
        old.setDelFlag(1);
        old.setLeaderName("旧档");
        old.setLevel(3);
        old.setTags("旧标签");
        return old;
    }

    @Test
    void softDeletedRowIsRevivedInsteadOfInserted() {
        when(leaders.selectClubLeaderByMemberId(MEMBER_ID)).thenReturn(null);
        when(leaders.selectAnyClubLeaderByMemberIdForUpdate(MEMBER_ID)).thenReturn(softDeletedRow());
        when(leaders.reviveClubLeader(any(ClubLeader.class))).thenReturn(1);

        ClubLeader stored = service.saveLeaderProfileWithinIdentityMutex(MEMBER_ID, application());

        ArgumentCaptor<ClubLeader> revived = ArgumentCaptor.forClass(ClubLeader.class);
        verify(leaders).reviveClubLeader(revived.capture());
        verify(leaders, never()).insertClubLeader(any(ClubLeader.class));
        ClubLeader row = revived.getValue();
        assertEquals(2L, row.getId(), "复活的是那条旧行");
        assertEquals(MEMBER_ID, row.getMemberId());
        assertEquals("新主理人", row.getLeaderName(), "资料按这次申请重写");
        assertEquals(1, row.getStatus(), "status 与正常申请一致(填完即有)");
        assertEquals(0, row.getDelFlag());
        assertEquals(0, row.getLevel(), "等级不沿用旧档");
        assertNull(row.getTags(), "标签不沿用旧档");
        assertSame(row, stored);
        verify(roles).changeRole(MEMBER_ID, IRoleService.ROLE_CLUB, 0L);
    }

    @Test
    void reviveThatTouchesNoRowIsAClearConflictNotA500() {
        when(leaders.selectAnyClubLeaderByMemberIdForUpdate(MEMBER_ID)).thenReturn(softDeletedRow());
        when(leaders.reviveClubLeader(any(ClubLeader.class))).thenReturn(0);

        ServiceException e = assertThrows(ServiceException.class,
                () -> service.saveLeaderProfileWithinIdentityMutex(MEMBER_ID, application()));
        assertEquals(409, e.getCode());
        verify(roles, never()).changeRole(any(), any(), any());
    }

    @Test
    void noEarlierRowStillInsertsAsBefore() {
        when(leaders.insertClubLeader(any(ClubLeader.class))).thenReturn(1);

        service.saveLeaderProfileWithinIdentityMutex(MEMBER_ID, application());

        verify(leaders).insertClubLeader(any(ClubLeader.class));
        verify(leaders, never()).reviveClubLeader(any(ClubLeader.class));
    }

    @Test
    void rawDuplicateKeyIsMappedToAClearMessage() {
        when(leaders.insertClubLeader(any(ClubLeader.class)))
                .thenThrow(new DuplicateKeyException("Duplicate entry '100096' for key 'uk_club_leader_member'"));

        ServiceException e = assertThrows(ServiceException.class,
                () -> service.saveLeaderProfileWithinIdentityMutex(MEMBER_ID, application()));
        assertEquals(409, e.getCode());
        assertEquals("你已提交过主理人资料，请刷新后查看", e.getMessage());
        verify(roles, never()).changeRole(any(), any(), any());
    }

    @Test
    void liveRowSeenOnlyByTheLockingReadIsAClearConflict() {
        ClubLeader live = softDeletedRow();
        live.setDelFlag(0);
        when(leaders.selectClubLeaderByMemberId(MEMBER_ID)).thenReturn(null);
        when(leaders.selectAnyClubLeaderByMemberIdForUpdate(MEMBER_ID)).thenReturn(live);

        ServiceException e = assertThrows(ServiceException.class,
                () -> service.saveLeaderProfileWithinIdentityMutex(MEMBER_ID, application()));
        assertEquals(409, e.getCode());
        verify(leaders, never()).insertClubLeader(any(ClubLeader.class));
        verify(leaders, never()).reviveClubLeader(any(ClubLeader.class));
    }

    /** 旧 /club/apply 入口共用同一建档 seam:同样复活,不撞键。 */
    @Test
    void legacyApplyOnboardingAlsoRevives() {
        when(leaders.selectAnyClubLeaderByMemberIdForUpdate(MEMBER_ID)).thenReturn(softDeletedRow());
        when(leaders.reviveClubLeader(any(ClubLeader.class))).thenReturn(1);
        com.chengyinhub.business.mapper.ClubMapper clubs = mock(com.chengyinhub.business.mapper.ClubMapper.class);
        when(clubs.selectOwnedClubIdsForUpdate(MEMBER_ID)).thenReturn(new java.util.ArrayList<>());
        when(clubs.insertClub(any())).thenReturn(1);
        ReflectionTestUtils.setField(service, "clubMapper", clubs);
        com.chengyinhub.business.domain.Club club = new com.chengyinhub.business.domain.Club();
        club.setMemberId(MEMBER_ID);
        club.setName("复活首团");

        try {
            service.onboardLeaderAndInsertClubWithinIdentityMutex(MEMBER_ID, application(), club, 2);
        } catch (RuntimeException afterLeaderStep) {
            // 建团后半段(查名等)依赖的其它 mapper 本测不关心;只断言建档一步走了复活
        }
        verify(leaders).reviveClubLeader(any(ClubLeader.class));
        verify(leaders, never()).insertClubLeader(any(ClubLeader.class));
    }
}
