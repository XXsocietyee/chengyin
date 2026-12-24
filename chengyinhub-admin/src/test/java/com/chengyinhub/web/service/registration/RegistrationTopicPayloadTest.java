package com.chengyinhub.web.service.registration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.service.ICmsRegistrationScanService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.service.IRefundService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.support.RegistrationCancellationReadService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** 报名详情和三个列表的返回只带玩家用得到的主题字段。 */
class RegistrationTopicPayloadTest {
    private static final String INTERNAL = "INTERNAL_VALUE";
    private static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();

    @Test void detailKeepsInternalFieldsOut() throws Exception { clean(application().getRegistrationDetail(100L, "5")); }

    @Test void joinDetailKeepsInternalFieldsOut() throws Exception { clean(application().getJoinRegistrationDetail(100L, "100")); }

    @Test void orderListKeepsInternalFieldsOut() throws Exception { clean(application().myRegistrationList(100L, "3", "0", null)); }

    @Test void joinedListKeepsInternalFieldsOut() throws Exception { clean(application().myJoined(100L)); }

    /** 先确认主题真的带回来了。 */
    private static void clean(AjaxResult result) throws Exception {
        assertEquals(200, result.get(AjaxResult.CODE_TAG), String.valueOf(result.get(AjaxResult.MSG_TAG)));
        assertNotNull(result.get(AjaxResult.DATA_TAG));
        String sent = JSON.writeValueAsString(result);
        assertTrue(sent.contains("TOPIC_TITLE"), sent);
        assertFalse(sent.contains(INTERNAL), sent);
    }

    private static RegistrationQueryApplication application() {
        CmsTopic topic = new CmsTopic();
        topic.setId(50L);
        topic.setMemberId(200L);
        topic.setName("TOPIC_TITLE");
        topic.setRouteGraphJson(internal("edges"));
        topic.setPublishedRouteGraphJson(internal("nodes"));
        topic.setJourneyRulesJson(internal("diceRun"));
        topic.setJourneyStoryJson(internal("ending"));
        topic.setThemeRuntimeConfigJson(internal("items"));
        topic.setPublishedThemeRuntimeConfigJson(internal("items"));
        CmsRegistration row = new CmsRegistration();
        row.setId(5L);
        row.setMemberId(100L);
        row.setOwnerType(1L);
        row.setOwnerId(50L);
        row.setRegistrationStatus(2);
        row.setCreateTime(new Date());

        ICmsRegistrationService registrations = mock(ICmsRegistrationService.class);
        when(registrations.selectCmsRegistrationById(5L)).thenReturn(row);
        when(registrations.selectCmsRegistrationList(any()))
                .thenReturn(new ArrayList<>(Arrays.asList(row)), new ArrayList<>());
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicById(50L)).thenReturn(topic);
        IRefundService refunds = mock(IRefundService.class);
        when(refunds.selectRefundList(any())).thenReturn(new ArrayList<>());
        IOmsTicketService tickets = mock(IOmsTicketService.class);
        when(tickets.selectOmsTicketList(any())).thenReturn(new ArrayList<>());
        ICmsRegistrationScanService scans = mock(ICmsRegistrationScanService.class);
        when(scans.selectCmsRegistrationScanList(any())).thenReturn(new ArrayList<>());

        RegistrationQueryApplication app = new RegistrationQueryApplication();
        ReflectionTestUtils.setField(app, "registrationService", registrations);
        ReflectionTestUtils.setField(app, "topicService", topics);
        ReflectionTestUtils.setField(app, "refundService", refunds);
        ReflectionTestUtils.setField(app, "omsTicketService", tickets);
        ReflectionTestUtils.setField(app, "registrationScanService", scans);
        ReflectionTestUtils.setField(app, "umsMemberService", mock(IUmsMemberService.class));
        ReflectionTestUtils.setField(app, "cancellationReadService", mock(RegistrationCancellationReadService.class));
        return app;
    }

    private static String internal(String key) { return "{\"" + key + "\":[{\"value\":\"" + INTERNAL + "\"}]}"; }
}
