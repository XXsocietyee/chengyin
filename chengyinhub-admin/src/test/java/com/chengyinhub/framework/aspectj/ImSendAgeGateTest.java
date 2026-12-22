package com.chengyinhub.framework.aspectj;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiImController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** /api/im/send 带 target_member_id 且无 conversation_id 时由 send 内部 startSingle 开单聊,必须与 /api/im/start 同一年龄门禁。 */
class ImSendAgeGateTest
{
    private static final long TEEN = 9L;
    private static final long ADULT = 1L;
    private static final long UNRECORDED = 2L;

    private final IImService im = mock(IImService.class);

    private ApiImController controller(long caller)
    {
        UmsMemberMapper mapper = mock(UmsMemberMapper.class);
        when(mapper.selectAgeRecordById(TEEN)).thenReturn(record("TEEN_LATE"));
        when(mapper.selectAgeRecordById(ADULT)).thenReturn(record("ADULT"));
        when(mapper.selectAgeRecordById(UNRECORDED)).thenReturn(record(null));
        @SuppressWarnings("unchecked")
        ObjectProvider<UmsMemberMapper> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mapper);
        AgeGateAspect gate = spy(new AgeGateAspect(provider, false));
        doReturn(caller).when(gate).currentMemberId();
        ApiImController controller = spy(new ApiImController());
        doReturn(caller).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "imService", im);
        ReflectionTestUtils.setField(controller, "ageGate", gate);
        return controller;
    }

    private static UmsMember record(String band)
    {
        UmsMember member = new UmsMember();
        member.setAgeBand(band);
        return member;
    }

    @Test
    void minorCannotOpenPrivateChatThroughSend()
    {
        ApiImController controller = controller(TEEN);
        ServiceException denied = assertThrows(ServiceException.class,
                () -> controller.send(null, "77", "1", "hi", null, null));
        assertEquals(AgeGateAspect.DENIED_MESSAGE, denied.getMessage());
        assertThrows(ServiceException.class, () -> controller.send("0", "77", "1", "hi", null, "im_http_retry_00001"));
        verifyNoInteractions(im);
    }

    @Test
    void adultAndUnrecordedAccountsOpenPrivateChatThroughSend()
    {
        for (long caller : new long[] { ADULT, UNRECORDED })
        {
            when(im.send(caller, 0L, 77L, 1, "hi", null)).thenReturn(new ImMessage());
            assertEquals(200, controller(caller).send(null, "77", "1", "hi", null, null).get("code"));
            verify(im).send(caller, 0L, 77L, 1, "hi", null);
        }
    }

    @Test
    void existingConversationsGroupsAndPollsAreNotGated()
    {
        when(im.send(TEEN, 26L, 77L, 1, "hi", null)).thenReturn(new ImMessage());
        when(im.send(TEEN, 31L, null, 1, "hi", null)).thenReturn(new ImMessage());
        ApiImController controller = controller(TEEN);
        // 已有会话(单聊或群聊,含投票消息)只按会话本身的成员校验,不走开单聊门禁
        assertEquals(200, controller.send("26", "77", "1", "hi", null, null).get("code"));
        assertEquals(200, controller.send("31", null, "1", "hi", null, null).get("code"));
        // 既无会话也无对象:不会开单聊,交给 service 原有报错
        controller.send(null, null, "1", "hi", null, null);
        verify(im).send(TEEN, 0L, null, 1, "hi", null);
        verify(im, never()).startSingle(anyLong(), any());
    }
}
