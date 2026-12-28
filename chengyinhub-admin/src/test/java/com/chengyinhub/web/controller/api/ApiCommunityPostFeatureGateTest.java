package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.service.ICommunityPostService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ApiCommunityPostFeatureGateTest {
    @Test
    void closedReadAndWriteFlagsStopBeforeCommunityService() {
        ICommunityPostService service = mock(ICommunityPostService.class);
        CommunityPostFeatureGate gate = mock(CommunityPostFeatureGate.class);
        ApiCommunityPostController controller = spy(new ApiCommunityPostController(service, gate));
        doReturn(8L).when(controller).getAppUserId();
        when(gate.canRead(8L)).thenReturn(false);
        when(gate.canWrite(8L)).thenReturn(false);

        AjaxResult read = controller.guideline();
        AjaxResult write = controller.create(null);

        assertEquals(404, read.get("code"));
        assertEquals(404, write.get("code"));
        verify(service, never()).activeGuideline();
        verify(service, never()).createDraft(org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.any());
    }

    @Test
    void closedWriteFlagDoesNotBlockSafetyAndDataRightsActions() {
        ICommunityPostService service = mock(ICommunityPostService.class);
        CommunityPostFeatureGate gate = mock(CommunityPostFeatureGate.class);
        ApiCommunityPostController controller = spy(new ApiCommunityPostController(service, gate));
        doReturn(8L).when(controller).getAppUserId();
        when(gate.canWrite(8L)).thenReturn(false);

        controller.delete(21L, null);
        controller.withdrawLocation(21L, null);
        controller.mute(9L, null);
        controller.report(null);
        controller.appeal(null);

        verify(service).delete(8L, 21L, null);
        verify(service).withdrawLocation(8L, 21L, null);
        verify(service).mute(8L, 9L, null);
        verify(service).report(8L, null);
        verify(service).appeal(8L, null);
        verify(gate, never()).canWrite(8L);
    }

    /** refusal-codes 1226:serviceError 不再丢服务层的拒绝原因码;code、msg 不变，别的 detailMessage 不外泄。 */
    @Test
    void serviceErrorForwardsOnlyCommunityRefusalCodes() {
        ICommunityPostService service = mock(ICommunityPostService.class);
        CommunityPostFeatureGate gate = mock(CommunityPostFeatureGate.class);
        ApiCommunityPostController controller = spy(new ApiCommunityPostController(service, gate));
        doReturn(8L).when(controller).getAppUserId();
        when(gate.canWrite(8L)).thenReturn(true);
        when(service.comment(8L, 21L, null)).thenThrow(new com.chengyinhub.common.exception.ServiceException("作者限制了谁可以回复", 403)
                .setDetailMessage(com.chengyinhub.business.service.impl.CommunityPostServiceImpl.COMMUNITY_REPLY_RESTRICTED));
        when(service.act(8L, 21L, null)).thenThrow(new com.chengyinhub.common.exception.ServiceException("审核状态已变化", 409)
                .setDetailMessage("内部调试信息"));

        AjaxResult refused = controller.comment(21L, null);
        assertEquals(403, refused.get("code"));
        assertEquals("作者限制了谁可以回复", refused.get("msg"));
        assertEquals("COMMUNITY_REPLY_RESTRICTED", refused.get("errorCode"));

        AjaxResult foreign = controller.act(21L, null);
        assertEquals(409, foreign.get("code"));
        assertEquals("审核状态已变化", foreign.get("msg"));
        assertEquals(null, foreign.get("errorCode"));
    }
}
