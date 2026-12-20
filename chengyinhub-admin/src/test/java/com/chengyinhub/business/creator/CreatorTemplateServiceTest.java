package com.chengyinhub.business.creator;

import com.chengyinhub.business.creator.domain.CreatorTemplateLineage;
import com.chengyinhub.business.creator.mapper.CreatorTemplateLineageMapper;
import com.chengyinhub.business.domain.TrackDraft;
import com.chengyinhub.business.mapper.TrackDraftMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CreatorTemplateServiceTest {

    private static final long ME = 12L;
    private static final long OTHER = 34L;

    private CreatorTemplateService service;
    private CreatorTemplateLineageMapper lineageMapper;
    private TrackDraftMapper trackDraftMapper;
    private IConsentRecordService consent;

    @BeforeEach
    void setUp() {
        service = new CreatorTemplateService();
        lineageMapper = mock(CreatorTemplateLineageMapper.class);
        trackDraftMapper = mock(TrackDraftMapper.class);
        consent = mock(IConsentRecordService.class);
        ComplianceProperties compliance = mock(ComplianceProperties.class);
        when(compliance.versionOf("privacy_policy")).thenReturn("2026-11-01");
        ReflectionTestUtils.setField(service, "lineageMapper", lineageMapper);
        ReflectionTestUtils.setField(service, "trackDraftMapper", trackDraftMapper);
        ReflectionTestUtils.setField(service, "consentRecordService", consent);
        ReflectionTestUtils.setField(service, "complianceProperties", compliance);
    }

    private void agreed(boolean value) {
        when(consent.hasCurrentAgreement(ME, "privacy_policy", CreatorTemplateService.WALK_CONSENT_SCENE, "2026-11-01"))
                .thenReturn(value);
    }

    private static WalkSaveRequest walk() {
        WalkSaveRequest r = new WalkSaveRequest();
        r.setName("周六外滩");
        r.setDurationS(1260);
        List<List<Double>> points = new ArrayList<>();
        for (int i = 0; i <= 200; i++) points.add(Arrays.asList(121.48 + i * 0.00005, 31.24));
        r.setPoints(points);
        WalkSaveRequest.WalkStop stop = new WalkSaveRequest.WalkStop();
        stop.setLng(121.4805);
        stop.setLat(31.24);
        stop.setName("和平饭店");
        r.setStops(Arrays.asList(stop));
        return r;
    }

    @Test
    void walkSaveRequiresItsOwnConsentAndWritesNothingWithoutIt() {
        agreed(false);
        ServiceException e = assertThrows(ServiceException.class, () -> service.saveWalk(ME, walk()));
        assertEquals(Integer.valueOf(403), e.getCode());
        verify(trackDraftMapper, never()).insertWalkDraft(any());
    }

    @Test
    void walkSaveStoresOnlySimplifiedWgs84Geometry() throws Exception {
        agreed(true);
        when(trackDraftMapper.insertWalkDraft(any())).thenAnswer(inv -> {
            ((TrackDraft) inv.getArgument(0)).setId(501L);
            return 1;
        });
        Map<String, Object> data = service.saveWalk(ME, walk());
        ArgumentCaptor<TrackDraft> saved = ArgumentCaptor.forClass(TrackDraft.class);
        verify(trackDraftMapper).insertWalkDraft(saved.capture());
        List<?> polyline = new ObjectMapper().readValue(saved.getValue().getPolyline(), List.class);
        assertEquals(2, polyline.size(), "直线抽稀后只剩首尾,原始 201 点不落库");
        assertNull(saved.getValue().getRawOssUrl());
        assertEquals(Long.valueOf(ME), saved.getValue().getMemberId());
        assertEquals(501L, data.get("trackDraftId"));
        assertEquals(201, data.get("pointCount"));
        assertEquals(2, data.get("storedPointCount"));
        assertEquals(1, data.get("stops"));
    }

    @Test
    void walkSaveRejectsTooManyStops() {
        agreed(true);
        WalkSaveRequest r = walk();
        List<WalkSaveRequest.WalkStop> stops = new ArrayList<>();
        for (int i = 0; i < 6; i++) stops.add(r.getStops().get(0));
        r.setStops(stops);
        assertThrows(ServiceException.class, () -> service.saveWalk(ME, r));
    }

    @Test
    void revokingConsentPurgesWalkGeometryInTheSameCall() {
        when(trackDraftMapper.purgeWalkDraftsByMember(ME)).thenReturn(3);
        Map<String, Object> data = service.recordWalkConsent(ME, "revoke", "walk-consent-02", "127.0.0.1");
        verify(consent).record(ME, "privacy_policy", "2026-11-01", CreatorTemplateService.WALK_CONSENT_SCENE,
                "REVOKE", "walk-consent-02", "127.0.0.1");
        assertEquals(3, data.get("purgedDrafts"));
        assertEquals(false, data.get("agreed"));

        service.recordWalkConsent(ME, "AGREE", "walk-consent-03", null);
        verify(trackDraftMapper).purgeWalkDraftsByMember(ME);
        assertThrows(ServiceException.class, () -> service.recordWalkConsent(ME, "MAYBE", "walk-consent-04", null));
        assertThrows(ServiceException.class, () -> service.recordWalkConsent(ME, "AGREE", "x", null));
    }

    @Test
    void walkReadsAndDeletesAreOwnerScoped() {
        when(trackDraftMapper.selectWalkDraft(77L, ME)).thenReturn(null);
        ServiceException e = assertThrows(ServiceException.class, () -> service.deleteWalk(ME, 77L));
        assertEquals(Integer.valueOf(403), e.getCode());
        verify(trackDraftMapper, never()).purgeWalkDraft(anyLong(), anyLong());

        TrackDraft mine = new TrackDraft();
        mine.setId(78L);
        mine.setMemberId(ME);
        mine.setStatus(0);
        mine.setPolyline("[[121.48,31.24],[121.49,31.24]]");
        mine.setWaypointJson("[{\"lng\":121.48,\"lat\":31.24,\"name\":\"和平饭店\",\"seq\":1}]");
        when(trackDraftMapper.selectWalkDraft(78L, ME)).thenReturn(mine);
        service.deleteWalk(ME, 78L);
        verify(trackDraftMapper).purgeWalkDraft(78L, ME);

        Map<String, Object> prefill = service.walkToMini(ME, 78L);
        assertEquals(78L, prefill.get("trackDraftId"));
        assertEquals(1, ((List<?>) prefill.get("stops")).size());
        assertEquals(2, ((List<?>) prefill.get("routeGeometry")).size());
    }

    @Test
    void newMiniTemplateGetsRootLineageAndConvertsItsWalk() {
        MiniTemplateRequest r = MiniTemplateCompilerTest.bund();
        r.setTrackDraftId(78L);
        r.setAllowForks(false);
        when(lineageMapper.selectByTopicId(7002L)).thenReturn(null);
        when(lineageMapper.insertLineage(any())).thenReturn(1);
        CreatorTemplateLineage row = service.recordMiniTemplate(ME, 7002L, r);
        assertEquals(CreatorTemplateLineage.ORIGIN_WALK, row.getOrigin());
        assertEquals(Long.valueOf(7002L), row.getRootTopicId());
        assertEquals(Integer.valueOf(0), row.getDepth());
        assertEquals(Integer.valueOf(0), row.getAllowFork());
        assertEquals("EASY", row.getDifficulty());
        verify(trackDraftMapper).markWalkDraftConverted(78L, ME);
    }

    @Test
    void editsOnlyUpdateTogglesAndNeverTakeOverSomeoneElsesLineage() {
        CreatorTemplateLineage theirs = new CreatorTemplateLineage();
        theirs.setTopicId(7002L);
        theirs.setMemberId(OTHER);
        when(lineageMapper.selectByTopicId(7002L)).thenReturn(theirs);
        MiniTemplateRequest r = MiniTemplateCompilerTest.bund();
        assertThrows(ServiceException.class, () -> service.recordMiniTemplate(ME, 7002L, r));
        assertThrows(ServiceException.class, () -> service.requireOwnMini(ME, 7002L));
        assertThrows(ServiceException.class, () -> service.setAllowForks(ME, 7002L, false));
        verify(lineageMapper, never()).updateAllowFork(anyLong(), anyLong(), anyInt());
        verify(lineageMapper, never()).insertLineage(any());

        CreatorTemplateLineage mine = new CreatorTemplateLineage();
        mine.setTopicId(7003L);
        mine.setMemberId(ME);
        mine.setOrigin(CreatorTemplateLineage.ORIGIN_FORK);
        when(lineageMapper.selectByTopicId(7003L)).thenReturn(mine);
        CreatorTemplateLineage edited = service.recordMiniTemplate(ME, 7003L, r);
        assertEquals(CreatorTemplateLineage.ORIGIN_FORK, edited.getOrigin(), "编辑不改来源");
        verify(lineageMapper).updateAllowFork(7003L, ME, 1);
        verify(lineageMapper).updateDifficulty(eq(7003L), eq(ME), anyString());
        assertTrue(edited.allowsFork());
    }
}
