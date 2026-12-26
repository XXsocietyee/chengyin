package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.RegistrationSeatInvitation;
import com.chengyinhub.business.domain.vo.SeatInvitationVO;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.RegistrationSeatInvitationMapper;
import com.chengyinhub.business.mapper.RegistrationSeatInvitationRequestMapper;
import com.chengyinhub.business.mapper.RegistrationSeatMapper;
import com.chengyinhub.business.service.impl.RegistrationSeatInvitationServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 同伴席位(受让人「我的票」卡面,GET /api/play/seat-invitations/mine):原单下单时复制的当地时区
 * 与可用截止的 UTC 时刻。只在时区已知时下发;原字段不变;一页一次查询。
 */
class SeatInvitationRecipientTimezoneTest {

    private static final Date WINTER = new Date(1_798_761_600_000L); // 2027-01-01T00:00:00Z = 洛杉矶 12-31 16:00 PST
    private static final Date SUMMER = new Date(1_814_400_000_000L); // 2027-07-01T00:00:00Z = 洛杉矶 06-30 17:00 PDT
    private static final String LA = "America/Los_Angeles";
    private static final long FRIEND = 99L;

    private final ObjectMapper json = new ObjectMapper();
    private CmsRegistrationMapper registrations;
    private RegistrationSeatInvitationMapper invitations;
    private RegistrationSeatInvitationServiceImpl service;

    @BeforeEach
    void setUp() {
        registrations = mock(CmsRegistrationMapper.class);
        invitations = mock(RegistrationSeatInvitationMapper.class);
        service = new RegistrationSeatInvitationServiceImpl(registrations, mock(CmsActivityMapper.class),
                mock(CmsTopicMapper.class), mock(RegistrationSeatMapper.class), invitations,
                mock(RegistrationSeatInvitationRequestMapper.class), mock(IMarketingGiftPlayEligibility.class),
                "test-secret", 24L);
        List<RegistrationSeatInvitation> claimed = new ArrayList<>();
        claimed.add(seat(501L, 31L));
        claimed.add(seat(502L, 32L));
        claimed.add(seat(503L, 33L));
        when(invitations.selectClaimedByRecipient(FRIEND)).thenReturn(claimed);
        when(registrations.selectCmsRegistrationById(31L)).thenReturn(order(31L, WINTER));
        when(registrations.selectCmsRegistrationById(32L)).thenReturn(order(32L, SUMMER));
        when(registrations.selectCmsRegistrationById(33L)).thenReturn(order(33L, WINTER));
    }

    private static RegistrationSeatInvitation seat(long id, long registrationId) {
        RegistrationSeatInvitation row = new RegistrationSeatInvitation();
        row.setId(id);
        row.setRegistrationId(registrationId);
        row.setSeatNo(2);
        row.setGeneration(1);
        row.setOwnerMemberId(51L);
        row.setOwnerType(2L);
        row.setOwnerId(61L);
        row.setStatus(RegistrationSeatInvitation.STATUS_CLAIMED);
        row.setInviteeMemberId(FRIEND);
        row.setExpiresAt(new Date(System.currentTimeMillis() + 86_400_000L));
        row.setClaimedAt(new Date(1_790_000_000_000L));
        return row;
    }

    private static CmsRegistration order(long id, Date until) {
        CmsRegistration order = new CmsRegistration();
        order.setId(id);
        order.setExpiresAt(until);
        return order;
    }

    private static CmsRegistration zone(long id, String timezone) {
        CmsRegistration row = new CmsRegistration();
        row.setId(id);
        row.setTimezone(timezone);
        return row;
    }

    @Test
    void recipientSeatsCarryTheOrderZoneAndTheUtcUsableUntilInWinterAndSummer() {
        when(registrations.selectRegistrationTimezones(any())).thenReturn(Arrays.asList(zone(31L, LA), zone(32L, LA)));

        List<SeatInvitationVO> seats = service.recipientSeats(FRIEND);

        ObjectNode winter = json.valueToTree(seats.get(0));
        assertEquals(LA, winter.get("timezone").textValue());
        assertEquals("2027-01-01T00:00:00Z", winter.get("usableUntilUtc").textValue());
        ObjectNode summer = json.valueToTree(seats.get(1));
        assertEquals("2027-07-01T00:00:00Z", summer.get("usableUntilUtc").textValue());
        ObjectNode unknown = json.valueToTree(seats.get(2));
        assertFalse(unknown.has("timezone") || unknown.has("usableUntilUtc"), "单上没有时区:不下发,不猜");
        verify(registrations, times(1)).selectRegistrationTimezones(any(Collection.class));
    }

    @Test
    void existingFieldsStayAndAnUnreadableZoneMeansUnknown() {
        ObjectNode before = json.valueToTree(service.recipientSeats(FRIEND).get(0));
        when(registrations.selectRegistrationTimezones(any())).thenReturn(Arrays.asList(zone(31L, LA)));
        ObjectNode after = json.valueToTree(service.recipientSeats(FRIEND).get(0));
        after.remove(Arrays.asList("timezone", "usableUntilUtc"));
        before.remove("serverNow");
        after.remove("serverNow");
        assertEquals(before, after, "原字段逐个不变");

        when(registrations.selectRegistrationTimezones(any())).thenThrow(new IllegalStateException("column missing"));
        SeatInvitationVO degraded = service.recipientSeats(FRIEND).get(0);
        assertNull(degraded.getTimezone());
        assertNull(degraded.getUsableUntilUtc());
        assertEquals(WINTER, degraded.getUsableUntil());
    }

    @Test
    void onlyTheRecipientViewCarriesTheZoneAndOthersAreRefusedAsToday() {
        when(registrations.selectRegistrationTimezones(any())).thenReturn(Arrays.asList(zone(31L, LA)));
        when(invitations.selectById(501L)).thenReturn(seat(501L, 31L));
        SeatInvitationVO status = service.status(FRIEND, 501L);
        assertNull(status.getTimezone(), "状态查询今天不带可用截止,也不带时区");
        assertNull(status.getUsableUntil());
        assertThrows(com.chengyinhub.common.exception.ServiceException.class, () -> service.status(12L, 501L));
        assertEquals(0, service.recipientSeats(12L).size(), "别人领的席位不在自己的票里");
        verify(registrations, times(0)).selectRegistrationTimezones(org.mockito.ArgumentMatchers.argThat(ids -> ids.isEmpty()));
        verify(invitations, times(1)).selectClaimedByRecipient(anyLong());
    }
}
