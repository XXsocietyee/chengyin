package com.chengyinhub.business.collectible;

import com.chengyinhub.business.domain.CollectibleFind;
import com.chengyinhub.business.domain.CollectibleItem;
import com.chengyinhub.business.mapper.CollectibleMapper;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.support.TransactionOperations;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 玩家侧:到店凭证(店码 / 定位)、每人每件一次、位置单独同意、隐藏款保密、删除只删自己的。 */
class CollectiblePlayerServiceTest {
    private static final Instant NOW = Instant.parse("2026-12-18T12:30:00Z"); // 上海 20:30 周五
    private CollectibleMapper mapper;
    private AppMediaAssetService media;
    private CollectiblePlayerService service;

    @BeforeEach
    void setUp() {
        mapper = mock(CollectibleMapper.class);
        media = mock(AppMediaAssetService.class);
        when(media.approvedUrl(anyLong())).thenAnswer(inv -> "https://oss.example/signed/" + inv.getArgument(0));
        service = new CollectiblePlayerService(mapper, media, TransactionOperations.withoutTransaction());
        service.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        doAnswer(inv -> { ((CollectibleFind) inv.getArgument(0)).setId(900L); return 1; }).when(mapper).insertFind(any());
        when(mapper.bumpCollectorSeq(42L, 22)).thenReturn(1);
    }

    private static CollectibleItem live(String rarity) {
        CollectibleItem i = new CollectibleItem();
        i.setId(42L);
        i.setMerchantId(5L);
        i.setMerchantName("河畔咖啡");
        i.setName("河畔铜壶");
        i.setStory("每天第一壶都用它。");
        i.setRarity(rarity);
        i.setStatus(CollectiblePolicy.LIVE);
        i.setTimeZone("Asia/Shanghai");
        i.setLat(new BigDecimal("31.2400000"));
        i.setLng(new BigDecimal("121.4700000"));
        i.setRadiusM(100);
        i.setShopCode("AB3C9D");
        i.setCollectorSeq(22);
        i.setModelAssetId(100L);
        i.setModelFormat("USDZ");
        i.setThumbnailAssetId(101L);
        return i;
    }

    private static Map<String, Object> body(Object... kv) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("itemId", 42);
        for (int i = 0; i < kv.length; i += 2) b.put((String) kv[i], kv[i + 1]);
        return b;
    }

    private static Map<String, Object> loc(double lat, double lng, double accuracy) {
        Map<String, Object> l = new LinkedHashMap<>();
        l.put("lat", lat);
        l.put("lng", lng);
        l.put("accuracyM", accuracy);
        l.put("coordSystem", "WGS84");
        return l;
    }

    @Test
    void shopCodeCollectsWithNextCollectorNumberAndNoLocation() {
        when(mapper.selectPublicItem(42L, 7L)).thenReturn(live(CollectiblePolicy.COMMON));
        when(mapper.selectItemForUpdate(42L)).thenReturn(live(CollectiblePolicy.COMMON));
        Map<String, Object> out = service.collect(7L, body("shopCode", "ab3-c9d", "recordLocation", true, "requestId", "req-collect-01"));
        assertEquals(false, out.get("already"));
        assertEquals(23, out.get("collectorNo"));
        assertEquals("SHOP_CODE", out.get("proof"));
        assertEquals(false, out.get("locationRecorded"), "只给店码没有定位,就没有地点可记");
        ArgumentCaptor<CollectibleFind> find = ArgumentCaptor.forClass(CollectibleFind.class);
        verify(mapper).insertFind(find.capture());
        assertEquals(7L, find.getValue().getMemberId());
        assertEquals(5L, find.getValue().getMerchantId());
        assertEquals(0, find.getValue().getLocationConsent());
        assertNull(find.getValue().getFoundLat());
        assertEquals("2026-12-18T12:30", find.getValue().getFoundAtUtc().toString());
    }

    @Test
    void geofenceStoresWgs84OnlyWithSeparateConsent() {
        when(mapper.selectPublicItem(org.mockito.ArgumentMatchers.eq(42L), any())).thenReturn(live(CollectiblePolicy.COMMON));
        when(mapper.selectItemForUpdate(42L)).thenReturn(live(CollectiblePolicy.COMMON));
        service.collect(7L, body("location", loc(31.2405, 121.47, 15), "recordLocation", false));
        ArgumentCaptor<CollectibleFind> find = ArgumentCaptor.forClass(CollectibleFind.class);
        verify(mapper).insertFind(find.capture());
        assertEquals("GEOFENCE", find.getValue().getProof());
        assertNull(find.getValue().getFoundLat(), "没同意就只做到店判断,不落坐标");

        when(mapper.bumpCollectorSeq(42L, 22)).thenReturn(1);
        CollectiblePlayerService again = new CollectiblePlayerService(mapper, media, TransactionOperations.withoutTransaction());
        again.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        again.collect(8L, body("location", loc(31.2405, 121.47, 15), "recordLocation", true));
        verify(mapper, org.mockito.Mockito.times(2)).insertFind(find.capture());
        CollectibleFind consented = find.getAllValues().get(find.getAllValues().size() - 1);
        assertEquals(1, consented.getLocationConsent());
        assertEquals("WGS84", consented.getCoordSystem());
        assertEquals(0, new BigDecimal("31.2405000").compareTo(consented.getFoundLat()));
    }

    @Test
    void outsideTheShopOrWrongCodeIsRejectedWithoutWrites() {
        when(mapper.selectPublicItem(42L, 7L)).thenReturn(live(CollectiblePolicy.COMMON));
        CollectibleException far = assertThrows(CollectibleException.class,
                () -> service.collect(7L, body("location", loc(31.26, 121.47, 10))));
        assertEquals(CollectibleException.NOT_AT_SHOP, far.getErrorCode());
        CollectibleException code = assertThrows(CollectibleException.class,
                () -> service.collect(7L, body("shopCode", "ZZZZZZ")));
        assertEquals(403, code.getHttpCode());
        CollectibleException fuzzy = assertThrows(CollectibleException.class,
                () -> service.collect(7L, body("location", loc(31.2405, 121.47, 800))));
        assertEquals(CollectibleException.LOCATION_UNKNOWN, fuzzy.getErrorCode());
        assertEquals(400, assertThrows(CollectibleException.class, () -> service.collect(7L, body())).getHttpCode());
        verify(mapper, never()).insertFind(any());
        verify(mapper, never()).bumpCollectorSeq(anyLong(), any());
    }

    @Test
    void secondCollectReturnsTheOriginalRecord() {
        CollectibleItem mine = live(CollectiblePolicy.COMMON);
        mine.setFindId(900L);
        mine.setCollectorNo(3);
        when(mapper.selectPublicItem(42L, 7L)).thenReturn(mine);
        CollectibleFind f = new CollectibleFind();
        f.setId(900L);
        f.setCollectorNo(3);
        when(mapper.selectFind(7L, 42L)).thenReturn(f);
        Map<String, Object> out = service.collect(7L, body("shopCode", "AB3C9D"));
        assertEquals(true, out.get("already"));
        assertEquals(3, out.get("collectorNo"));
        verify(mapper, never()).insertFind(any());
    }

    @Test
    void hiddenVariantIsSecretUntilItsConditionHolds() {
        CollectibleItem hidden = live(CollectiblePolicy.HIDDEN);
        hidden.setHiddenRuleJson("{\"type\":\"WEEKDAY\",\"days\":[6]}");
        hidden.setHiddenHint("周六才出现");
        hidden.setMerchantAddress("静安区南苏州路 1247 号");
        hidden.setDistrictName("静安");
        when(mapper.selectPublicItem(42L, 7L)).thenReturn(hidden);
        CollectibleException e = assertThrows(CollectibleException.class, () -> service.collect(7L, body("shopCode", "AB3C9D")));
        assertEquals(409, e.getHttpCode());
        assertEquals(CollectiblePolicy.HIDDEN_NOT_NOW, e.getData().get("availability"));

        when(mapper.selectShopItems(5L, 7L)).thenReturn(List.of(hidden));
        @SuppressWarnings("unchecked")
        Map<String, Object> view = ((List<Map<String, Object>>) service.shop(7L, 5L).get("items")).get(0);
        assertEquals(true, view.get("locked"));
        assertNull(view.get("name"));
        assertNull(view.get("thumbnailUrl"));
        assertNull(((Map<?, ?>) view.get("model")).get("url"), "没出现的隐藏款不给模型地址");
        assertEquals("周六才出现", view.get("hint"));
        Map<?, ?> hiddenPlace = (Map<?, ?>) view.get("place");
        for (String secret : List.of("merchantId", "merchantName", "address", "lat", "lng")) {
            assertNull(hiddenPlace.get(secret), "没出现的隐藏款不能带出藏的地方: " + secret);
        }
        assertEquals("静安", hiddenPlace.get("districtName"), "区可以给,收藏册要用");
        assertEquals(false, view.get("tradable"));

        hidden.setHiddenRuleJson("{\"type\":\"WEEKDAY\",\"days\":[5]}");
        @SuppressWarnings("unchecked")
        Map<String, Object> shown = ((List<Map<String, Object>>) service.shop(7L, 5L).get("items")).get(0);
        assertEquals("河畔铜壶", shown.get("name"));
        assertEquals("https://oss.example/signed/100", ((Map<?, ?>) shown.get("model")).get("url"));
        assertEquals("河畔咖啡", ((Map<?, ?>) shown.get("place")).get("merchantName"));
        assertEquals(new BigDecimal("31.2400000"), ((Map<?, ?>) shown.get("place")).get("lat"));
    }

    @Test
    void endedLimitedItemCannotBeCollected() {
        CollectibleItem limited = live(CollectiblePolicy.LIMITED);
        limited.setWindowStartUtc(java.time.LocalDateTime.parse("2026-12-01T00:00:00"));
        limited.setWindowEndUtc(java.time.LocalDateTime.parse("2026-12-15T00:00:00"));
        when(mapper.selectPublicItem(42L, 7L)).thenReturn(limited);
        CollectibleException e = assertThrows(CollectibleException.class, () -> service.collect(7L, body("shopCode", "AB3C9D")));
        assertEquals(CollectiblePolicy.ENDED, e.getData().get("availability"));
    }

    @Test
    void deleteAndClearOnlyTouchTheCallersRows() {
        when(mapper.deleteFind(900L, 7L)).thenReturn(1);
        assertEquals(true, service.deleteFind(7L, Map.of("findId", 900)).get("deleted"));
        assertEquals(404, assertThrows(CollectibleException.class,
                () -> service.deleteFind(8L, Map.of("findId", 900))).getHttpCode(), "别人的记录 = 不存在");
        when(mapper.clearFindLocations(7L)).thenReturn(4);
        assertEquals(4, service.clearLocations(7L).get("cleared"));
        assertEquals(401, assertThrows(CollectibleException.class, () -> service.clearLocations(null)).getHttpCode());
    }

    @Test
    void collectionGivesSilhouettesAndDistrictCounts() {
        CollectibleItem found = live(CollectiblePolicy.COMMON);
        found.setDistrictName("静安");
        found.setFindId(900L);
        found.setCollectorNo(23);
        found.setFoundAtUtc(java.time.LocalDateTime.parse("2026-12-18T07:42:00"));
        CollectibleItem other = live(CollectiblePolicy.COMMON);
        other.setId(43L);
        other.setDistrictName("黄浦");
        when(mapper.selectCities(7L)).thenReturn(List.of(Map.of("cityName", "上海", "liveCount", 2, "foundCount", 1)));
        when(mapper.selectCityCollection(7L, "上海", null)).thenReturn(List.of(found, other));
        Map<String, Object> all = service.collection(7L, null, null);
        assertEquals("上海", all.get("cityName"));
        assertEquals(2, all.get("total"));
        assertEquals(1, all.get("found"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) all.get("items");
        assertEquals(false, items.get(0).get("silhouette"));
        assertEquals(true, items.get(1).get("silhouette"));
        assertNull(((Map<?, ?>) items.get(1).get("model")).get("url"), "收藏册不下发模型");
        assertTrue(((List<?>) all.get("districts")).size() == 2);
        Map<String, Object> jingan = service.collection(7L, "上海", "静安");
        assertEquals(1, jingan.get("total"));
    }
}
