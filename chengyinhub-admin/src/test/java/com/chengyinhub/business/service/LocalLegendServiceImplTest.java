package com.chengyinhub.business.service;

import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.access.merchant.MerchantRoleCode;
import com.chengyinhub.business.domain.LocalLegendPerk;
import com.chengyinhub.business.domain.LocalLegendPreference;
import com.chengyinhub.business.domain.vo.LocalLegendBoardRow;
import com.chengyinhub.business.domain.vo.LocalLegendPlace;
import com.chengyinhub.business.mapper.LocalLegendMapper;
import com.chengyinhub.business.service.impl.LocalLegendFeatureGate;
import com.chengyinhub.business.service.impl.LocalLegendServiceImpl;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class LocalLegendServiceImplTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 19);
    private static final long VIEWER = 11L;
    private static final long OWNER = 500L;
    private static final long MERCHANT = 70L;

    private LocalLegendMapper mapper;
    private ISysConfigService config;
    private IMerchantAccessService access;
    private IWxContentSecurityService wxSec;
    private LocalLegendServiceImpl service;

    @BeforeEach
    void setUp() {
        mapper = mock(LocalLegendMapper.class);
        config = mock(ISysConfigService.class);
        access = mock(IMerchantAccessService.class);
        wxSec = mock(IWxContentSecurityService.class);
        LocalLegendFeatureGate gate = new LocalLegendFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        service = new LocalLegendServiceImpl();
        ReflectionTestUtils.setField(service, "mapper", mapper);
        ReflectionTestUtils.setField(service, "gate", gate);
        ReflectionTestUtils.setField(service, "merchantAccessService", access);
        ReflectionTestUtils.setField(service, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(service, "wxSec", wxSec);
        ReflectionTestUtils.setField(service, "clock",
                Clock.fixed(ZonedDateTime.of(2026, 12, 19, 15, 0, 0, 0, ZONE).toInstant(), ZONE));
    }

    private void flagOn() {
        when(config.selectConfigByKey("feature.flag.localLegend")).thenReturn("true");
    }

    @Test
    void everyEndpointIs404WhenFlagIsOffOrMissing() {
        when(config.selectConfigByKey("feature.flag.localLegend")).thenReturn(null);
        List<Executable> calls = Arrays.asList(
                () -> service.place(VIEWER, "STATION", 7L),
                () -> service.row(VIEWER, "STATION", 7L),
                () -> service.optOut(VIEWER),
                () -> service.optIn(VIEWER),
                () -> service.savePerk(OWNER, "STATION", 7L, "每月一杯手冲", 1),
                () -> service.removePerk(OWNER, "STATION", 7L),
                () -> service.place(null, "STATION", 7L));
        for (Executable call : calls) {
            ServiceException e = assertThrows(ServiceException.class, call);
            assertEquals(HttpStatus.NOT_FOUND, e.getCode());
        }
        verifyNoInteractions(mapper, access, wxSec);
    }

    @Test
    void notLoggedInIs401OnceFlagIsOn() {
        flagOn();
        ServiceException e = assertThrows(ServiceException.class, () -> service.place(null, "STATION", 7L));
        assertEquals(HttpStatus.UNAUTHORIZED, e.getCode());
    }

    @Test
    void stationPerkFromAMerchantThatDoesNotOwnTheStationIsRejected() {
        flagOn();
        when(access.require(OWNER, MerchantPermission.MARKETING_WRITE)).thenReturn(ctx(MERCHANT));
        when(mapper.countOwnedStation(7L, MERCHANT)).thenReturn(0);
        ServiceException e = assertThrows(ServiceException.class,
                () -> service.savePerk(OWNER, "STATION", 7L, "每月一杯手冲", 1));
        assertEquals(HttpStatus.FORBIDDEN, e.getCode());
        e = assertThrows(ServiceException.class, () -> service.removePerk(OWNER, "STATION", 7L));
        assertEquals(HttpStatus.FORBIDDEN, e.getCode());
        verify(mapper, never()).upsertPerk(any());
        verify(mapper, never()).removePerk(anyString(), anyLong(), anyLong(), any());
        verifyNoInteractions(wxSec);
    }

    @Test
    void merchantPerkForAnotherMerchantIdIsRejected() {
        flagOn();
        when(access.require(OWNER, MerchantPermission.MARKETING_WRITE)).thenReturn(ctx(MERCHANT));
        ServiceException e = assertThrows(ServiceException.class,
                () -> service.savePerk(OWNER, "MERCHANT", MERCHANT + 1, "每月一杯手冲", null));
        assertEquals(HttpStatus.FORBIDDEN, e.getCode());
        verify(mapper, never()).upsertPerk(any());
    }

    @Test
    void nonMerchantCannotSavePerk() {
        flagOn();
        when(access.require(VIEWER, MerchantPermission.MARKETING_WRITE))
                .thenThrow(new ServiceException("商家身份无效或权限不足", HttpStatus.FORBIDDEN));
        ServiceException e = assertThrows(ServiceException.class,
                () -> service.savePerk(VIEWER, "STATION", 7L, "每月一杯手冲", 1));
        assertEquals(HttpStatus.FORBIDDEN, e.getCode());
        verify(mapper, never()).upsertPerk(any());
    }

    @Test
    void perkThatRequiresSharingIsRejectedBeforeModeration() {
        flagOn();
        when(access.require(OWNER, MerchantPermission.MARKETING_WRITE)).thenReturn(ctx(MERCHANT));
        when(mapper.countOwnedStation(7L, MERCHANT)).thenReturn(1);
        for (String text : new String[]{"分享朋友圈送一杯", "转发后领取", "给好评送甜点", "Share to get a coffee"}) {
            ServiceException e = assertThrows(ServiceException.class,
                    () -> service.savePerk(OWNER, "STATION", 7L, text, 1));
            assertEquals(HttpStatus.BAD_REQUEST, e.getCode(), text);
        }
        verifyNoInteractions(wxSec);
        verify(mapper, never()).upsertPerk(any());
    }

    @Test
    void moderatedPerkIsSavedForOwnedStation() {
        flagOn();
        when(access.require(OWNER, MerchantPermission.MARKETING_WRITE)).thenReturn(ctx(MERCHANT));
        when(mapper.countOwnedStation(7L, MERCHANT)).thenReturn(1);
        when(wxSec.checkText(eq("每月一杯手冲"), any())).thenReturn(null);
        service.savePerk(OWNER, "station", 7L, "  每月一杯手冲 ", 2);
        ArgumentCaptor<LocalLegendPerk> saved = ArgumentCaptor.forClass(LocalLegendPerk.class);
        verify(mapper).upsertPerk(saved.capture());
        assertEquals("STATION", saved.getValue().getPlaceType());
        assertEquals(MERCHANT, saved.getValue().getMerchantId());
        assertEquals("每月一杯手冲", saved.getValue().getPerkText());
        assertEquals(2, saved.getValue().getMonthlyLimit());

        when(wxSec.checkText(eq("违规"), any())).thenReturn("内容含违规信息");
        assertThrows(ServiceException.class, () -> service.savePerk(OWNER, "STATION", 7L, "违规", 1));
    }

    @Test
    @SuppressWarnings("unchecked")
    void placeShowsLegendBoardAndViewerCountAndNewPlaceState() {
        flagOn();
        LocalLegendPlace place = new LocalLegendPlace();
        place.setName("老建筑咖啡");
        place.setOpenedAt(Date.from(TODAY.minusDays(33).atStartOfDay(ZONE).toInstant()));
        when(mapper.selectStationPlace(7L)).thenReturn(place);
        // 第 2 名已退出 → SQL 已滤掉;读时名次重排为 1,2
        when(mapper.selectVisibleBoard("STATION", 7L, 20)).thenReturn(new ArrayList<>(Arrays.asList(
                board(3, 1L, 9), board(5, VIEWER, 4))));
        when(mapper.selectMemberVisitDays(eq("STATION"), eq(7L), eq(VIEWER), any(), any())).thenReturn(Arrays.asList(
                TODAY.minusDays(90), TODAY.minusDays(20), TODAY.minusDays(3), TODAY));
        when(mapper.selectMemberVisitDays(eq("STATION"), eq(7L), eq(1L), any(), any())).thenReturn(
                Collections.singletonList(TODAY.minusDays(1)));
        when(access.resolve(VIEWER)).thenReturn(null);

        Map<String, Object> data = service.place(VIEWER, "STATION", 7L);
        assertEquals("LEGEND", data.get("state"));
        assertEquals(34, data.get("dataDays"));
        assertEquals(true, data.get("newPlace"));
        assertEquals("Asia/Shanghai", data.get("timezone"));
        List<Map<String, Object>> rows = (List<Map<String, Object>>) data.get("board");
        assertEquals(Arrays.asList(1, 2), Arrays.asList(rows.get(0).get("rank"), rows.get(1).get("rank")));
        Map<String, Object> me = (Map<String, Object>) data.get("me");
        assertEquals(3, me.get("visitDays"), "90 天前那天不在实时窗口内");
        assertEquals(2, me.get("rank"));
        assertEquals(7, me.get("visitsToBecomeLegend"));
        Map<String, Object> weeks = (Map<String, Object>) data.get("weeks");
        int[] mine = (int[]) weeks.get("me");
        assertEquals(13, mine.length);
        assertEquals(2, mine[12], "今天和 3 天前都在最后一周");
        assertEquals("LEGEND", weeks.get("rivalRole"));
        assertNull(data.get("perk"));
        assertEquals(false, data.get("canManagePerk"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void optedOutViewerSeesOwnCountButIsNeverLegendOrEligible() {
        flagOn();
        LocalLegendPlace place = new LocalLegendPlace();
        place.setName("外白渡桥");
        when(mapper.selectStationPlace(9L)).thenReturn(place);
        when(mapper.selectVisibleBoard("STATION", 9L, 20)).thenReturn(new ArrayList<>(
                Collections.singletonList(board(1, 1L, 9))));
        LocalLegendPreference pref = new LocalLegendPreference();
        pref.setMemberId(VIEWER);
        pref.setOptedOut(1);
        when(mapper.selectPreference(VIEWER)).thenReturn(pref);
        when(mapper.selectMemberVisitDays(eq("STATION"), eq(9L), eq(VIEWER), any(), any()))
                .thenReturn(Arrays.asList(TODAY.minusDays(2), TODAY.minusDays(1)));
        LocalLegendPerk perk = new LocalLegendPerk();
        perk.setPerkText("每月一杯手冲");
        when(mapper.selectActivePerk("STATION", 9L)).thenReturn(perk);

        Map<String, Object> data = service.place(VIEWER, "STATION", 9L);
        Map<String, Object> me = (Map<String, Object>) data.get("me");
        assertEquals(true, me.get("optedOut"));
        assertEquals(2, me.get("visitDays"));
        assertNull(me.get("visitsToBecomeLegend"));
        assertEquals(false, ((Map<String, Object>) data.get("perk")).get("eligible"));
        assertEquals(90, data.get("dataDays"));
        assertEquals(false, data.get("newPlace"));
    }

    @Test
    void missingPlaceIs404AndBadTypeIs400() {
        flagOn();
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ServiceException.class,
                () -> service.place(VIEWER, "STATION", 404L)).getCode());
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ServiceException.class,
                () -> service.place(VIEWER, "CLUB", 1L)).getCode());
    }

    @Test
    void optOutWritesOnlyTheViewersOwnRowAndOptInCountsFromToday() {
        flagOn();
        service.optOut(VIEWER);
        verify(mapper).upsertOptOut(eq(VIEWER), any());
        service.optIn(VIEWER);
        verify(mapper).optIn(eq(VIEWER), eq(TODAY.atStartOfDay()), any());
    }

    @Test
    @SuppressWarnings({"unchecked", "rawtypes"})
    void recomputeReplacesThePlaceBoardWithRankedRows() {
        when(mapper.selectPlaceAggregates(eq("STATION"), eq(7L), eq(TODAY.minusDays(90).atStartOfDay()),
                eq(TODAY.atStartOfDay()), anyInt())).thenReturn(new ArrayList<>(Arrays.asList(
                        agg(2L, 5), agg(1L, 5), agg(3L, 1))));
        assertEquals(3, service.recomputePlace("STATION", 7L, TODAY));
        verify(mapper).deleteBoard("STATION", 7L);
        ArgumentCaptor<List<LocalLegendBoardRow>> rows = ArgumentCaptor.forClass((Class) List.class);
        verify(mapper).insertBoardRows(rows.capture());
        assertEquals(Arrays.asList(1, 2, 3), Arrays.asList(rows.getValue().get(0).getRankNo(),
                rows.getValue().get(1).getRankNo(), rows.getValue().get(2).getRankNo()));
        assertEquals(2L, rows.getValue().get(0).getMemberId());
        assertEquals(TODAY, rows.getValue().get(0).getComputedForDate());

        when(mapper.selectPlaceAggregates(eq("STATION"), eq(8L), any(), any(), anyInt()))
                .thenReturn(Collections.emptyList());
        assertEquals(0, service.recomputePlace("STATION", 8L, TODAY));
        verify(mapper).deleteBoard("STATION", 8L);
    }

    @Test
    void weekBucketsPutTodayInTheLastWeek() {
        int[] b = LocalLegendServiceImpl.weekBuckets(
                Arrays.asList(TODAY, TODAY.minusDays(6), TODAY.minusDays(7), TODAY.minusDays(90), TODAY.minusDays(91)),
                TODAY);
        int[] expected = new int[13];
        expected[12] = 2;
        expected[11] = 1;
        expected[0] = 1;
        assertArrayEquals(expected, b);
        assertTrue(b.length == 13);
        assertFalse(b[0] > 1, "91 天前不在 13 周内");
    }

    private static MerchantAccessContext ctx(long merchantId) {
        return new MerchantAccessContext(OWNER, merchantId, OWNER, MerchantRoleCode.MERCHANT_OWNER);
    }

    private static LocalLegendBoardRow board(int rank, long member, int days) {
        LocalLegendBoardRow r = new LocalLegendBoardRow();
        r.setRankNo(rank);
        r.setMemberId(member);
        r.setVisitDays(days);
        r.setNickname("n" + member);
        r.setComputedForDate(TODAY);
        r.setComputedAt(new Date());
        return r;
    }

    private static LocalLegendBoardRow agg(long member, int days) {
        LocalLegendBoardRow r = new LocalLegendBoardRow();
        r.setMemberId(member);
        r.setVisitDays(days);
        r.setLastVisitDay(TODAY.minusDays(1));
        return r;
    }
}
