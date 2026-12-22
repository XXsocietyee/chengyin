package com.chengyinhub.business.collectible;

import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.CollectibleItem;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.CollectibleMapper;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 商家侧:归属(无 IDOR)、媒体所有权与类型、文本护栏、幂等创建、提审即对账上线、审核回调对账。 */
class CollectibleMerchantServiceTest {
    private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");
    private static final String USDZ_KEY = "upload/0123456789abcdef0123456789abcdef.usdz";

    private CollectibleMapper mapper;
    private AppMediaAssetMapper media;
    private CollectibleFeatureGate gate;
    private IWxContentSecurityService security;
    private CollectibleMerchantService service;
    private final MerchantAccessContext access = new MerchantAccessContext(11L, 5L, 11L, MerchantRoleCode.MERCHANT_OWNER);

    @BeforeEach
    void setUp() {
        mapper = mock(CollectibleMapper.class);
        media = mock(AppMediaAssetMapper.class);
        gate = mock(CollectibleFeatureGate.class);
        security = mock(IWxContentSecurityService.class);
        service = new CollectibleMerchantService(mapper, media, mock(AppMediaAssetService.class), gate);
        service.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        service.setTextSecurity(security, mock(IUmsMemberService.class));
        when(media.select(100L)).thenReturn(asset(100L, 11L, "MODEL3D", USDZ_KEY, "HOLD"));
        when(media.select(101L)).thenReturn(asset(101L, 11L, "IMAGE", "upload/0123456789abcdef0123456789abcdef.png", "APPROVED"));
    }

    private static Map<String, Object> asset(Long id, Long member, String type, String key, String state) {
        Map<String, Object> row = new HashMap<>();
        row.put("id", id);
        row.put("memberId", member);
        row.put("ownerType", "APP");
        row.put("mediaType", type);
        row.put("objectKey", key);
        row.put("reviewState", state);
        return row;
    }

    private static Map<String, Object> body() {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("requestId", "req-create-0001");
        b.put("name", "河畔铜壶");
        b.put("story", "老板从苏州河边的旧货摊淘来的手冲壶,每天第一壶都用它。");
        b.put("rarity", "COMMON");
        b.put("cityName", "上海");
        b.put("districtName", "静安");
        b.put("timeZone", "Asia/Shanghai");
        Map<String, Object> loc = new LinkedHashMap<>();
        loc.put("lat", 31.2442);
        loc.put("lng", 121.4651);
        loc.put("coordSystem", "GCJ02");
        loc.put("radiusM", 80);
        b.put("location", loc);
        b.put("modelAssetId", 100);
        b.put("thumbnailAssetId", 101);
        return b;
    }

    private static CollectibleItem item(Long id, Long merchant, String status, int version) {
        CollectibleItem i = new CollectibleItem();
        i.setId(id);
        i.setMerchantId(merchant);
        i.setStatus(status);
        i.setVersion(version);
        i.setRarity(CollectiblePolicy.COMMON);
        i.setTimeZone("Asia/Shanghai");
        i.setModelAssetId(100L);
        i.setThumbnailAssetId(101L);
        i.setLat(new BigDecimal("31.2400000"));
        i.setLng(new BigDecimal("121.4700000"));
        return i;
    }

    @Test
    void createStoresWgs84PointMediaFormatAndShopCodeForTheResolvedMerchantOnly() {
        doAnswer(inv -> { ((CollectibleItem) inv.getArgument(0)).setId(42L); return 1; }).when(mapper).insertItem(any());
        when(mapper.selectItem(42L)).thenReturn(item(42L, 5L, "DRAFT", 0));
        Map<String, Object> b = body();
        b.put("merchantId", 999);   // 请求体里的门店一律不认
        service.create(access, b);
        ArgumentCaptor<CollectibleItem> saved = ArgumentCaptor.forClass(CollectibleItem.class);
        verify(mapper).insertItem(saved.capture());
        CollectibleItem row = saved.getValue();
        assertEquals(5L, row.getMerchantId());
        assertEquals(11L, row.getCreatedByMemberId());
        assertEquals("USDZ", row.getModelFormat());
        assertEquals("WGS84", row.getCoordSystem());
        assertNotEquals(0, new BigDecimal("31.2442").compareTo(row.getLat()), "GCJ02 已在边界转成 WGS84");
        assertEquals(80, row.getRadiusM());
        assertEquals(6, row.getShopCode().length());
        assertEquals("req-create-0001", row.getRequestId());
    }

    @Test
    void createReplaysSameRequestIdWithoutSecondInsert() {
        when(mapper.selectByRequestId(5L, "req-create-0001")).thenReturn(item(42L, 5L, "DRAFT", 0));
        Map<String, Object> v = service.create(access, body());
        assertEquals(42L, v.get("itemId"));
        verify(mapper, never()).insertItem(any());
    }

    @Test
    void createRejectsSomeoneElsesUploadWrongTypeAndAiModels() {
        when(media.select(100L)).thenReturn(asset(100L, 77L, "MODEL3D", USDZ_KEY, "HOLD"));
        CollectibleException foreign = assertThrows(CollectibleException.class, () -> service.create(access, body()));
        assertEquals(403, foreign.getHttpCode());
        assertEquals(CollectibleException.MEDIA_INVALID, foreign.getErrorCode());

        when(media.select(100L)).thenReturn(asset(100L, 11L, "IMAGE", USDZ_KEY, "APPROVED"));
        assertEquals(422, assertThrows(CollectibleException.class, () -> service.create(access, body())).getHttpCode());

        Map<String, Object> ai = asset(100L, 11L, "MODEL3D", USDZ_KEY, "HOLD");
        ai.put("aiModel", "image-to-3d");
        when(media.select(100L)).thenReturn(ai);
        CollectibleException aiErr = assertThrows(CollectibleException.class, () -> service.create(access, body()));
        assertTrue(aiErr.getMessage().contains("AI"));
        verify(mapper, never()).insertItem(any());
    }

    @Test
    void createRejectsPromotionalStoryAndModerationRisk() {
        Map<String, Object> promo = body();
        promo.put("story", "凭此收藏品到店享 8 折优惠");
        assertEquals(CollectibleException.TEXT_REJECTED,
                assertThrows(CollectibleException.class, () -> service.create(access, promo)).getErrorCode());
        when(security.checkText(any(), any())).thenReturn("内容含违规信息");
        assertEquals(CollectibleException.TEXT_REJECTED,
                assertThrows(CollectibleException.class, () -> service.create(access, body())).getErrorCode());
        verify(mapper, never()).insertItem(any());
    }

    @Test
    void createRespectsActiveLimit() {
        when(mapper.countActiveByMerchant(5L)).thenReturn(CollectiblePolicy.MAX_ACTIVE_PER_MERCHANT);
        assertEquals(CollectibleException.LIMIT_REACHED,
                assertThrows(CollectibleException.class, () -> service.create(access, body())).getErrorCode());
    }

    @Test
    void otherMerchantsItemIsNotFoundForEveryWrite() {
        when(mapper.selectItemForUpdate(42L)).thenReturn(item(42L, 6L, "DRAFT", 0));
        when(mapper.selectItem(42L)).thenReturn(item(42L, 6L, "LIVE", 0));
        Map<String, Object> b = new HashMap<>(body());
        b.put("itemId", 42);
        b.put("version", 0);
        for (java.util.function.Supplier<Object> call : List.<java.util.function.Supplier<Object>>of(
                () -> service.update(access, b), () -> service.submit(access, b), () -> service.pause(access, b),
                () -> service.resume(access, b), () -> service.retire(access, b),
                () -> service.regenerateShopCode(access, b), () -> service.stats(access, 42L))) {
            CollectibleException e = assertThrows(CollectibleException.class, call::get);
            assertEquals(404, e.getHttpCode());
        }
        verify(mapper, never()).transition(anyLong(), any(), any(), any(), any(), any(), any());
        verify(mapper, never()).updateDraft(any());
    }

    @Test
    void submitGoesLiveAtOnceWhenBothMediaAreAlreadyApproved() {
        when(media.select(100L)).thenReturn(asset(100L, 11L, "MODEL3D", USDZ_KEY, "APPROVED"));
        CollectibleItem draft = item(42L, 5L, "DRAFT", 3);
        CollectibleItem reviewing = item(42L, 5L, "REVIEW", 4);
        when(mapper.selectItemForUpdate(42L)).thenReturn(draft, reviewing);
        when(mapper.transition(eq(42L), any(), any(), any(), anyInt(), any(), any())).thenReturn(1);
        when(mapper.selectItem(42L)).thenReturn(item(42L, 5L, "LIVE", 5));
        Map<String, Object> b = Map.of("itemId", 42, "version", 3);
        Map<String, Object> v = service.submit(access, b);
        assertEquals("LIVE", v.get("status"));
        verify(mapper).transition(eq(42L), eq(5L), eq("DRAFT"), eq("REVIEW"), eq(3), isNull(), any());
        verify(mapper).transition(eq(42L), isNull(), eq("REVIEW"), eq("LIVE"), eq(4), isNull(), any());
    }

    @Test
    void submitRefusesAThumbnailThatCannotBeTransparentAndChangesNothing() {
        when(media.select(101L)).thenReturn(asset(101L, 11L, "IMAGE", "upload/0123456789abcdef0123456789abcdef.jpg", "APPROVED"));
        when(mapper.selectItemForUpdate(42L)).thenReturn(item(42L, 5L, "DRAFT", 3));
        CollectibleException refused = assertThrows(CollectibleException.class,
                () -> service.submit(access, Map.of("itemId", 42, "version", 3)));
        assertEquals(422, refused.getHttpCode());
        assertEquals("COLLECTIBLE_THUMBNAIL_NOT_PNG", refused.getErrorCode());
        verify(mapper, never()).transition(eq(42L), any(), any(), any(), anyInt(), any(), any());
    }

    @Test
    void submitStaysInReviewWhileModelIsHeldAndRejectsStaleVersion() {
        CollectibleItem draft = item(42L, 5L, "DRAFT", 3);
        when(mapper.selectItemForUpdate(42L)).thenReturn(draft, item(42L, 5L, "REVIEW", 4));
        when(mapper.transition(eq(42L), any(), any(), any(), anyInt(), any(), any())).thenReturn(1);
        Map<String, Object> v = service.submit(access, Map.of("itemId", 42, "version", 3));
        assertEquals("REVIEW", v.get("status"));
        verify(mapper, never()).transition(eq(42L), isNull(), eq("REVIEW"), eq("LIVE"), anyInt(), any(), any());

        when(mapper.selectItemForUpdate(42L)).thenReturn(item(42L, 5L, "DRAFT", 9));
        assertEquals(CollectibleException.VERSION_CONFLICT, assertThrows(CollectibleException.class,
                () -> service.submit(access, Map.of("itemId", 42, "version", 3))).getErrorCode());
    }

    @Test
    void reviewCallbackDoesNothingWhileFlagIsOff() {
        when(gate.enabled()).thenReturn(false);
        assertEquals(0, service.reconcileByAsset(100L));
        verifyNoInteractions(mapper);
    }

    @Test
    void reviewCallbackRejectsReviewingItemAndTakesDownLiveItemWhenMediaIsRejected() {
        when(gate.enabled()).thenReturn(true);
        Map<String, Object> rejected = asset(100L, 11L, "MODEL3D", USDZ_KEY, "REJECTED");
        rejected.put("reviewReason", "模型含品牌标识");
        when(media.select(100L)).thenReturn(rejected);
        when(mapper.selectAffectedByAsset(100L)).thenReturn(List.of(item(42L, 5L, "REVIEW", 1), item(43L, 5L, "LIVE", 2)));
        when(mapper.selectItemForUpdate(42L)).thenReturn(item(42L, 5L, "REVIEW", 1));
        when(mapper.selectItemForUpdate(43L)).thenReturn(item(43L, 5L, "LIVE", 2));
        when(mapper.transition(anyLong(), isNull(), any(), eq("REJECTED"), anyInt(), any(), any())).thenReturn(1);
        when(mapper.selectItem(42L)).thenReturn(item(42L, 5L, "REJECTED", 2));
        when(mapper.selectItem(43L)).thenReturn(item(43L, 5L, "REJECTED", 3));
        assertEquals(2, service.reconcileByAsset(100L));
        verify(mapper).transition(eq(42L), isNull(), eq("REVIEW"), eq("REJECTED"), eq(1), eq("模型含品牌标识"), any());
        verify(mapper).transition(eq(43L), isNull(), eq("LIVE"), eq("REJECTED"), eq(2), eq("模型含品牌标识"), any());
    }

    /** 上传文件的店员注销后:收藏品暂停且缺文件,可以修改补上文件(回到草稿),但不能直接恢复上线。 */
    @Test
    void pausedItemWhoseFilesWereReleasedCanBeEditedButNotResumed() {
        CollectibleItem released = item(42L, 5L, "PAUSED", 7);
        released.setModelAssetId(null);
        released.setThumbnailAssetId(null);
        when(mapper.selectItemForUpdate(42L)).thenReturn(released);
        CollectibleException resume = assertThrows(CollectibleException.class,
                () -> service.resume(access, Map.of("itemId", 42, "version", 7)));
        assertEquals(CollectibleException.MEDIA_INVALID, resume.getErrorCode());
        verify(mapper, never()).transition(anyLong(), any(), any(), any(), any(), any(), any());

        when(mapper.updateDraft(any())).thenReturn(1);
        when(mapper.selectItem(42L)).thenReturn(item(42L, 5L, "DRAFT", 8));
        Map<String, Object> b = new HashMap<>(body());
        b.put("itemId", 42);
        b.put("version", 7);
        assertEquals("DRAFT", service.update(access, b).get("status"));

        CollectibleItem pausedWithFiles = item(42L, 5L, "PAUSED", 7);
        when(mapper.selectItemForUpdate(42L)).thenReturn(pausedWithFiles);
        assertEquals(CollectibleException.STATE_CONFLICT,
                assertThrows(CollectibleException.class, () -> service.update(access, b)).getErrorCode(),
                "文件还在的暂停收藏品照旧不能改");
    }

    @Test
    void hiddenVariantMustHangOnOwnLiveBaseItem() {
        Map<String, Object> b = body();
        b.put("rarity", "HIDDEN");
        b.put("hiddenRule", Map.of("type", "TIME_OF_DAY", "fromMinute", 1200, "toMinute", 1440));
        b.put("hiddenHint", "有人在晚上 8 点以后见过它");
        b.put("variantOfItemId", 7);
        when(mapper.selectItem(7L)).thenReturn(item(7L, 6L, "LIVE", 0));
        assertThrows(CollectibleException.class, () -> service.create(access, b), "别家的常驻款不能挂");
        verify(mapper, never()).insertItem(any());
    }
}
