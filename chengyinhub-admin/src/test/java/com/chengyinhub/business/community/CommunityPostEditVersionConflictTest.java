package com.chengyinhub.business.community;

import com.chengyinhub.business.domain.community.CommunityPost;
import com.chengyinhub.business.domain.dto.CommunityPostRequests;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.service.CommunityTrustService;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.ICommunityMediaReceiptService;
import com.chengyinhub.business.service.IContentSafetyGate;
import com.chengyinhub.business.service.impl.CommunityPostServiceImpl;
import com.chengyinhub.business.service.support.CommunityPostLifecyclePolicy;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 模拟器 Round 2 B32:编辑必须带打开编辑器时的版本;别处已改成新版本时,旧版本的保存回 409,一个字都不写
 *(不是后写覆盖先写)。服务端本来就这样判;静默覆盖的根因在客户端保存前重读了最新版本当作 expectedVersion。
 */
class CommunityPostEditVersionConflictTest {

    private CommunityPostMapper mapper;
    private CommunityPostServiceImpl service;

    @BeforeEach
    void setUp() {
        mapper = mock(CommunityPostMapper.class);
        service = new CommunityPostServiceImpl(mapper, new CommunityPostLifecyclePolicy(), mock(IContentSafetyGate.class),
                mock(IAuditTaskService.class), mock(CommunityTrustService.class),
                mock(ICommunityMediaReceiptService.class));
        CommunityPost current = new CommunityPost();
        current.setId(82L);
        current.setAuthorId(7L);
        current.setLifecycle(CommunityPost.LIFECYCLE_DRAFT);
        current.setVersion(2);
        when(mapper.selectByIdForUpdate(82L)).thenReturn(current);
        when(mapper.countGuidelineVersion(3L)).thenReturn(1);
    }

    private static CommunityPostRequests.Upsert edit(Integer expectedVersion) {
        CommunityPostRequests.Upsert request = new CommunityPostRequests.Upsert();
        request.setPostType("MOMENT");
        request.setBody("另一台设备之前打开的旧文本");
        request.setAudience("PUBLIC");
        request.setCommentPolicy("EVERYONE");
        request.setGuidelineVersionId(3L);
        request.setExpectedVersion(expectedVersion);
        return request;
    }

    @Test
    void staleExpectedVersionIsAConflictAndWritesNothing() {
        ServiceException e = assertThrows(ServiceException.class, () -> service.edit(7L, 82L, edit(1)));
        assertEquals(409, e.getCode());
        assertEquals("帖文已被修改，请刷新后重试", e.getMessage());
        verify(mapper, never()).insertRevision(anyLong(), anyLong(), anyInt(), anyString(), anyString(), anyString(), any());
        verify(mapper, never()).updateContentCas(any(), anyInt(), anyString(), any());
    }

    @Test
    void missingExpectedVersionIsRefusedAndWritesNothing() {
        ServiceException e = assertThrows(ServiceException.class, () -> service.edit(7L, 82L, edit(null)));
        assertEquals(400, e.getCode());
        verify(mapper, never()).updateContentCas(any(), anyInt(), anyString(), any());
    }
}
