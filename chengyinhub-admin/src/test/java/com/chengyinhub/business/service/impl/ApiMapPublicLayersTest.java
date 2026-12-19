package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.vo.MapStoreLayerVO;
import com.chengyinhub.business.mapper.ApiMapMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 map-public-layers:请求体与 iOS MapPublicLayerAdapter 同一校验,store 图层字段对齐其 accept()。 */
class ApiMapPublicLayersTest {

    private final ApiMapMapper mapper = mock(ApiMapMapper.class);

    private ApiMapServiceImpl service(String flag) {
        ApiMapServiceImpl s = new ApiMapServiceImpl();
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey(ApiMapServiceImpl.PUBLIC_LAYERS_FLAG_KEY)).thenReturn(flag);
        ReflectionTestUtils.setField(s, "apiMapMapper", mapper);
        ReflectionTestUtils.setField(s, "configService", config);
        return s;
    }

    private static Map<String, Object> body(int limit, String... layers) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("datum", "GCJ-02");
        b.put("minLat", 31.2);
        b.put("maxLat", 31.24);
        b.put("minLng", 121.45);
        b.put("maxLng", 121.49);
        b.put("limit", limit);
        b.put("layers", Arrays.asList(layers));
        return b;
    }

    private static MapStoreLayerVO store(long id, int business) {
        MapStoreLayerVO v = new MapStoreLayerVO();
        v.setId(id);
        v.setName(" 城瘾咖啡 ");
        v.setLat(new BigDecimal("31.2200000"));
        v.setLng(new BigDecimal("121.4712300"));
        v.setBusinessStatus(business);
        v.setVisibilityVersion("2026-12-19T10:00:00");
        v.setAddress("某路 1 号");
        return v;
    }

    @Test
    void flagDefaultsOff() {
        assertFalse(service(null).publicLayersEnabled());
        assertTrue(service("true").publicLayersEnabled());
    }

    @Test
    @SuppressWarnings("unchecked")
    void storeLayerItemsCarryVersionStateAndNavigateOnly() {
        List<MapStoreLayerVO> rows = new ArrayList<>(Arrays.asList(store(3, 1), store(8, 0)));
        when(mapper.selectPublicStoresInBox(any(), any(), any(), any(), eq(0L), eq(11))).thenReturn(rows);

        Map<String, Object> data = service("true").publicLayers(body(10, "store"));

        assertEquals("GCJ-02", data.get("datum"));
        assertEquals(false, data.get("aggregatedQueryEnabled"));
        assertNull(data.get("nextCursor"));
        List<Map<String, Object>> layers = (List<Map<String, Object>>) data.get("layers");
        assertEquals(1, layers.size());
        Map<String, Object> layer = layers.get(0);
        assertEquals("store", layer.get("sourceType"));
        assertEquals("OK", layer.get("status"));
        assertEquals(true, ((Map<String, Object>) layer.get("capabilities")).get("read"));
        List<Map<String, Object>> items = (List<Map<String, Object>>) layer.get("items");
        assertEquals(2, items.size());
        Map<String, Object> open = items.get(0);
        assertEquals(3L, open.get("sourceId"));
        assertEquals("城瘾咖啡", open.get("name"));
        assertEquals("31.22", open.get("latitude"));
        assertEquals("121.47123", open.get("longitude"));
        assertEquals("2026-12-19T10:00:00", open.get("visibilityVersion"));
        assertEquals("open", open.get("visualState"));
        assertEquals(Arrays.asList("navigate"), open.get("actions"));
        assertEquals("closed", items.get(1).get("visualState"));
        assertFalse(open.containsKey("phone"), "不出电话");
    }

    @Test
    @SuppressWarnings("unchecked")
    void fullPageEmitsStoreCursorAndCursorResumesAfterIt() {
        List<MapStoreLayerVO> rows = new ArrayList<>(Arrays.asList(store(3, 1), store(4, 1), store(9, 1)));
        when(mapper.selectPublicStoresInBox(any(), any(), any(), any(), eq(0L), eq(3))).thenReturn(rows);
        Map<String, Object> first = service("true").publicLayers(body(2, "store"));
        assertEquals("store:4", first.get("nextCursor"));
        List<Map<String, Object>> layers = (List<Map<String, Object>>) first.get("layers");
        assertEquals(2, ((List<?>) layers.get(0).get("items")).size());

        Map<String, Object> next = body(2, "store");
        next.put("cursor", "store:4");
        when(mapper.selectPublicStoresInBox(any(), any(), any(), any(), eq(4L), eq(3))).thenReturn(new ArrayList<>());
        assertNull(service("true").publicLayers(next).get("nextCursor"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void unservedSourcesAreHonestlyUnavailable() {
        when(mapper.selectPublicStoresInBox(any(), any(), any(), any(), anyLong(), anyInt())).thenReturn(new ArrayList<>());
        Map<String, Object> data = service("true").publicLayers(body(10, "roam_poi", "store", "theme"));
        List<Map<String, Object>> layers = (List<Map<String, Object>>) data.get("layers");
        assertEquals(Arrays.asList("roam_poi", "store", "theme"),
                Arrays.asList(layers.get(0).get("sourceType"), layers.get(1).get("sourceType"), layers.get(2).get("sourceType")));
        assertEquals("UNAVAILABLE", layers.get(0).get("status"));
        assertEquals("VISIBILITY_VERSION_ABSENT", layers.get(0).get("reason"));
        assertTrue(((List<?>) layers.get(0).get("items")).isEmpty());
        assertEquals("OK", layers.get(1).get("status"));
        assertEquals("UNAVAILABLE", layers.get(2).get("status"));
        assertEquals(false, ((Map<String, Object>) layers.get(2).get("capabilities")).get("read"));
    }

    @Test
    void rejectsBodiesIosWouldNeverSend() {
        ApiMapServiceImpl s = service("true");
        Map<String, Object> wrongDatum = body(10, "store");
        wrongDatum.put("datum", "WGS-84");
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(wrongDatum));
        Map<String, Object> tooBig = body(10, "store");
        tooBig.put("maxLat", 33.0);
        tooBig.put("maxLng", 123.0);
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(tooBig));
        Map<String, Object> inverted = body(10, "store");
        inverted.put("minLat", 32.0);
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(inverted));
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(body(0, "store")));
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(body(51, "store")));
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(body(10, "store", "store")));
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(body(10, "hotel")));
        Map<String, Object> extra = body(10, "store");
        extra.put("memberId", 1);
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(extra));
        Map<String, Object> badCursor = body(10, "store");
        badCursor.put("cursor", "store:0");
        assertThrows(IllegalArgumentException.class, () -> s.publicLayers(badCursor));
        verify(mapper, never()).selectPublicStoresInBox(any(), any(), any(), any(), anyLong(), anyInt());
    }

    @Test
    void coordinateTextIsCanonical() {
        assertEquals("31", ApiMapServiceImpl.plain(new BigDecimal("31.0000000")));
        assertEquals("-0.5", ApiMapServiceImpl.plain(new BigDecimal("-0.5000000")));
        assertEquals("121.1234567", ApiMapServiceImpl.plain(new BigDecimal("121.1234567")));
    }
}
