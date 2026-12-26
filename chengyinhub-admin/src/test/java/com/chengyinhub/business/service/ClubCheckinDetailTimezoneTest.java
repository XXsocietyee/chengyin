package com.chengyinhub.business.service;

import com.chengyinhub.business.access.club.ClubAccessContext;
import com.chengyinhub.business.access.club.ClubRoleCode;
import com.chengyinhub.business.access.club.IClubAccessService;
import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.vo.ClubCustomerVO;
import com.chengyinhub.business.mapper.ClubCrmMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.service.impl.ClubCrmAppServiceImpl;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** /api/club/crm/checkin/detail:订单下单时复制的当地时区与场次开始的 UTC 时刻;只在时区已知时下发。 */
class ClubCheckinDetailTimezoneTest {

    private static final Long CLUB = 42L;
    private static final Long OWNER = 7L;
    private static final Long CHECKIN = 9L;
    private static final Long OUTSIDER = 11L;
    private static final Date WINTER = new Date(1_798_761_600_000L); // 2027-01-01T00:00:00Z = 洛杉矶 12-31 16:00 PST
    private static final Date SUMMER = new Date(1_814_400_000_000L); // 2027-07-01T00:00:00Z = 洛杉矶 06-30 17:00 PDT
    private static final String LA = "America/Los_Angeles";

    private final ObjectMapper json = new ObjectMapper();
    private ClubCrmAppServiceImpl service;
    private ClubCrmMapper mapper;
    private CmsRegistrationMapper registrations;

    @BeforeEach
    void setUp() {
        service = new ClubCrmAppServiceImpl();
        mapper = mock(ClubCrmMapper.class);
        registrations = mock(CmsRegistrationMapper.class);
        IClubService clubService = mock(IClubService.class);
        IClubMemberService memberService = mock(IClubMemberService.class);
        IClubAccessService accessService = mock(IClubAccessService.class);
        ReflectionTestUtils.setField(service, "clubCrmMapper", mapper);
        ReflectionTestUtils.setField(service, "piiCryptoService", new com.chengyinhub.business.security.PiiCryptoService("", ""));
        ReflectionTestUtils.setField(service, "clubService", clubService);
        ReflectionTestUtils.setField(service, "clubMemberService", memberService);
        ReflectionTestUtils.setField(service, "clubAccessService", accessService);
        Club club = new Club();
        club.setId(CLUB);
        club.setMemberId(OWNER);
        when(clubService.selectClubById(CLUB)).thenReturn(club);
        when(memberService.canGovernClub(any(Club.class), eq(OWNER))).thenReturn(true);
        when(accessService.resolve(eq(OWNER), eq(CLUB), any())).thenReturn(context(OWNER, ClubRoleCode.CLUB_OWNER));
        when(accessService.resolve(eq(CHECKIN), eq(CLUB), any())).thenReturn(context(CHECKIN, ClubRoleCode.EVENT_CHECKIN));
        when(accessService.resolve(eq(OUTSIDER), eq(CLUB), any()))
                .thenReturn(new ClubAccessContext(OUTSIDER, CLUB, OWNER, null, Collections.emptySet()));
    }

    private ClubAccessContext context(Long principal, String roleCode) {
        return new ClubAccessContext(principal, CLUB, OWNER, null, Collections.singleton(roleCode));
    }

    private void stubRow(long registrationId, Date sessionTime, String storedZone) {
        ClubCustomerVO.RawCheckinRow raw = new ClubCustomerVO.RawCheckinRow();
        raw.setDisplayName("林夏");
        raw.setPhone("13812345621");
        raw.setPaymentStatus(2);
        raw.setVerificationStatus(0);
        raw.setSessionTime(sessionTime);
        raw.setSessionId(88L);
        when(mapper.selectCheckinDetail(CLUB, registrationId)).thenReturn(raw);
        CmsRegistration zone = new CmsRegistration();
        zone.setId(registrationId);
        zone.setTimezone(storedZone);
        when(registrations.selectRegistrationTimezones(eq(Collections.singletonList(registrationId))))
                .thenReturn(storedZone == null ? Collections.emptyList() : Arrays.asList(zone));
    }

    @Test
    void theOrderZoneAndTheUtcSessionStartAreGivenInWinterAndSummer() {
        ReflectionTestUtils.setField(service, "registrationZones", registrations);
        stubRow(501L, WINTER, LA);
        stubRow(502L, SUMMER, LA);

        ObjectNode winter = json.valueToTree(service.checkinDetail(OWNER, CLUB, 501L));
        assertEquals(LA, winter.get("timezone").textValue());
        assertEquals("2027-01-01T00:00:00Z", winter.get("startAtUtc").textValue());
        ObjectNode summer = json.valueToTree(service.checkinDetail(OWNER, CLUB, 502L));
        assertEquals("2027-07-01T00:00:00Z", summer.get("startAtUtc").textValue());
        verify(registrations, times(1)).selectRegistrationTimezones(eq(Collections.singletonList(501L)));
    }

    @Test
    void anOrderWithoutAStoredZoneGetsNeitherFieldAndOthersAreUnchanged() {
        stubRow(501L, WINTER, LA);
        ObjectNode before = json.valueToTree(service.checkinDetail(OWNER, CLUB, 501L));
        assertFalse(before.has("timezone") || before.has("startAtUtc"), "未装配 = 与今天相同");

        ReflectionTestUtils.setField(service, "registrationZones", registrations);
        stubRow(503L, WINTER, null);
        ObjectNode unknown = json.valueToTree(service.checkinDetail(OWNER, CLUB, 503L));
        assertFalse(unknown.has("timezone") || unknown.has("startAtUtc"), "单上没有时区:不下发,不猜");

        ObjectNode after = json.valueToTree(service.checkinDetail(OWNER, CLUB, 501L));
        after.remove(Arrays.asList("timezone", "startAtUtc"));
        assertEquals(before, after, "原字段(含裁过的手机号、退款按钮)逐个不变");
    }

    @Test
    void rolesAreUnchangedAndAnUnreadableZoneDoesNotBreakTheDetail() {
        ReflectionTestUtils.setField(service, "registrationZones", registrations);
        stubRow(501L, WINTER, LA);
        ClubCustomerVO.CheckinDetail checker = service.checkinDetail(CHECKIN, CLUB, 501L);
        assertEquals(LA, checker.getTimezone(), "核销员今天看得到场次时刻,同样看得到时区");
        assertFalse(checker.isCanRefund());

        assertThrows(ServiceException.class, () -> service.checkinDetail(OUTSIDER, CLUB, 501L));
        verify(registrations, times(1)).selectRegistrationTimezones(eq(Collections.singletonList(501L)));

        when(registrations.selectRegistrationTimezones(any())).thenThrow(new IllegalStateException("column missing"));
        ClubCustomerVO.CheckinDetail degraded = service.checkinDetail(OWNER, CLUB, 501L);
        assertEquals(null, degraded.getTimezone());
        assertEquals(null, degraded.getStartAtUtc());
    }
}
