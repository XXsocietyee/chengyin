package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsRegistrationScan;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsRegistrationScanService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IRefundService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.impl.CmsRegistrationServiceImpl;
import com.chengyinhub.common.constant.PurchaseKind;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import com.chengyinhub.web.service.registration.RegistrationQueryApplication;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 自玩通行证一键开局后订单不再写「未开始」:/list、/my-joined、/info 三处玩家读面带 playStartedAt。
 * 真实 controller → RegistrationQueryApplication → CmsRegistrationServiceImpl,只替身 mapper 与旁支服务。
 * 会话/节点进度/付款前旧局的 SQL 口径见 P0CrossAccountMySqlIT(真 MySQL)。
 */
class RegistrationPlayStartedAtTest {
    private static final long ME = 100L;
    private final CmsRegistrationMapper mapper = mock(CmsRegistrationMapper.class);
    private RegistrationQueryApplication query;

    private ApiRegistrationController wired() {
        CmsRegistrationServiceImpl registrations = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(registrations, "cmsRegistrationMapper", mapper);
        ApiRegistrationController controller = spy(new ApiRegistrationController());
        query = new RegistrationQueryApplication();
        ReflectionTestUtils.setField(controller, "registrationQueryApplication", query);
        IRefundService refunds = mock(IRefundService.class);
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        ICmsTopicService topics = mock(ICmsTopicService.class);
        ReflectionTestUtils.setField(query, "registrationService", registrations);
        ReflectionTestUtils.setField(query, "topicService", topics);
        ReflectionTestUtils.setField(query, "activityService", mock(ICmsActivityService.class));
        ReflectionTestUtils.setField(query, "refundService", refunds);
        ReflectionTestUtils.setField(query, "omsTicketService", tickets);
        when(refunds.selectRefundList(any())).thenReturn(new ArrayList<>());
        when(tickets.selectOmsTicketList(any())).thenReturn(new ArrayList<>());
        doReturn(ME).when(controller).getAppUserId();
        CmsTopic topic = new CmsTopic(); topic.setId(10L); topic.setMemberId(200L); topic.setEndDate(new Date());
        when(topics.selectCmsTopicById(10L)).thenReturn(topic);
        return controller;
    }

    private static CmsRegistration pass(long id) {
        CmsRegistration r = new CmsRegistration();
        r.setId(id); r.setMemberId(ME); r.setOwnerType(1L); r.setOwnerId(10L);
        r.setPurchaseKind(PurchaseKind.SELF_PLAY_PASS); r.setCreateTime(new Date());
        return r;
    }

    private static CmsRegistration eventTicket(long id) {
        CmsRegistration r = pass(id);
        r.setOwnerType(2L); r.setOwnerId(30L); r.setPurchaseKind(PurchaseKind.GUIDED_TICKET);
        return r;
    }

    private static CmsRegistration fact(long id, Date at) {
        CmsRegistration r = new CmsRegistration(); r.setId(id); r.setPlayStartedAt(at); return r;
    }

    @SuppressWarnings("unchecked")
    private static Collection<Long> ids(ArgumentCaptor<Collection> captor) { return captor.getValue(); }

    @Test
    void listSetsStartedPassesWithOneQueryPerPageAndLeavesOthersEmpty() throws Exception {
        ApiRegistrationController controller = wired();
        Date tapped = new Date(1_798_000_000_000L);
        CmsRegistration started = pass(1L), untouched = pass(2L), ticket = eventTicket(3L);
        when(mapper.selectCmsRegistrationList(any())).thenReturn(new ArrayList<>(List.of(started, untouched, ticket)));
        when(mapper.selectPlayStartedAt(eq(ME), any())).thenReturn(List.of(fact(1L, tapped), fact(2L, null)));

        TableDataInfo page = (TableDataInfo) controller.myRegistrationList("3", "0", null).get(AjaxResult.DATA_TAG);

        assertEquals(3, page.getRows().size());
        assertEquals(tapped, started.getPlayStartedAt(), "一键开局(有局,无扫码)= 已开始");
        assertNull(started.getFirstSuccessfulScanAt(), "扫码事实不被改写");
        assertNull(untouched.getPlayStartedAt(), "没有局也没有进度 = null");
        assertNull(ticket.getPlayStartedAt(), "活动票不带值");
        ArgumentCaptor<Collection> asked = ArgumentCaptor.forClass(Collection.class);
        verify(mapper, times(1)).selectPlayStartedAt(eq(ME), asked.capture());
        assertEquals(Set.of(1L, 2L), new HashSet<>(ids(asked)), "一页两张通行证只查一次,活动票不进查询");

        // 与 firstSuccessfulScanAt 同格式;没有值的行不下发该键(三处读面一致,商家/后台读面从不回填)。
        started.setFirstSuccessfulScanAt(tapped);
        ObjectMapper json = new ObjectMapper();
        Map<?, ?> startedJson = json.readValue(json.writeValueAsString(started), Map.class);
        assertEquals(startedJson.get("firstSuccessfulScanAt"), startedJson.get("playStartedAt"));
        assertTrue(String.valueOf(startedJson.get("playStartedAt")).matches("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}"));
        assertFalse(json.readValue(json.writeValueAsString(ticket), Map.class).containsKey("playStartedAt"));
        assertFalse(json.readValue(json.writeValueAsString(untouched), Map.class).containsKey("playStartedAt"));
    }

    @Test
    void myJoinedAndDetailCarryTheSameFieldForTheSignedInMember() {
        ApiRegistrationController controller = wired();
        Date tapped = new Date(1_798_000_000_000L);
        CmsRegistration joined = pass(1L);
        when(mapper.selectCmsRegistrationList(any())).thenReturn(new ArrayList<>(List.of(joined)), new ArrayList<>());
        when(mapper.selectPlayStartedAt(eq(ME), any())).thenReturn(List.of(fact(1L, tapped)));
        controller.myJoined();
        assertEquals(tapped, joined.getPlayStartedAt());

        ICmsRegistrationScanService scans = mock(ICmsRegistrationScanService.class);
        IUmsMemberService members = mock(IUmsMemberService.class);
        ReflectionTestUtils.setField(query, "registrationScanService", scans);
        ReflectionTestUtils.setField(query, "umsMemberService", members);
        ReflectionTestUtils.setField(query, "cancellationReadService",
                mock(com.chengyinhub.business.service.support.RegistrationCancellationReadService.class));
        when(scans.selectCmsRegistrationScanList(any())).thenReturn(new ArrayList<CmsRegistrationScan>());
        when(members.selectUmsMemberById(200L)).thenReturn(new UmsMember());
        CmsRegistration detail = pass(5L);
        when(mapper.selectCmsRegistrationById(5L)).thenReturn(detail);
        when(mapper.selectPlayStartedAt(eq(ME), any())).thenReturn(List.of(fact(5L, tapped)));
        AjaxResult info = controller.getRegistrationDetail("5");
        assertEquals(200, info.get("code"));
        assertEquals(tapped, ((CmsRegistration) info.get(AjaxResult.DATA_TAG)).getPlayStartedAt());
        verify(mapper, never()).selectPlayStartedAt(longThat(id -> id != ME), any());
    }

    @Test
    void readFailureLeavesTheFieldEmptyAndTheListStillAnswers() {
        ApiRegistrationController controller = wired();
        CmsRegistration a = pass(1L), b = pass(2L);
        when(mapper.selectCmsRegistrationList(any())).thenReturn(new ArrayList<>(List.of(a, b)));
        when(mapper.selectPlayStartedAt(anyLong(), any())).thenThrow(new IllegalStateException("db down"));
        AjaxResult res = controller.myRegistrationList("1", null, null);
        assertEquals(200, res.get("code"));
        assertEquals(2, ((TableDataInfo) res.get(AjaxResult.DATA_TAG)).getRows().size());
        assertNull(a.getPlayStartedAt()); assertNull(b.getPlayStartedAt());
        verify(mapper, times(1)).selectPlayStartedAt(anyLong(), any());
    }

    @Test
    void foreignOrNonPassRowsNeverReachTheQuery() {
        CmsRegistrationServiceImpl registrations = new CmsRegistrationServiceImpl();
        ReflectionTestUtils.setField(registrations, "cmsRegistrationMapper", mapper);
        CmsRegistration foreign = pass(1L); foreign.setMemberId(101L);
        CmsRegistration explore = pass(2L); explore.setPurchaseKind(PurchaseKind.EXPLORE_PASS);
        CmsRegistration guided = pass(3L); guided.setPurchaseKind(PurchaseKind.GUIDED_TICKET);
        CmsRegistration event = eventTicket(4L); event.setPlayStartedAt(new Date());
        registrations.attachPlayStartedAt(ME, new ArrayList<>(Arrays.asList(foreign, null, explore, guided, event)));
        registrations.attachPlayStartedAt(0L, List.of(pass(5L)));
        verify(mapper, never()).selectPlayStartedAt(anyLong(), any());
        assertNull(event.getPlayStartedAt(), "非自玩通行证行一律留空");
    }
}
