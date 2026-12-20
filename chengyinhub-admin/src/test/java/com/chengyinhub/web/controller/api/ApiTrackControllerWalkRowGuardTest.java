package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.TrackDraft;
import com.chengyinhub.business.mapper.TrackDraftMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 以走代编行(source=WALK)受独立定位授权与服务端抽稀约束:旧 M8 口不能改写几何、不能转路线,
 * 删除必须清空几何(定位历史可删除),新建也不能借旧口自称 WALK。
 */
class ApiTrackControllerWalkRowGuardTest {

    private static final long ME = 42L;
    private static final long WALK_ID = 9101L;

    private ApiTrackController controller;
    private TrackDraftMapper mapper;

    @BeforeEach
    void setUp() {
        mapper = mock(TrackDraftMapper.class);
        controller = spy(new ApiTrackController());
        doReturn(ME).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "trackDraftMapper", mapper);
        TrackDraft walk = new TrackDraft();
        walk.setId(WALK_ID);
        walk.setMemberId(ME);
        walk.setSource(TrackDraft.SOURCE_WALK);
        walk.setPolyline("[[121.48,31.24],[121.49,31.24]]");
        when(mapper.selectTrackDraftById(WALK_ID)).thenReturn(walk);
    }

    @Test
    void legacyUpdateAndToTopicRefuseWalkRows() {
        TrackDraft patch = new TrackDraft();
        patch.setId(WALK_ID);
        patch.setPolyline("[[0,0],[1,1]]");
        assertEquals(500, controller.saveDraft(patch).get(AjaxResult.CODE_TAG));
        assertEquals(500, controller.toTopic(String.valueOf(WALK_ID)).get(AjaxResult.CODE_TAG));
        verify(mapper, never()).updateTrackDraft(any(TrackDraft.class));
    }

    @Test
    void legacyDeletePurgesWalkGeometry() {
        assertEquals(200, controller.delete(String.valueOf(WALK_ID)).get(AjaxResult.CODE_TAG));
        verify(mapper).purgeWalkDraft(WALK_ID, ME);
        verify(mapper, never()).updateTrackDraft(any(TrackDraft.class));
    }

    @Test
    void legacyCreateCannotClaimWalkSource() {
        TrackDraft forged = new TrackDraft();
        forged.setSource(TrackDraft.SOURCE_WALK);
        forged.setCoordSystem("WGS84");
        controller.saveDraft(forged);
        ArgumentCaptor<TrackDraft> inserted = ArgumentCaptor.forClass(TrackDraft.class);
        verify(mapper).insertTrackDraft(inserted.capture());
        assertNull(inserted.getValue().getSource());
        assertNull(inserted.getValue().getCoordSystem());
    }
}
