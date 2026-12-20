package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.dto.GameActorContext;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.GameSessionRuntimeMapper;
import com.chengyinhub.business.mapper.PlayerRunSessionMapper;
import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.service.GameSessionException;
import com.chengyinhub.business.service.IChapterMerchantNodeService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.IPlayCheckinCodeService;
import com.chengyinhub.business.service.IPlayerWxacodeService;
import com.chengyinhub.business.service.IQrcodeService;
import com.chengyinhub.business.service.impl.AdvancedGameRuntimeServiceImpl;
import com.chengyinhub.business.service.impl.GameSessionRuntimeServiceImpl;
import com.chengyinhub.business.service.impl.PlayCheckinCodeServiceImpl;
import com.chengyinhub.business.service.impl.TopicRouteRuntimeServiceImpl;
import com.chengyinhub.business.service.support.PlayNodeAccessService;
import com.chengyinhub.business.service.support.StudioProjectionGuard;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.service.play.PlayBasicCommandApplication;
import com.chengyinhub.web.service.play.PlayBasicIntentApplication;
import com.chengyinhub.web.service.play.PlayCommandErrorContract;
import com.chengyinhub.web.service.play.PlayContentManifestApplication;
import com.chengyinhub.web.service.play.PlayEntryApplication;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

class StudioProjectionPlayGuardTest {
    private final StudioCmsProjectionMapper ids = mock(StudioCmsProjectionMapper.class);
    private final ICmsActivityService activities = mock(ICmsActivityService.class);
    private final ICmsTopicNodeService nodes = mock(ICmsTopicNodeService.class);
    private final CmsActivity projected = new CmsActivity();
    private final CmsTopicNode node = new CmsTopicNode();

    private <T> T guarded(T service) {
        setField(service, "studioProjectionGuard", new StudioProjectionGuard(ids));
        return service;
    }

    @BeforeEach void setup() {
        projected.setId(22L);
        projected.setTopicId(11L);
        projected.setStatus(1L); // even incorrect CMS promotion cannot turn this into a playable activity
        node.setId(33L);
        node.setTopicId(11L);
        node.setName("隐藏场次");
        node.setCheckinCode("local-test-code");
        when(activities.selectCmsActivityById(22L)).thenReturn(projected);
        when(nodes.selectCmsTopicNodeById(33L)).thenReturn(node);
        when(ids.existsForPlay(eq(11L), any(), any())).thenReturn(true);
        when(ids.existsForPlay(any(), eq(22L), any())).thenReturn(true);
        when(ids.existsForPlay(any(), any(), eq(33L))).thenReturn(true);
    }

    @Test void personalAndActivityEntryStopBeforeOpeningRouteOrReadingRegistration() {
        var entry = guarded(new PlayEntryApplication());
        setField(entry, "cmsActivityService", activities);
        assertEquals(500, entry.nodes(7L, 22L, 999L).get("code"));
        assertEquals(500, entry.nodes(7L, null, 11L).get("code"));
        var manifest = guarded(new PlayContentManifestApplication());
        setField(manifest, "cmsActivityService", activities);
        assertEquals(500, manifest.manifest(7L, 22L, 11L, null).get("code"));
        assertEquals(500, manifest.manifest(7L, null, 11L, null).get("code"));
        var access = guarded(new PlayNodeAccessService(activities, null, null, nodes, null, null,
                null, null, null, null, null));
        var scope = new PlayNodeAccessService.NodeScope(33L, 11L, 1L, 1L, 1L, null);
        assertEquals(403, access.resolveContext(7L, "22", null, scope).failure().originalAjaxCode());
        assertEquals(403, access.resolveContext(7L, "0", "11", scope).failure().originalAjaxCode());
    }

    @Test void routeAdvancedAndSharedGameRejectProjectionEvenWithOrdinaryStatus() {
        var route = guarded(new TopicRouteRuntimeServiceImpl(null, null, null, null, null, null));
        assertThrows(IllegalArgumentException.class, () -> route.state(7L, 11L, 0L));
        var advanced = guarded(new AdvancedGameRuntimeServiceImpl());
        assertThrows(IllegalArgumentException.class, () -> advanced.start(7L, 0L, 99L, 33L, null));
        var shared = guarded(new GameSessionRuntimeServiceImpl());
        var mapper = mock(CmsActivityMapper.class);
        when(mapper.selectCmsActivityById(22L)).thenReturn(projected);
        setField(shared, "activityMapper", mapper);
        var denied = assertThrows(GameSessionException.class, () -> shared.view(GameActorContext.player(7L), 22L));
        assertEquals("GAME_ACTIVITY_UNAVAILABLE", denied.getErrorCode());
    }

    @Test void intendedAndWrongStationScansDoNotRevealOrConsumeAnything() {
        var intents = guarded(new PlayBasicIntentApplication());
        setField(intents, "cmsTopicNodeService", nodes);
        var context = intents.basicActionContext(7L, "0", "11", "33");
        assertEquals(PlayCommandErrorContract.INTENT_SCOPE_DENIED, context.get("errorCode"));
        var code = mock(IPlayCheckinCodeService.class);
        when(code.inspect("other")).thenReturn(IPlayCheckinCodeService.ConsumeResult.ok(33L));
        var app = guarded(new PlayBasicCommandApplication());
        setField(app, "cmsTopicNodeService", nodes);
        setField(app, "playCheckinCodeService", code);
        var wrong = app.checkinOnce(7L, "0", "other", "98", null, null, null, "55", null, null, null);
        assertEquals(PlayCommandErrorContract.SCAN_CODE_INVALID, wrong.get("errorCode"));
        assertFalse(wrong.toString().contains(node.getName()));
        when(code.inspect("static")).thenReturn(IPlayCheckinCodeService.ConsumeResult.invalid());
        when(nodes.selectCmsTopicNodeList(any())).thenReturn(List.of(node));
        var printed = app.checkinOnce(7L, "0", "static", "98", null, null, null, "55", null, null, null);
        assertEquals(PlayCommandErrorContract.SCAN_CODE_INVALID, printed.get("errorCode"));
        assertFalse(printed.toString().contains(node.getName()));
        verify(code, never()).consume(any());
    }

    @Test void posterAndAlternateLiveCodeIssuerAreBlockedBeforeQrOrCacheWrites() {
        var rights = mock(IMerchantAccessService.class);
        when(rights.require(7L, MerchantPermission.BASIC_READ)).thenReturn(
                new MerchantAccessContext(7L, 5L, 14L, MerchantRoleCode.MERCHANT_MANAGER));
        var merchant = mock(IChapterMerchantNodeService.class);
        when(merchant.posterCodeNode(14L, 33L)).thenReturn(node)
                .thenThrow(new IllegalStateException("无权操作"));
        var poster = guarded(new ApiChapterMerchantNodeController() {
            @Override public Long getAppUserId() { return 7L; }
        });
        var scenes = mock(IPlayerWxacodeService.class);
        setField(poster, "merchantAccessService", rights);
        setField(poster, "chapterMerchantNodeService", merchant);
        setField(poster, "playerWxacodeService", scenes);
        assertEquals(403, poster.posterCode(33L).get("code"));
        var sessions = mock(GameSessionRuntimeMapper.class);
        when(sessions.countMerchantOperableStation(14L, 33L)).thenReturn(1);
        var redis = mock(RedisCache.class);
        var qr = mock(IQrcodeService.class);
        var live = guarded(new PlayCheckinCodeServiceImpl(merchant, nodes, sessions, redis, qr, null));
        assertThrows(ServiceException.class, () -> live.issue(14L, 33L));
        verifyNoInteractions(redis, qr, scenes);
    }

    @Test void pauseUsesActualActivityAndAllowsUnrelatedNumericIds() {
        var run = guarded(new ApiPlayRunSessionController() {
            @Override Long uid() { return 7L; }
            @Override long serverNowMillis() { return 9000L; }
        });
        var store = mock(PlayerRunSessionMapper.class);
        setField(run, "runSessionMapper", store);
        setField(run, "cmsActivityService", activities);
        assertEquals(500, run.save(22L, 999L, 10, 5L).get("code"));
        assertEquals(500, run.save(null, 11L, 10, 5L).get("code"));
        verifyNoInteractions(store);
        assertEquals(200, run.save(null, 22L, 10, 5L).get("code"));
        verify(store).upsertPaused(7L, 0L, 22L, 10, 9000L);
    }
}
