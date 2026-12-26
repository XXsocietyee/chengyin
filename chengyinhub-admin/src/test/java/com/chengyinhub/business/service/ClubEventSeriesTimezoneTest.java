package com.chengyinhub.business.service;

import com.chengyinhub.business.access.club.ClubAccessContext;
import com.chengyinhub.business.access.club.ClubPermission;
import com.chengyinhub.business.access.club.ClubRoleCode;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.ClubEventOccurrence;
import com.chengyinhub.business.domain.ClubEventSeries;
import com.chengyinhub.business.domain.dto.ClubEventSeriesRequest;
import com.chengyinhub.business.domain.dto.ClubSessionOpenRequest;
import com.chengyinhub.business.mapper.ClubEventOpsMapper;
import com.chengyinhub.business.mapper.ClubLeadMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.service.impl.ClubEventOpsServiceImpl;
import com.chengyinhub.business.service.impl.ClubEventScheduleMaterializer;
import com.chengyinhub.business.service.impl.ClubEventTimezoneFeatureGate;
import com.chengyinhub.system.service.ISysConfigService;
import org.springframework.test.util.ReflectionTestUtils;
import com.chengyinhub.business.service.support.ClubEventZone;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 系列可保存自己的时区:不传字段逐字同今天;传了按当地日期/时刻排期,今天/明天/不在过去都按该时区。 */
class ClubEventSeriesTimezoneTest {
    private static final Long ACTOR = 41L;
    private static final Long OWNER = 42L;
    private static final Long CLUB = 21L;
    private static final Long TOPIC = 31L;
    private static final ZoneId LA = ZoneId.of("America/Los_Angeles");
    private static final ZoneId CN = ZoneId.of("Asia/Shanghai");

    private IClubAccessService accessService;
    private IClubSessionService sessionService;
    private ClubEventOpsMapper mapper;
    private ClubLeadMapper leadMapper;
    private IClubRoleAssignmentService roles;
    private Date clock;
    private long nextActivity;

    @BeforeEach
    void setUp() {
        accessService = mock(IClubAccessService.class);
        sessionService = mock(IClubSessionService.class);
        mapper = mock(ClubEventOpsMapper.class);
        leadMapper = mock(ClubLeadMapper.class);
        roles = mock(IClubRoleAssignmentService.class);
        when(accessService.require(ACTOR, CLUB, null, ClubPermission.ACTIVITY_MANAGE))
                .thenReturn(new ClubAccessContext(ACTOR, CLUB, OWNER, null,
                        Collections.singleton(ClubRoleCode.CLUB_CO_OWNER)));
        when(mapper.selectClubOwnerForUpdate(CLUB)).thenReturn(OWNER);
        when(mapper.insertSeries(any())).thenAnswer(call -> {
            ((ClubEventSeries) call.getArgument(0)).setId(61L);
            return 1;
        });
        nextActivity = 100L;
        when(sessionService.open(any(), any(), any())).thenAnswer(call -> ++nextActivity);
        when(mapper.insertOccurrence(any())).thenReturn(1);
        when(leadMapper.insertClubLeadState(any())).thenReturn(1);
        when(mapper.updateSeriesScheduleCas(anyLong(), anyInt(), anyString(), anyString(), any())).thenReturn(1);
    }

    private ClubEventOpsServiceImpl service(Instant now) {
        return service(now, true);
    }

    private ClubEventOpsServiceImpl service(Instant now, boolean switchOn) {
        clock = Date.from(now);
        ClubEventOpsServiceImpl service = new ClubEventOpsServiceImpl(accessService, new ClubEventScheduleMaterializer(),
                sessionService, mapper, mock(ClubMemberMapper.class), leadMapper, roles) {
            @Override protected Date now() { return clock; }
        };
        service.setTimezoneGate(gate(switchOn));
        return service;
    }

    static ClubEventTimezoneFeatureGate gate(boolean on) {
        ISysConfigService config = mock(ISysConfigService.class);
        when(config.selectConfigByKey("feature.flag.clubEventTimezone")).thenReturn(on ? "true" : "false");
        ClubEventTimezoneFeatureGate gate = new ClubEventTimezoneFeatureGate();
        ReflectionTestUtils.setField(gate, "configService", config);
        return gate;
    }

    private static ClubEventSeriesRequest custom(String requestId, String zone, String... dates) {
        ClubEventSeriesRequest r = once(requestId, dates[0], "19:00", zone);
        r.setRecurrenceType("CUSTOM_DATES");
        r.setCustomDates(Arrays.asList(dates));
        return r;
    }

    private static ClubEventSeriesRequest weekly(String requestId, String firstDate, int count, String time, String zone) {
        ClubEventSeriesRequest r = new ClubEventSeriesRequest();
        r.setClubId(CLUB);
        r.setTopicId(TOPIC);
        r.setRecurrenceType("WEEKLY");
        r.setStartDate(firstDate);
        r.setOccurrenceCount(count);
        r.setStartTime(time);
        r.setRequestId(requestId);
        r.setTimezone(zone);
        return r;
    }

    private static ClubEventSeriesRequest once(String requestId, String date, String time, String zone) {
        ClubEventSeriesRequest r = weekly(requestId, date, 1, time, zone);
        r.setRecurrenceType("ONCE");
        return r;
    }

    private List<ClubSessionOpenRequest> opened(int count) {
        ArgumentCaptor<ClubSessionOpenRequest> captor = ArgumentCaptor.forClass(ClubSessionOpenRequest.class);
        verify(sessionService, times(count)).open(captor.capture(), eq(OWNER), eq("op"));
        return captor.getAllValues();
    }

    private List<Instant> occurrenceInstants(int count) {
        ArgumentCaptor<ClubEventOccurrence> captor = ArgumentCaptor.forClass(ClubEventOccurrence.class);
        verify(mapper, times(count)).insertOccurrence(captor.capture());
        return captor.getAllValues().stream().map(o -> o.getOccurrenceAt().toInstant()).collect(Collectors.toList());
    }

    /** master 上 seriesFingerprint 的原样复算:不传时区时指纹必须一字不差。 */
    private static String masterFingerprint(String recurrence, List<LocalDate> dates, String time) throws Exception {
        String canonical = ACTOR + "|" + CLUB + "|" + TOPIC + "|" + recurrence + "|" + dates + "|" + time
                + "|" + OWNER + "|" + null + "|" + false + "|" + 1440;
        return sha256(canonical);
    }

    private static String sha256(String text) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder();
        for (byte b : digest) hex.append(String.format("%02x", b & 0xff));
        return hex.toString();
    }

    // ------------------------------------------------------------ 不传字段 = 今天

    @Test
    void withoutTimezoneTheStoredSeriesTheOpenRequestsAndTheFingerprintAreExactlyAsToday() throws Exception {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries created = service.createSeries(ACTOR, "op", weekly("cn-1", "2027-03-07", 2, "19:00", null));

        assertEquals("Asia/Shanghai", created.getTimezone());
        assertEquals(masterFingerprint("WEEKLY",
                Arrays.asList(LocalDate.parse("2027-03-07"), LocalDate.parse("2027-03-14")), "19:00"),
                created.getRequestFingerprint());
        List<ClubSessionOpenRequest> open = opened(2);
        for (ClubSessionOpenRequest o : open) {
            assertEquals("19:00", o.getSessionTime());
            assertNull(o.getTimezone(), "中国俱乐部的场次行不写时区列");
        }
        assertEquals(Arrays.asList(Instant.parse("2027-03-07T11:00:00Z"), Instant.parse("2027-03-14T11:00:00Z")),
                occurrenceInstants(2));
        verify(sessionService).themeWindowWarning(TOPIC,
                Arrays.asList(LocalDate.parse("2027-03-07"), LocalDate.parse("2027-03-14")));
    }

    @Test
    void explicitShanghaiStoresTheSameRowsButIsADifferentRequestText() throws Exception {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries created = service.createSeries(ACTOR, "op", once("cn-2", "2027-03-07", "19:00", "Asia/Shanghai"));
        assertEquals("Asia/Shanghai", created.getTimezone());
        String plain = masterFingerprint("ONCE", Collections.singletonList(LocalDate.parse("2027-03-07")), "19:00");
        assertEquals(sha256(plain + "|timezone:Asia/Shanghai"), created.getRequestFingerprint());
        ClubSessionOpenRequest open = opened(1).get(0);
        assertEquals("19:00", open.getSessionTime());
        assertNull(open.getTimezone());
    }

    // ------------------------------------------------------------ Los Angeles 2027 夏令时

    @Test
    void losAngelesWeeklySeriesKeepsSevenPmAcrossTheMarchChange() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries created = service.createSeries(ACTOR, "op",
                weekly("la-spring", "2027-03-07", 3, "19:00", "America/Los_Angeles"));

        assertEquals("America/Los_Angeles", created.getTimezone());
        List<Instant> at = occurrenceInstants(3);
        // 3 月 7 日 PST(-8)、14 日起 PDT(-7):当地都是 19:00,UTC 早一小时
        assertEquals(Arrays.asList(Instant.parse("2027-03-08T03:00:00Z"), Instant.parse("2027-03-15T02:00:00Z"),
                Instant.parse("2027-03-22T02:00:00Z")), at);
        for (Instant i : at) assertEquals(19, i.atZone(LA).getHour());
        List<ClubSessionOpenRequest> open = opened(3);
        // 开场请求仍是中国时间:同一时刻的中国日期 + HH:mm,start_date 照旧按中国时间写
        assertEquals("11:00", open.get(0).getSessionTime());
        assertEquals("10:00", open.get(1).getSessionTime());
        assertEquals(LocalDate.parse("2027-03-08"), open.get(0).getSessionDate().toInstant().atZone(CN).toLocalDate());
        for (ClubSessionOpenRequest o : open) assertEquals("America/Los_Angeles", o.getTimezone());
        // 主题售卖窗口按中国时间:传给它的是同一时刻的中国日期
        verify(sessionService).themeWindowWarning(TOPIC, Arrays.asList(LocalDate.parse("2027-03-08"),
                LocalDate.parse("2027-03-15"), LocalDate.parse("2027-03-22")));
    }

    @Test
    void losAngelesWeeklySeriesKeepsSevenPmAcrossTheNovemberChange() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-10-20T02:00:00Z"));
        service.createSeries(ACTOR, "op", weekly("la-fall", "2027-10-31", 2, "19:00", "America/Los_Angeles"));
        List<Instant> at = occurrenceInstants(2);
        assertEquals(Arrays.asList(Instant.parse("2027-11-01T02:00:00Z"), Instant.parse("2027-11-08T03:00:00Z")), at);
        for (Instant i : at) assertEquals(19, i.atZone(LA).getHour());
        assertEquals(Arrays.asList("10:00", "11:00"),
                opened(2).stream().map(ClubSessionOpenRequest::getSessionTime).collect(Collectors.toList()));
    }

    @Test
    void skippedHourMovesForwardByTheGapAndDoubledHourTakesTheEarlierOne() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        service.createSeries(ACTOR, "op", once("la-gap", "2027-03-14", "02:30", "America/Los_Angeles"));
        Instant gap = occurrenceInstants(1).get(0);
        assertEquals(Instant.parse("2027-03-14T10:30:00Z"), gap, "02:30 不存在 → 03:30 PDT");
        assertEquals("03:30", gap.atZone(LA).toLocalTime().toString());

        setUp();
        service = service(Instant.parse("2027-10-20T02:00:00Z"));
        service.createSeries(ACTOR, "op", once("la-overlap", "2027-11-07", "01:30", "America/Los_Angeles"));
        Instant overlap = occurrenceInstants(1).get(0);
        assertEquals(Instant.parse("2027-11-07T08:30:00Z"), overlap, "01:30 出现两次 → 取较早的 PDT");
        assertEquals("PDT", ClubEventZone.shortName(overlap, LA));
    }

    // ------------------------------------------------------------ 今天 / 明天 / 不在过去

    @Test
    void todayAndThePastAreJudgedInTheSeriesZoneNearMidnight() {
        // 2027-01-15T07:30Z = 洛杉矶 1 月 14 日 23:30 = 上海 1 月 15 日 15:30
        Instant now = Instant.parse("2027-01-15T07:30:00Z");
        ClubEventOpsServiceImpl service = service(now);
        // 洛杉矶的「今天」还是 14 日:23:45 在未来,放行
        service.createSeries(ACTOR, "op", once("la-today", "2027-01-14", "23:45", "America/Los_Angeles"));
        assertEquals(Instant.parse("2027-01-15T07:45:00Z"), occurrenceInstants(1).get(0));
        // 洛杉矶今天 23:00 已过
        ServiceException past = assertThrows(ServiceException.class, () -> service.createSeries(ACTOR, "op",
                once("la-past", "2027-01-14", "23:00", "America/Los_Angeles")));
        assertTrue(past.getMessage().contains("集合时间必须晚于当前时间"), past.getMessage());
        // 不传时区:中国已是 15 日,14 日早于今天
        ServiceException cn = assertThrows(ServiceException.class, () -> service.createSeries(ACTOR, "op",
                once("cn-yesterday", "2027-01-14", "23:45", null)));
        assertTrue(cn.getMessage().contains("场次日期不能早于今天"), cn.getMessage());
    }

    @Test
    void chinaMidnightIsStillJudgedInChinaTimeWithoutAZone() {
        // 2027-01-15T15:50Z = 上海 1 月 15 日 23:50 = 洛杉矶 1 月 15 日 07:50
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-01-15T15:50:00Z"));
        service.createSeries(ACTOR, "op", once("cn-late", "2027-01-15", "23:55", null));
        assertEquals(Instant.parse("2027-01-15T15:55:00Z"), occurrenceInstants(1).get(0));
        ServiceException cnPast = assertThrows(ServiceException.class, () -> service.createSeries(ACTOR, "op",
                once("cn-late-past", "2027-01-15", "23:40", null)));
        assertTrue(cnPast.getMessage().contains("集合时间必须晚于当前时间"));
        // 同一时刻,洛杉矶 15 日 23:40 还远在未来
        service.createSeries(ACTOR, "op", once("la-same-day", "2027-01-15", "23:40", "America/Los_Angeles"));
    }

    @Test
    void updateFutureUsesTheStoredZoneForTomorrowAndRefusesAnotherZone() {
        // 洛杉矶 1 月 14 日 23:30;上海已是 15 日
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-01-15T07:30:00Z"));
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("America/Los_Angeles"));
        when(mapper.selectFutureOccurrencesForUpdate(eq(61L), any())).thenReturn(Collections.emptyList());

        // 洛杉矶的明天 = 15 日:允许
        ClubEventSeriesRequest la = future("2027-01-15", "America/Los_Angeles");
        service.updateFuture(ACTOR, "op", la);
        assertEquals(Instant.parse("2027-01-16T03:00:00Z"), occurrenceInstants(1).get(0));
        ArgumentCaptor<Date> boundary = ArgumentCaptor.forClass(Date.class);
        verify(mapper).selectFutureOccurrencesForUpdate(eq(61L), boundary.capture());
        assertEquals(Instant.parse("2027-01-15T08:00:00Z"), boundary.getValue().toInstant(), "洛杉矶明天零点");

        // 同一时刻的中国系列:15 日是今天,不是明天
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("Asia/Shanghai"));
        ServiceException cn = assertThrows(ServiceException.class,
                () -> service.updateFuture(ACTOR, "op", future("2027-01-15", null)));
        assertTrue(cn.getMessage().contains("明天及之后"), cn.getMessage());

        // 传了与系列不同的时区:拒绝,机器码 TIMEZONE_MISMATCH
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("America/Los_Angeles"));
        ServiceException mismatch = assertThrows(ServiceException.class,
                () -> service.updateFuture(ACTOR, "op", future("2027-01-20", "Asia/Shanghai")));
        assertEquals(Integer.valueOf(400), mismatch.getCode());
        assertEquals("TIMEZONE_MISMATCH", ((Map<?, ?>) mismatch.getData()).get("errorCode"));
        // 传同一时区:照常
        service.updateFuture(ACTOR, "op", future("2027-01-20", "America/Los_Angeles"));
    }

    private static ClubEventSeries series(String zone) {
        ClubEventSeries s = new ClubEventSeries();
        s.setId(61L);
        s.setClubId(CLUB);
        s.setTopicId(TOPIC);
        s.setStatus(ClubEventSeries.STATUS_ACTIVE);
        s.setVersion(3);
        s.setTimezone(zone);
        s.setDefaultLeadMemberId(OWNER);
        s.setWaitlistEnabled(false);
        s.setOfferMinutes(1440);
        return s;
    }

    private static ClubEventSeriesRequest future(String date, String zone) {
        ClubEventSeriesRequest r = once("unused", date, "19:00", zone);
        r.setSeriesId(61L);
        r.setExpectedVersion(3);
        return r;
    }

    // ------------------------------------------------------------ 非法时区 / 重放

    @Test
    void invalidOrOffsetZonesAreRefusedWithAMachineCodeBeforeAnyWrite() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        for (String bad : Arrays.asList("+08:00", "UTC+8", "GMT+8", "Etc/GMT-8", "Mars/Olympus",
                "america/los_angeles", "Z", "-07:00")) {
            ServiceException e = assertThrows(ServiceException.class,
                    () -> service.createSeries(ACTOR, "op", once("bad-" + bad, "2027-03-07", "19:00", bad)), bad);
            assertEquals(Integer.valueOf(400), e.getCode(), bad);
            assertEquals("TIMEZONE_INVALID", ((Map<?, ?>) e.getData()).get("errorCode"), bad);
            assertEquals("TIMEZONE_INVALID", ((Map<?, ?>) e.getData()).get("reason"), bad);
            assertTrue(ClubEventZone.isZoneError(e));
        }
        verify(mapper, never()).insertSeries(any());
        verify(sessionService, never()).open(any(), any(), any());
    }

    @Test
    void repeatedRequestReplaysWithTheSameZoneAndConflictsWhenTheZoneChanges() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries first = service.createSeries(ACTOR, "op", once("rep", "2027-03-07", "19:00", "America/Los_Angeles"));
        ClubEventSeries stored = new ClubEventSeries();
        stored.setId(61L);
        stored.setRequestFingerprint(first.getRequestFingerprint());
        when(mapper.selectSeriesByRequest(CLUB, ACTOR, "rep")).thenReturn(stored);

        assertSame(stored, service.createSeries(ACTOR, "op", once("rep", "2027-03-07", "19:00", "America/Los_Angeles")));
        ServiceException dropped = assertThrows(ServiceException.class,
                () -> service.createSeries(ACTOR, "op", once("rep", "2027-03-07", "19:00", null)));
        assertTrue(dropped.getMessage().contains("requestId 已用于不同系列配置"));
        ServiceException other = assertThrows(ServiceException.class,
                () -> service.createSeries(ACTOR, "op", once("rep", "2027-03-07", "19:00", "America/New_York")));
        assertTrue(other.getMessage().contains("requestId 已用于不同系列配置"));
        verify(sessionService, times(1)).open(any(), any(), any());
    }

    @Test
    void repeatedRequestWithoutZoneReplaysOnTheUnchangedFingerprint() throws Exception {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries stored = new ClubEventSeries();
        stored.setId(61L);
        stored.setRequestFingerprint(masterFingerprint("ONCE",
                Collections.singletonList(LocalDate.parse("2027-03-07")), "19:00"));
        when(mapper.selectSeriesByRequest(CLUB, ACTOR, "old")).thenReturn(stored);
        assertSame(stored, service.createSeries(ACTOR, "op", once("old", "2027-03-07", "19:00", null)));
        assertNotEquals(stored, null);
        verify(sessionService, never()).open(any(), any(), any());
    }

    // ------------------------------------------------------------ 总闸 clubEventTimezone

    @Test
    void switchOffRefusesEverySeriesPatternThatSendsATimezoneAndWritesNothing() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"), false);
        for (ClubEventSeriesRequest r : Arrays.asList(
                once("off-once", "2027-03-07", "19:00", "America/Los_Angeles"),
                weekly("off-weekly", "2027-03-07", 2, "19:00", "America/Los_Angeles"),
                custom("off-custom", "America/Los_Angeles", "2027-03-07", "2027-03-10"),
                once("off-cn", "2027-03-07", "19:00", "Asia/Shanghai"),
                once("off-bad", "2027-03-07", "19:00", "+08:00"))) {
            ServiceException e = assertThrows(ServiceException.class, () -> service.createSeries(ACTOR, "op", r),
                    r.getRequestId());
            assertEquals(Integer.valueOf(400), e.getCode());
            assertEquals("TIMEZONE_NOT_AVAILABLE", ((Map<?, ?>) e.getData()).get("errorCode"), r.getRequestId());
        }
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("Asia/Shanghai"));
        ServiceException update = assertThrows(ServiceException.class,
                () -> service.updateFuture(ACTOR, "op", future("2027-03-10", "Asia/Shanghai")));
        assertEquals("TIMEZONE_NOT_AVAILABLE", ((Map<?, ?>) update.getData()).get("errorCode"));
        verify(mapper, never()).insertSeries(any());
        verify(mapper, never()).updateSeriesScheduleCas(anyLong(), anyInt(), anyString(), anyString(), any());
        verify(sessionService, never()).open(any(), any(), any());
    }

    @Test
    void switchOffWithoutTheFieldIsExactlyToday() throws Exception {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"), false);
        ClubEventSeries created = service.createSeries(ACTOR, "op", weekly("off-plain", "2027-03-07", 2, "19:00", null));
        assertEquals("Asia/Shanghai", created.getTimezone());
        assertEquals(masterFingerprint("WEEKLY",
                Arrays.asList(LocalDate.parse("2027-03-07"), LocalDate.parse("2027-03-14")), "19:00"),
                created.getRequestFingerprint());
        assertEquals(Arrays.asList(Instant.parse("2027-03-07T11:00:00Z"), Instant.parse("2027-03-14T11:00:00Z")),
                occurrenceInstants(2));
        // 未装配闸(手工构造)也按关处理
        ClubEventOpsServiceImpl bare = new ClubEventOpsServiceImpl(accessService, new ClubEventScheduleMaterializer(),
                sessionService, mapper, mock(ClubMemberMapper.class), leadMapper, roles);
        assertEquals("TIMEZONE_NOT_AVAILABLE", ((Map<?, ?>) assertThrows(ServiceException.class,
                () -> bare.createSeries(ACTOR, "op", once("bare", "2099-01-01", "19:00", "UTC"))).getData()).get("errorCode"));
    }

    @Test
    void onceAndCustomDatesUseTheZoneToo() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        ClubEventSeries once = service.createSeries(ACTOR, "op", once("on-once", "2027-03-14", "19:00", "America/Los_Angeles"));
        assertEquals("America/Los_Angeles", once.getTimezone());
        ClubEventSeries custom = service.createSeries(ACTOR, "op",
                custom("on-custom", "America/Los_Angeles", "2027-03-13", "2027-03-14"));
        assertEquals("America/Los_Angeles", custom.getTimezone());
        assertEquals(Arrays.asList(Instant.parse("2027-03-15T02:00:00Z"), Instant.parse("2027-03-14T03:00:00Z"),
                Instant.parse("2027-03-15T02:00:00Z")), occurrenceInstants(3), "3/13 PST、3/14 PDT 都是当地 19:00");
        // 默认仍是 Asia/Shanghai(不传字段的 ONCE 也一样),不改成 null
        ClubEventSeries plain = service.createSeries(ACTOR, "op", once("on-plain", "2027-03-14", "19:00", null));
        assertEquals("Asia/Shanghai", plain.getTimezone());
    }

    // ------------------------------------------------------------ 不认识字段的客户端改当地时区系列

    private ClubEventOccurrence laOccurrence(long id, String localDate, String localTime) {
        ClubEventOccurrence o = new ClubEventOccurrence();
        o.setId(id);
        o.setSeriesId(61L);
        o.setActivityId(200L + id);
        o.setVersion(0);
        o.setStatus(ClubEventOccurrence.STATUS_ACTIVE);
        o.setOccurrenceAt(Date.from(LocalDate.parse(localDate).atTime(java.time.LocalTime.parse(localTime))
                .atZone(LA).toInstant()));
        return o;
    }

    private ClubEventSeriesRequest customFuture(String time, String zone, String... dates) {
        ClubEventSeriesRequest r = future(dates[0], zone);
        r.setRecurrenceType("CUSTOM_DATES");
        r.setCustomDates(Arrays.asList(dates));
        r.setStartTime(time);
        return r;
    }

    @Test
    void clientWithoutTheFieldCannotMoveDatesOrTimesOfALocalZoneSeriesButCanResubmitThem() {
        for (boolean switchOn : new boolean[]{true, false}) {
            setUp();
            ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"), switchOn);
            when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("America/Los_Angeles"));
            when(mapper.selectFutureOccurrencesForUpdate(eq(61L), any())).thenAnswer(call -> new java.util.ArrayList<>(
                    Arrays.asList(laOccurrence(1, "2027-03-07", "19:00"), laOccurrence(2, "2027-03-14", "19:00"))));

            for (ClubEventSeriesRequest change : Arrays.asList(
                    customFuture("19:00", null, "2027-03-07", "2027-03-21"),   // 换日期
                    customFuture("19:00", null, "2027-03-07"),                 // 删一场
                    customFuture("20:00", null, "2027-03-07", "2027-03-14"))) { // 改时刻
                ServiceException e = assertThrows(ServiceException.class, () -> service.updateFuture(ACTOR, "op", change));
                assertEquals(Integer.valueOf(400), e.getCode());
                assertEquals("TIMEZONE_REQUIRED", ((Map<?, ?>) e.getData()).get("errorCode"), "switch " + switchOn);
                assertTrue(e.getMessage().contains("当地时区"), e.getMessage());
            }
            verify(mapper, never()).cancelOccurrenceCas(anyLong(), anyInt());
            verify(mapper, never()).updateSeriesScheduleCas(anyLong(), anyInt(), anyString(), anyString(), any());
            verify(sessionService, never()).open(any(), any(), any());

            // 原样回提(detail 给的当地日期与时刻):不动日期与时刻,照常
            service.updateFuture(ACTOR, "op", customFuture("19:00", null, "2027-03-07", "2027-03-14"));
            verify(mapper).updateSeriesScheduleCas(eq(61L), eq(3), eq("CUSTOM_DATES"), anyString(), any());
        }
    }

    @Test
    void appWithTheFieldMovesALocalZoneSeriesAndShanghaiSeriesBehaveAsToday() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("America/Los_Angeles"));
        when(mapper.selectFutureOccurrencesForUpdate(eq(61L), any())).thenAnswer(call -> new java.util.ArrayList<>(
                Arrays.asList(laOccurrence(1, "2027-03-07", "19:00"))));
        when(mapper.countProtectedActivityHistory(anyLong())).thenReturn(0);
        when(mapper.cancelFutureActivityCas(anyLong(), any(), anyString())).thenReturn(1);
        when(mapper.cancelOccurrenceCas(anyLong(), anyInt())).thenReturn(1);
        service.updateFuture(ACTOR, "op", customFuture("19:00", "America/Los_Angeles", "2027-03-21"));
        assertEquals(Instant.parse("2027-03-22T02:00:00Z"), occurrenceInstants(1).get(0));

        // 上海系列:不带字段改日期与今天一样放行
        setUp();
        ClubEventOpsServiceImpl cn = service(Instant.parse("2027-03-01T02:00:00Z"), false);
        when(mapper.selectSeriesByIdForUpdate(61L)).thenAnswer(call -> series("Asia/Shanghai"));
        when(mapper.selectFutureOccurrencesForUpdate(eq(61L), any())).thenReturn(Collections.emptyList());
        cn.updateFuture(ACTOR, "op", customFuture("19:00", null, "2027-03-21"));
        assertEquals(Instant.parse("2027-03-21T11:00:00Z"), occurrenceInstants(1).get(0));
    }

    @Test
    void seriesListAndDetailReturnTheStoredZone() {
        ClubEventOpsServiceImpl service = service(Instant.parse("2027-03-01T02:00:00Z"));
        when(mapper.selectActiveSeriesByClub(CLUB)).thenReturn(Collections.singletonList(series("America/Los_Angeles")));
        when(mapper.selectActiveSeriesByIdAndClub(61L, CLUB)).thenReturn(series("America/Los_Angeles"));
        when(mapper.selectFutureOccurrences(eq(61L), eq(CLUB), any())).thenReturn(
                Arrays.asList(laOccurrence(1, "2027-03-07", "19:00"), laOccurrence(2, "2027-03-14", "19:00")));
        assertEquals("America/Los_Angeles", service.listSeries(ACTOR, CLUB).get(0).getTimezone());
        com.chengyinhub.business.domain.vo.ClubEventSeriesView detail = service.getSeries(ACTOR, CLUB, 61L);
        assertEquals("America/Los_Angeles", detail.getTimezone());
        assertEquals("19:00", detail.getStartTime());
        assertEquals(Arrays.asList("2027-03-07", "2027-03-14"), detail.getFutureDates());
    }
}
