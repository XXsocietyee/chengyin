package com.chengyinhub.business.service.passport;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.PassportSet;
import com.chengyinhub.business.domain.PassportSetStation;
import com.chengyinhub.business.domain.PassportStamp;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.PassportMapper;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 护照盖章 / 彩色版的业务闸:围栏、站牌码、隐藏款、幂等、集齐徽章、商家归属。 */
class PassportServiceTest {
    static final String SECRET = "unit-test-secret";
    static final long MEMBER = 9L;
    static final double LAT = 31.2272;
    static final double LNG = 121.4921;
    static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z"); // 上海 20:00

    PassportMapper mapper;
    PassportFeatureGate gate;
    IMerchantAccessService access;
    BusinessAuditEventMapper audit;
    PassportService service;
    PassportSet set;
    List<PassportSetStation> stations;
    List<PassportStamp> owned;

    static PassportSetStation station(long id, boolean hidden, Long merchantId) {
        PassportSetStation st = new PassportSetStation();
        st.setId(id);
        st.setSetId(11L);
        st.setStationCode("s" + id);
        st.setName("站" + id);
        st.setGlyph("园");
        st.setLat(BigDecimal.valueOf(LAT));
        st.setLng(BigDecimal.valueOf(LNG));
        st.setCoordSystem("WGS84");
        st.setRadiusM(50);
        st.setPlateCodeSha256(PassportCodes.sha256Hex("CODE-" + id));
        st.setHidden(hidden ? 1 : 0);
        st.setMerchantId(merchantId);
        return st;
    }

    static PassportStamp stamp(long stationId, String variant) {
        PassportStamp s = new PassportStamp();
        s.setId(1000 + stationId);
        s.setMemberId(MEMBER);
        s.setSetId(11L);
        s.setStationId(stationId);
        s.setVariant(variant);
        s.setEarnedAtUtc(LocalDateTime.of(2026, 12, 10, 7, 42));
        return s;
    }

    @BeforeEach
    void setUp() {
        mapper = mock(PassportMapper.class);
        gate = mock(PassportFeatureGate.class);
        access = mock(IMerchantAccessService.class);
        audit = mock(BusinessAuditEventMapper.class);
        service = new PassportService(mapper, gate, access, audit, SECRET);
        service.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        set = new PassportSet();
        set.setId(11L);
        set.setSetCode("sh-winter-old-2026");
        set.setName("冬季·老城");
        set.setStatus("LIVE");
        set.setTimeZone("Asia/Shanghai");
        set.setStartsAtUtc(LocalDateTime.of(2026, 11, 30, 16, 0));
        set.setEndsAtUtc(LocalDateTime.of(2027, 2, 28, 16, 0));
        stations = new ArrayList<>(List.of(station(101, false, 7L), station(102, false, null), station(113, true, null)));
        owned = new ArrayList<>();
        when(mapper.selectSetById(11L)).thenReturn(set);
        for (PassportSetStation st : stations) when(mapper.selectStationById(st.getId())).thenReturn(st);
        when(mapper.selectStationsBySet(11L)).thenReturn(stations);
        when(mapper.selectMemberStampsInSet(MEMBER, 11L)).thenAnswer(i -> new ArrayList<>(owned));
        when(mapper.selectMerchantsByIds(any())).thenReturn(List.of(Map.of("merchantId", 7L, "name", "绿波廊")));
    }

    PassportService.EarnRequest at(long stationId, double lat, double lng, String sys, Double accuracy, String plate) {
        return new PassportService.EarnRequest(stationId, plate, lat, lng, sys, accuracy, "k-" + stationId);
    }

    static String code(PassportException e) { return e.getErrorCode(); }

    @Test
    void featureOffRejectsBeforeAnyRead() {
        doThrow(new PassportException("FEATURE_OFF", "功能未开放")).when(gate).require();
        PassportException e = assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101")));
        assertEquals("FEATURE_OFF", code(e));
        verify(mapper, never()).insertStamp(any());
    }

    @Test
    void earnBaseStampStoresDistanceButNoCoordinates() {
        Map<String, Object> data = service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 12d, "code-101"));
        ArgumentCaptor<PassportStamp> saved = ArgumentCaptor.forClass(PassportStamp.class);
        verify(mapper).insertStamp(saved.capture());
        PassportStamp s = saved.getValue();
        assertEquals("BASE", s.getVariant());
        assertEquals("ARRIVAL_SCAN", s.getSource());
        assertEquals(0, s.getDistanceM());
        assertEquals(12, s.getAccuracyM());
        assertEquals("k-101", s.getIdemKey());
        assertEquals(LocalDateTime.ofInstant(NOW, ZoneOffset.UTC), s.getEarnedAtUtc(), "落库时间是 UTC");
        assertEquals(false, data.get("already"));
        assertEquals(false, data.get("newlyCompleted"));
        verify(mapper, never()).insertBadgeIgnore(anyLong(), anyString(), anyLong(), any());
    }

    @Test
    void gcj02FixIsConvertedOnceAtTheBoundary() {
        double[] gcj = GeoCoordinates.wgs84ToGcj02(LNG, LAT);
        service.earn(MEMBER, at(101, gcj[1], gcj[0], "GCJ02", 10d, "CODE-101"));
        ArgumentCaptor<PassportStamp> saved = ArgumentCaptor.forClass(PassportStamp.class);
        verify(mapper).insertStamp(saved.capture());
        assertTrue(saved.getValue().getDistanceM() <= 1, "GCJ02 偏移约 500 米,未转换必然 TOO_FAR");
    }

    @Test
    void fenceAndAccuracyAndPlateAreAllEnforced() {
        // 约 111 米以北
        PassportException far = assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT + 0.001, LNG, "WGS84", 10d, "CODE-101")));
        assertEquals("TOO_FAR", code(far));
        assertTrue(((Number) far.getData().get("distanceM")).intValue() > 100);
        assertEquals("ACCURACY_LOW", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 120d, "CODE-101")))));
        assertEquals("LOCATION_REQUIRED", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "XYZ", 10d, "CODE-101")))));
        assertEquals("LOCATION_REQUIRED", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, new PassportService.EarnRequest(101L, "CODE-101", null, null, "WGS84", 10d, null)))));
        assertEquals("BAD_PLATE_CODE", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-102")))), "别站的码不算");
        verify(mapper, never()).insertStamp(any());
    }

    @Test
    void missingAccuracyCountsAsEightyMetresAndStillPasses() {
        service.earn(MEMBER, at(101, LAT, LNG, "WGS84", null, "CODE-101"));
        verify(mapper).insertStamp(any());
    }

    @Test
    void endedOrDraftSetsCannotBeStamped() {
        set.setEndsAtUtc(LocalDateTime.of(2026, 12, 1, 0, 0));
        assertEquals("SET_NOT_ACTIVE", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101")))));
        set.setStatus("DRAFT");
        assertEquals("NOT_FOUND", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101")))));
    }

    @Test
    void secondPressReturnsTheSameStampWithoutWriting() {
        owned.add(stamp(101, "BASE"));
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(owned.get(0));
        Map<String, Object> data = service.earn(MEMBER, at(101, LAT + 0.01, LNG, "WGS84", 10d, "wrong"));
        assertEquals(true, data.get("already"), "已盖过直接回放,不再判围栏");
        verify(mapper, never()).insertStamp(any());
    }

    @Test
    void idemKeyUsedForAnotherStationIsRejected() {
        PassportStamp other = stamp(102, "BASE");
        when(mapper.selectStampByIdem(MEMBER, "k-101")).thenReturn(other);
        assertEquals("IDEM_REUSED", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101")))));
    }

    @Test
    void concurrentDuplicateRereadsWinnerInsteadOfFailing() {
        PassportStamp winner = stamp(101, "BASE");
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(null, winner);
        doThrow(new DuplicateKeyException("uk_passport_stamp_member_station")).when(mapper).insertStamp(any());
        Map<String, Object> data = service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101"));
        assertEquals(true, data.get("already"));
    }

    @Test
    void duplicateThatIsNeitherKeyIsRethrown() {
        doThrow(new DuplicateKeyException("other")).when(mapper).insertStamp(any());
        assertThrows(DuplicateKeyException.class, () -> service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101")));
    }

    @Test
    void lastBaseStampCompletesSetAndWritesBadge() {
        owned.add(stamp(102, "BASE"));
        owned.add(stamp(101, "MERCHANT")); // 彩色版不计入集齐
        Map<String, Object> data = service.earn(MEMBER, at(101, LAT, LNG, "WGS84", 10d, "CODE-101"));
        assertEquals(true, data.get("newlyCompleted"));
        assertEquals(false, data.get("newlyGold"));
        verify(mapper).insertBadgeIgnore(eq(MEMBER), eq("passport:sh-winter-old-2026"), eq(11L), any());
        verify(mapper, never()).insertBadgeIgnore(eq(MEMBER), eq("passport:sh-winter-old-2026:gold"), anyLong(), any());
        @SuppressWarnings("unchecked") Map<String, Object> p = (Map<String, Object>) data.get("progress");
        assertEquals("WHITE", p.get("tier"));
    }

    @Test
    void merchantColourAloneNeverCompletesSet() {
        owned.add(stamp(101, "MERCHANT"));
        owned.add(stamp(102, "MERCHANT"));
        PassportService.Progress p = PassportService.Progress.of(stations, owned);
        assertFalse(p.completed());
        assertNull(p.tier());
    }

    @Test
    void hiddenStampOnlyInsideRevealWindowAndUpgradesToGold() {
        stations.get(2).setRevealRuleJson("{\"windows\":[{\"from\":\"18:00\",\"to\":\"02:00\"}]}");
        owned.add(stamp(101, "BASE"));
        owned.add(stamp(102, "BASE"));
        Map<String, Object> data = service.earn(MEMBER, at(113, LAT, LNG, "WGS84", 10d, "CODE-113"));
        assertEquals(true, data.get("newlyGold"));
        assertEquals(false, data.get("newlyCompleted"), "集齐早已发生,这一枚只升金卡");
        verify(mapper).insertBadgeIgnore(eq(MEMBER), eq("passport:sh-winter-old-2026:gold"), eq(11L), any());

        service.setClock(Clock.fixed(Instant.parse("2026-12-18T04:00:00Z"), ZoneOffset.UTC)); // 上海 12:00
        when(mapper.selectStamp(MEMBER, 113L, "BASE")).thenReturn(null);
        when(mapper.selectStampByIdem(anyLong(), anyString())).thenReturn(null);
        assertEquals("HIDDEN_NOT_ACTIVE", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(113, LAT, LNG, "WGS84", 10d, "CODE-113")))));
    }

    @Test
    void invalidHiddenRuleFailsClosed() {
        stations.get(2).setRevealRuleJson("{\"weather\":\"SNOW\"}");
        assertEquals("HIDDEN_NOT_ACTIVE", code(assertThrows(PassportException.class,
                () -> service.earn(MEMBER, at(113, LAT, LNG, "WGS84", 10d, "CODE-113")))));
    }

    @Test
    void setDetailMasksUnfoundHiddenStamp() {
        when(mapper.countCollectorsBySet(11L)).thenReturn(List.of(Map.of("stationId", 113L, "n", 37L)));
        when(mapper.selectRewardsBySet(11L)).thenReturn(Collections.emptyList());
        Map<String, Object> data = service.setDetail(MEMBER, 11L);
        @SuppressWarnings("unchecked") Map<String, Object> hidden = (Map<String, Object>) data.get("hidden");
        assertEquals("?", hidden.get("glyph"));
        assertNull(hidden.get("name"));
        assertEquals(37L, hidden.get("collectors"));
        assertFalse(hidden.containsKey("lat"), "没找到之前不给隐藏款坐标");
        @SuppressWarnings("unchecked") List<Map<String, Object>> list = (List<Map<String, Object>>) data.get("stations");
        assertEquals(2, list.size(), "隐藏款不出现在基础站列表里");
        @SuppressWarnings("unchecked") Map<String, Object> merchant = (Map<String, Object>) list.get(0).get("merchant");
        assertEquals("绿波廊", merchant.get("name"));
        assertEquals(false, merchant.get("unlocked"));
    }

    @Test
    void colourCodeRequiresBaseStampAndMerchantVersion() {
        assertEquals("NO_MERCHANT_VERSION", code(assertThrows(PassportException.class, () -> service.colourCode(MEMBER, 102L))));
        assertEquals("BASE_REQUIRED", code(assertThrows(PassportException.class, () -> service.colourCode(MEMBER, 101L))));
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(stamp(101, "BASE"));
        Map<String, Object> data = service.colourCode(MEMBER, 101L);
        PassportCodes.ColourCode parsed = PassportCodes.parseColourCode((String) data.get("code"), SECRET);
        assertEquals(101L, parsed.stationId());
        assertEquals(MEMBER, parsed.memberId());
        assertEquals("2026-12-18T12:10:00Z", data.get("expiresAt"));
    }

    String freshCode(long stationId) {
        return PassportCodes.colourCode(stationId, MEMBER, NOW.getEpochSecond() / 60 + 10, SECRET);
    }

    @Test
    void colourUnlockOnlyByThatStationsMerchant() {
        when(access.require(55L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(55L, 8L, 55L, "MERCHANT_MANAGER"));
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(stamp(101, "BASE"));
        assertEquals("WRONG_MERCHANT", code(assertThrows(PassportException.class, () -> service.colourUnlock(55L, freshCode(101)))));
        verify(mapper, never()).insertStamp(any());
    }

    @Test
    void colourUnlockWritesMerchantStampAndAudit() {
        when(access.require(56L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(56L, 7L, 50L, "MERCHANT_CHECKIN"));
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(stamp(101, "BASE"));
        when(audit.insertBusinessAuditEvent(any())).thenReturn(1);
        Map<String, Object> data = service.colourUnlock(56L, freshCode(101));
        assertEquals(false, data.get("already"));
        ArgumentCaptor<PassportStamp> saved = ArgumentCaptor.forClass(PassportStamp.class);
        verify(mapper).insertStamp(saved.capture());
        assertEquals("MERCHANT", saved.getValue().getVariant());
        assertEquals(7L, saved.getValue().getMerchantId());
        assertEquals(56L, saved.getValue().getVerifierMemberId());
        ArgumentCaptor<BusinessAuditEvent> event = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(event.capture());
        assertEquals("PASSPORT_COLOUR_UNLOCK", event.getValue().getAction());
        assertEquals(7L, event.getValue().getDomainId());
        assertFalse(event.getValue().getAfterJson().contains(String.valueOf(MEMBER) + ","), "审计不写玩家 id");
    }

    @Test
    void colourUnlockRejectsExpiredAndForgedCodes() {
        when(access.require(56L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(56L, 7L, 50L, "MERCHANT_CHECKIN"));
        String expired = PassportCodes.colourCode(101L, MEMBER, NOW.getEpochSecond() / 60 - 1, SECRET);
        assertEquals("CODE_EXPIRED", code(assertThrows(PassportException.class, () -> service.colourUnlock(56L, expired))));
        String forged = PassportCodes.colourCode(101L, MEMBER, NOW.getEpochSecond() / 60 + 10, "attacker");
        assertEquals("BAD_CODE", code(assertThrows(PassportException.class, () -> service.colourUnlock(56L, forged))));
    }

    @Test
    void colourUnlockIsIdempotent() {
        when(access.require(56L, MerchantPermission.VERIFY)).thenReturn(new MerchantAccessContext(56L, 7L, 50L, "MERCHANT_CHECKIN"));
        when(mapper.selectStamp(MEMBER, 101L, "BASE")).thenReturn(stamp(101, "BASE"));
        when(mapper.selectStamp(MEMBER, 101L, "MERCHANT")).thenReturn(stamp(101, "MERCHANT"));
        assertEquals(true, service.colourUnlock(56L, freshCode(101)).get("already"));
        verify(mapper, never()).insertStamp(any());
        verify(audit, never()).insertBusinessAuditEvent(any());
    }
}
