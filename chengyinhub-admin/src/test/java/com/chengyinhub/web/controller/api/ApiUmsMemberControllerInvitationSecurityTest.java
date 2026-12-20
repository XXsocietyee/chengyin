package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.service.IMemberInvitationService;
import com.chengyinhub.business.service.IPlayerWxacodeService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ApiUmsMemberControllerInvitationSecurityTest {

    private IUmsMemberService memberService;
    private IMemberInvitationService invitationService;
    private TestableApiUmsMemberController controller;

    @BeforeEach
    void setUp() {
        memberService = mock(IUmsMemberService.class);
        invitationService = mock(IMemberInvitationService.class);
        controller = new TestableApiUmsMemberController(1001L);
        ReflectionTestUtils.setField(controller, "umsMemberService", memberService);
        ReflectionTestUtils.setField(controller, "memberInvitationService", invitationService);
    }

    @Test
    void signedPlayerSceneUsesExistingBindingGateOnlyAfterVerification() {
        IPlayerWxacodeService codes = mock(IPlayerWxacodeService.class);
        ReflectionTestUtils.setField(controller, "playerWxacodeService", codes);
        String scene = "p1.16.abcdefghijkl";
        when(codes.verifyPlayerScene("p1.16.invalid")).thenReturn(null);
        when(codes.verifyPlayerScene(scene)).thenReturn(42L);
        when(invitationService.bindInviter(1001L, "42")).thenReturn(true, false);

        assertEquals(500, controller.setInviter("p1.16.invalid").get(AjaxResult.CODE_TAG));
        verify(codes).verifyPlayerScene("p1.16.invalid");
        verify(invitationService, never()).bindInviter(any(), any());
        assertEquals(200, controller.setInviter(scene).get(AjaxResult.CODE_TAG));
        assertEquals(500, controller.setInviter(scene).get(AjaxResult.CODE_TAG));
    }

    @Test
    void guestCannotBindFromSignedScene() {
        TestableApiUmsMemberController guest = new TestableApiUmsMemberController(null);
        ReflectionTestUtils.setField(guest, "memberInvitationService", invitationService);
        assertEquals(500, guest.setInviter("p1.16.abcdefghijkl").get(AjaxResult.CODE_TAG));
        verify(invitationService, never()).bindInviter(any(), any());
    }

    /** B33(theme-pass 1219):首页 ?inviter=abc 之类的坏 id 走真服务也只回同一句「邀请关系设置失败」,不抛、不碰库。 */
    @Test
    void malformedOrUnknownInviterIdsGetTheSameQuietRefusalThroughTheRealService() {
        com.chengyinhub.business.mapper.MemberInvitationMapper mapper =
                mock(com.chengyinhub.business.mapper.MemberInvitationMapper.class);
        com.chengyinhub.business.service.impl.MemberInvitationServiceImpl real =
                new com.chengyinhub.business.service.impl.MemberInvitationServiceImpl();
        ReflectionTestUtils.setField(real, "memberInvitationMapper", mapper);
        ReflectionTestUtils.setField(controller, "memberInvitationService", real);
        ReflectionTestUtils.setField(controller, "playerWxacodeService", mock(IPlayerWxacodeService.class));

        for (String junk : new String[] {"abc", "", "  ", "-1", "0", "99999999999999999999", "<script>", "1' OR 1=1", null}) {
            AjaxResult result = controller.setInviter(junk);
            assertEquals(500, result.get(AjaxResult.CODE_TAG), String.valueOf(junk));
            assertEquals("邀请关系设置失败", result.get(AjaxResult.MSG_TAG), String.valueOf(junk));
        }
        verify(mapper, never()).bindInviterIfAbsent(any(), any(), any());
    }

    @Test
    void selfInvitationFailsWithoutWriting() {
        when(invitationService.bindInviter(1001L, "1001")).thenReturn(false);

        AjaxResult result = controller.setInviter("1001");

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("邀请关系设置失败", result.get(AjaxResult.MSG_TAG));
        verify(memberService, never()).updateUmsMember(any(UmsMember.class));
    }

    @Test
    void nonexistentInviterFailsWithoutWriting() {
        when(invitationService.bindInviter(1001L, "9999")).thenReturn(false);

        AjaxResult result = controller.setInviter("9999");

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("邀请关系设置失败", result.get(AjaxResult.MSG_TAG));
        verify(memberService, never()).updateUmsMember(any(UmsMember.class));
    }

    @Test
    void malformedInviterUsesSameNonEnumeratingFailure() {
        when(invitationService.bindInviter(1001L, "not-a-number")).thenReturn(false);
        AjaxResult result = controller.setInviter("not-a-number");

        assertEquals(500, result.get(AjaxResult.CODE_TAG));
        assertEquals("邀请关系设置失败", result.get(AjaxResult.MSG_TAG));
        verify(memberService, never()).updateUmsMember(any(UmsMember.class));
    }

    private static class TestableApiUmsMemberController extends ApiUmsMemberController {
        private final Long appUserId;

        private TestableApiUmsMemberController(Long appUserId) {
            this.appUserId = appUserId;
        }

        @Override
        public Long getAppUserId() {
            return appUserId;
        }
    }
}
