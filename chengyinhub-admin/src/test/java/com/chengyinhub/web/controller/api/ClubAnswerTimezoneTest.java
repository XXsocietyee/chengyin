package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.domain.vo.ClubRegistrationRosterVO;
import com.chengyinhub.business.domain.vo.TopicContentRevisionView;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.IClubMemberService;
import com.chengyinhub.business.service.IClubService;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IGameSessionRuntimeService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IViewRegistrationService;
import com.chengyinhub.business.service.support.ClubEventTimezoneResolver;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * /api/club/topics 与 /api/club/topic-registrations:当地时区与 UTC 时刻(与 #963/#970/#979 同名同格式)。
 * 只在时区已知时下发;原字段、角色闸不变;一页一次查询。
 */
class ClubAnswerTimezoneTest {

    static final Date WINTER = new Date(1_798_761_600_000L); // 2027-01-01T00:00:00Z = 洛杉矶 12-31 16:00 PST
    static final Date SUMMER = new Date(1_814_400_000_000L); // 2027-07-01T00:00:00Z = 洛杉矶 06-30 17:00 PDT
    static final String LA = "America/Los_Angeles";
    private static final Long CLUB = 73L;
    private static final Long TOPIC = 77L;
    private static final Long OWNER = 9L;
    private static final Long ADMIN = 10L;

    private final ObjectMapper json = new ObjectMapper();
    private final CmsActivityMapper activityMapper = mock(CmsActivityMapper.class);
    private final CmsTopicMapper topicMapper = mock(CmsTopicMapper.class);

    private ClubEventTimezoneResolver resolver() {
        ClubEventTimezoneResolver resolver = new ClubEventTimezoneResolver(activityMapper);
        resolver.setTopicMapper(topicMapper);
        return resolver;
    }

    static TopicContentRevisionView frozen(Long topicId, String zone) {
        TopicContentRevisionView row = new TopicContentRevisionView();
        row.setTopicId(topicId);
        row.setPublicManifestJson("{\"contentGeography\":{\"schemaVersion\":1,\"countryCode\":\"US\",\"timezone\":\"" + zone + "\"}}");
        return row;
    }

    static Map<String, Object> eventZoneRow(long activityId, String eventZone) {
        Map<String, Object> row = new HashMap<>();
        row.put("activityId", activityId);
        row.put("eventTimezone", eventZone);
        row.put("seriesTimezone", null);
        return row;
    }

    // ---------------------------------------------------------------- /api/club/topics

    private static CmsTopic topic(Long id, Date start) {
        CmsTopic topic = new CmsTopic();
        topic.setId(id);
        topic.setName("路线" + id);
        topic.setStartDate(start);
        topic.setEndDate(new Date(start.getTime() + 3_600_000L));
        topic.setMemberId(OWNER);
        return topic;
    }

    private List<?> clubTopics(ClubEventTimezoneResolver resolver, Long viewer) {
        ApiClubController controller = spy(new ApiClubController());
        doReturn(viewer).when(controller).getAppUserId();
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        when(topicService.selectPublicCmsTopicList(any())).thenReturn(
                new ArrayList<>(Arrays.asList(topic(1L, WINTER), topic(2L, SUMMER), topic(3L, WINTER))));
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "gameSessionRuntimeService", mock(IGameSessionRuntimeService.class));
        ICmsRegistrationService registrationService = mock(ICmsRegistrationService.class);
        when(registrationService.selectCmsRegistrationList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "cmsRegistrationService", registrationService);
        IOmsTicketService ticketService = mock(IOmsTicketService.class);
        when(ticketService.selectOmsTicketList(any())).thenReturn(Collections.emptyList());
        ReflectionTestUtils.setField(controller, "omsTicketService", ticketService);
        ReflectionTestUtils.setField(controller, "cmsActivityService", mock(ICmsActivityService.class));
        IClubService clubService = mock(IClubService.class);
        Club activeClub = new Club();
        activeClub.setId(CLUB);
        activeClub.setStatus(1L);
        when(clubService.selectClubById(CLUB)).thenReturn(activeClub);
        ReflectionTestUtils.setField(controller, "clubService", clubService);
        ReflectionTestUtils.setField(controller, "clubMemberService", mock(IClubMemberService.class));
        if (resolver != null) ReflectionTestUtils.setField(controller, "clubEventZoneResolver", resolver);
        Club body = new Club();
        body.setId(CLUB);
        AjaxResult result = controller.topics(body);
        assertEquals(200, result.get("code"), String.valueOf(result.get("msg")));
        return (List<?>) result.get(AjaxResult.DATA_TAG);
    }

    @Test
    void clubTopicsCarryTheFrozenRouteZoneWithUtcMomentsInWinterAndSummer() {
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any()))
                .thenReturn(Arrays.asList(frozen(1L, LA), frozen(2L, LA)));
        List<?> rows = clubTopics(resolver(), null);

        ObjectNode winter = json.valueToTree(rows.get(0));
        assertEquals(LA, winter.get("timezone").textValue());
        assertEquals("2027-01-01T00:00:00Z", winter.get("startAtUtc").textValue());
        assertEquals("2027-01-01T01:00:00Z", winter.get("endAtUtc").textValue());
        ObjectNode summer = json.valueToTree(rows.get(1));
        assertEquals("2027-07-01T00:00:00Z", summer.get("startAtUtc").textValue());
        ObjectNode unknown = json.valueToTree(rows.get(2));
        assertFalse(unknown.has("timezone") || unknown.has("startAtUtc") || unknown.has("endAtUtc"),
                "路线没有冻结时区:三个字段都不下发");
        verify(topicMapper, times(1)).selectLatestContentRevisionManifestsByTopicIds(any(Collection.class));
        verify(topicMapper, never()).selectLatestContentRevisionHeader(any());
    }

    @Test
    void clubTopicsKeepEveryExistingFieldAndTheGuestProjection() {
        ObjectNode before = json.valueToTree(clubTopics(null, null).get(0));
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Arrays.asList(frozen(1L, LA)));
        ObjectNode after = json.valueToTree(clubTopics(resolver(), null).get(0));
        assertEquals(LA, after.get("timezone").textValue(), "游客今天能看开始时间,同样能看时区");
        after.remove(Arrays.asList("timezone", "startAtUtc", "endAtUtc"));
        assertEquals(before, after, "原字段逐个不变");
        assertNull(((CmsTopic) clubTopics(resolver(), null).get(0)).getMemberId(), "游客投影仍不带作者");
        assertEquals(OWNER, ((CmsTopic) clubTopics(resolver(), 5L).get(0)).getMemberId());
    }

    @Test
    void theTopicTimezoneIsNeverTakenFromARequestBody() throws Exception {
        CmsTopic parsed = json.readValue("{\"id\":1,\"timezone\":\"America/Los_Angeles\"}", CmsTopic.class);
        assertNull(parsed.getTimezone(), "只出不进:请求体里的时区一律不收");
    }

    @Test
    void theBatchRevisionReadIsOneStatementOverTheLatestRevisionOfEachTopic() throws Exception {
        Configuration configuration = new Configuration();
        configuration.getTypeAliasRegistry().registerAlias("CmsTopic", CmsTopic.class);
        String resource = "mapper/business/CmsTopicMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        Map<String, Object> param = new HashMap<>();
        param.put("topicIds", Arrays.asList(1L, 2L, 3L));
        String sql = configuration.getMappedStatement(
                        "com.chengyinhub.business.mapper.CmsTopicMapper.selectLatestContentRevisionManifestsByTopicIds")
                .getBoundSql(param).getSql().replaceAll("\\s+", " ").trim().toLowerCase();
        assertTrue(sql.contains("from cms_topic_content_revision r"), sql);
        assertTrue(sql.contains("in ( ? , ? , ? )") || sql.contains("in (?,?,?)") || sql.contains("in ( ?,?,? )")
                || sql.replace(" ", "").contains("in(?,?,?)"), sql);
        assertTrue(sql.contains("max(r2.revision_no)"), sql);
        assertFalse(sql.contains("content_contract") || sql.contains("draft"), "不读草稿:" + sql);
    }

    // ---------------------------------------------------------------- /api/club/topic-registrations

    private static CmsActivity session(Long id, Date start) {
        CmsActivity session = new CmsActivity();
        session.setId(id);
        session.setTopicId(TOPIC);
        session.setClubId(CLUB);
        session.setStartDate(start);
        return session;
    }

    private ClubRegistrationRosterVO roster(ClubEventTimezoneResolver resolver, Long viewer, boolean topicTicket) {
        ApiClubController controller = spy(new ApiClubController());
        doReturn(viewer).when(controller).getAppUserId();
        IClubService clubService = mock(IClubService.class);
        IClubMemberService memberService = mock(IClubMemberService.class);
        ICmsTopicService topicService = mock(ICmsTopicService.class);
        IOmsTicketService ticketService = mock(IOmsTicketService.class);
        IViewRegistrationService registrationService = mock(IViewRegistrationService.class);
        ICmsActivityService activityService = mock(ICmsActivityService.class);
        ReflectionTestUtils.setField(controller, "clubService", clubService);
        ReflectionTestUtils.setField(controller, "clubMemberService", memberService);
        ReflectionTestUtils.setField(controller, "cmsTopicService", topicService);
        ReflectionTestUtils.setField(controller, "omsTicketService", ticketService);
        ReflectionTestUtils.setField(controller, "viewRegistrationService", registrationService);
        ReflectionTestUtils.setField(controller, "cmsActivityService", activityService);
        if (resolver != null) ReflectionTestUtils.setField(controller, "clubEventZoneResolver", resolver);
        Club club = new Club();
        club.setId(CLUB);
        club.setMemberId(OWNER);
        when(clubService.selectClubById(CLUB)).thenReturn(club);
        when(memberService.canGovernClub(club, OWNER)).thenReturn(true);
        when(memberService.canGovernClub(club, ADMIN)).thenReturn(true);
        CmsTopic topic = new CmsTopic();
        topic.setId(TOPIC);
        topic.setClubId(CLUB);
        when(topicService.selectCmsTopicById(TOPIC)).thenReturn(topic);
        doReturn(Arrays.asList(session(501L, WINTER), session(502L, SUMMER), session(503L, WINTER)))
                .when(activityService).selectCmsActivityList(any());
        doAnswer(invocation -> {
            OmsTicket probe = invocation.getArgument(0);
            OmsTicket ticket = new OmsTicket();
            ticket.setName("标准票");
            ticket.setMode(1);
            if (!Long.valueOf(2L).equals(probe.getOwnerType())) {
                if (!topicTicket) return Collections.emptyList();
                ticket.setId(700L);
                ticket.setOwnerType(1L);
                ticket.setOwnerId(TOPIC);
                ticket.setSignupDeadline(SUMMER);
                return Collections.singletonList(ticket);
            }
            ticket.setId(600L + probe.getOwnerId());
            ticket.setOwnerType(2L);
            ticket.setOwnerId(probe.getOwnerId());
            ticket.setSignupDeadline(probe.getOwnerId() == 502L ? SUMMER : WINTER);
            return Collections.singletonList(ticket);
        }).when(ticketService).selectOmsTicketList(any());
        if (topicTicket) doAnswer(invocation -> {
            // 让主题票不被「母版无人报名」规则略过
            com.chengyinhub.business.domain.ViewRegistration one = new com.chengyinhub.business.domain.ViewRegistration();
            one.setId(1L);
            one.setMemberId(55L);
            return Collections.singletonList(one);
        }).when(registrationService).selectRosterSummaries(any());
        Map<String, Object> body = new HashMap<>();
        body.put("clubId", CLUB);
        body.put("topicId", TOPIC);
        AjaxResult result = controller.topicRegistrations(body);
        assertEquals(200, result.get("code"), String.valueOf(result.get("msg")));
        return (ClubRegistrationRosterVO) result.get(AjaxResult.DATA_TAG);
    }

    private void stubRosterZones() {
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(
                eventZoneRow(501L, LA), eventZoneRow(502L, LA), eventZoneRow(503L, null)));
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Collections.emptyList());
    }

    @Test
    void rosterTicketsCarryTheSessionZoneAndUtcDeadlineInWinterAndSummer() {
        stubRosterZones();
        ClubRegistrationRosterVO roster = roster(resolver(), OWNER, false);
        List<ClubRegistrationRosterVO.Ticket> tickets = roster.getOmsTicketList();

        ObjectNode winter = json.valueToTree(tickets.get(0));
        assertEquals(LA, winter.get("timezone").textValue());
        assertEquals("2027-01-01T00:00:00Z", winter.get("signupDeadlineUtc").textValue());
        ObjectNode summer = json.valueToTree(tickets.get(1));
        assertEquals("2027-07-01T00:00:00Z", summer.get("signupDeadlineUtc").textValue());
        ObjectNode unknown = json.valueToTree(tickets.get(2));
        assertFalse(unknown.has("timezone") || unknown.has("signupDeadlineUtc"), "场次与路线都没有时区:不下发");
        // 新字段一页一次批量读(场次标签原有的逐场 zoneOf 不在本改动范围内,照旧)。
        verify(activityMapper, times(1)).selectClubEventZonesByIds(any(Collection.class));
        verify(topicMapper, times(1)).selectLatestContentRevisionManifestsByTopicIds(any(Collection.class));
    }

    @Test
    void topicTicketsAndZonelessSessionsFallBackToTheFrozenRouteZone() {
        when(activityMapper.selectClubEventZonesByIds(any())).thenReturn(Arrays.asList(
                eventZoneRow(501L, "Europe/Berlin"), eventZoneRow(502L, null), eventZoneRow(503L, null)));
        when(topicMapper.selectLatestContentRevisionManifestsByTopicIds(any())).thenReturn(Arrays.asList(frozen(TOPIC, LA)));
        List<ClubRegistrationRosterVO.Ticket> tickets = roster(resolver(), OWNER, true).getOmsTicketList();

        assertEquals(LA, tickets.get(0).getTimezone(), "主题票认已发布路线冻结的时区");
        assertEquals("2027-07-01T00:00:00Z", tickets.get(0).getSignupDeadlineUtc());
        assertEquals("Europe/Berlin", tickets.get(1).getTimezone(), "场次自己的时区优先");
        assertEquals(LA, tickets.get(2).getTimezone());
        assertEquals(LA, tickets.get(3).getTimezone());
        verify(topicMapper, times(1)).selectLatestContentRevisionManifestsByTopicIds(any(Collection.class));
    }

    @Test
    void rosterExistingFieldsAndRolesAreUnchanged() {
        ClubRegistrationRosterVO plain = roster(null, OWNER, false);
        stubRosterZones();
        ClubRegistrationRosterVO zoned = roster(resolver(), OWNER, false);
        for (int i = 0; i < plain.getOmsTicketList().size(); i++) {
            ObjectNode before = json.valueToTree(plain.getOmsTicketList().get(i));
            ObjectNode after = json.valueToTree(zoned.getOmsTicketList().get(i));
            after.remove(Arrays.asList("timezone", "signupDeadlineUtc"));
            assertEquals(before, after, "原字段逐个不变");
        }
        assertTrue(zoned.isCanRefund(), "主理人仍可清退");
        ClubRegistrationRosterVO admin = roster(resolver(), ADMIN, false);
        assertFalse(admin.isCanRefund(), "管理员仍只读");
        assertEquals(LA, admin.getOmsTicketList().get(0).getTimezone(), "能看截止时间的管理员同样看得到时区");
    }
}
