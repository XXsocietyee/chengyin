package com.chengyinhub.business.community;

import com.chengyinhub.business.domain.community.CommunityPost;
import com.chengyinhub.business.mapper.CommunityPostMapper;
import com.chengyinhub.business.service.CommunityTrustService;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.ICommunityMediaReceiptService;
import com.chengyinhub.business.service.IContentSafetyGate;
import com.chengyinhub.business.service.impl.CommunityPostServiceImpl;
import com.chengyinhub.business.service.support.CommunityPostLifecyclePolicy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 草稿箱分页(theme-pass 1219):limit 按请求取(上限 50,回给客户端),多取一条判断 hasMore,只有还有下一页才给 nextCursor。 */
class CommunityDraftsPagingTest {

    private CommunityPostMapper mapper;
    private CommunityPostServiceImpl service;

    @BeforeEach
    void setUp() {
        mapper = mock(CommunityPostMapper.class);
        service = new CommunityPostServiceImpl(mapper, new CommunityPostLifecyclePolicy(), mock(IContentSafetyGate.class),
                mock(IAuditTaskService.class), mock(CommunityTrustService.class),
                mock(ICommunityMediaReceiptService.class));
    }

    private static List<CommunityPost> drafts(long fromId, int count) {
        List<CommunityPost> rows = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            CommunityPost post = new CommunityPost();
            post.setId(fromId - i);
            post.setAuthorId(7L);
            post.setLifecycle("DRAFT");
            rows.add(post);
        }
        return rows;
    }

    @Test
    void limitAboveTheCapIsClampedToFiftyAndAnExtraRowMeansHasMore() {
        when(mapper.selectAuthorDrafts(eq(7L), isNull(), eq(51))).thenReturn(drafts(200, 51));
        Map<String, Object> page = service.drafts(7L, null, 100);
        verify(mapper).selectAuthorDrafts(eq(7L), isNull(), eq(51));
        assertEquals(50, ((List<?>) page.get("items")).size());
        assertEquals(Boolean.TRUE, page.get("hasMore"));
        assertEquals(151L, page.get("nextCursor"), "游标是本页最后一条");
        assertEquals(50, page.get("limit"));
    }

    @Test
    void lastPageHasNoMoreAndNoCursor() {
        when(mapper.selectAuthorDrafts(eq(7L), eq(151L), eq(21))).thenReturn(drafts(150, 10));
        Map<String, Object> page = service.drafts(7L, 151L, null);
        assertEquals(10, ((List<?>) page.get("items")).size());
        assertFalse((Boolean) page.get("hasMore"));
        assertNull(page.get("nextCursor"));
        assertEquals(20, page.get("limit"), "不传 limit 默认 20");
        assertTrue(page.containsKey("hasMore"));
    }
}
