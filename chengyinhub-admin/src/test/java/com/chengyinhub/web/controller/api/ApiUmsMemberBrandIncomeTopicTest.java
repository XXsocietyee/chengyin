package com.chengyinhub.web.controller.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IUmsMemberBalanceDetailService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.pagehelper.PageHelper;
import java.math.BigDecimal;
import java.util.Collections;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** 收益列表里的主题只带列表用得到的字段。 */
class ApiUmsMemberBrandIncomeTopicTest {
    @AfterEach void tidy() { RequestContextHolder.resetRequestAttributes(); PageHelper.clearPage(); }

    @Test void theListKeepsAuthoringFieldsOut() throws Exception {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
        CmsTopic topic = new CmsTopic();
        topic.setId(50L); topic.setMemberId(200L); topic.setName("TOPIC_TITLE");
        topic.setRouteGraphJson("{\"edges\":[{\"value\":\"INTERNAL_VALUE\"}]}");
        topic.setPublishedRouteGraphJson("{\"nodes\":[{\"value\":\"INTERNAL_VALUE\"}]}");
        topic.setJourneyRulesJson("{\"diceRun\":[{\"value\":\"INTERNAL_VALUE\"}]}");
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicList(any())).thenReturn(Collections.singletonList(topic));
        IUmsMemberBalanceDetailService income = mock(IUmsMemberBalanceDetailService.class);
        when(income.selectIncomeByEventTypeAndEventId(any(), any(), any())).thenReturn(BigDecimal.ONE);
        ApiUmsMemberController controller = spy(new ApiUmsMemberController());
        doReturn(100L).when(controller).getAppUserId();
        ReflectionTestUtils.setField(controller, "cmsTopicService", topics);
        ReflectionTestUtils.setField(controller, "umsMemberBalanceDetailService", income);

        AjaxResult result = controller.getBrandIncomeList();

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        String sent = new ObjectMapper().findAndRegisterModules().writeValueAsString(result);
        assertTrue(sent.contains("TOPIC_TITLE"), sent);
        assertFalse(sent.contains("INTERNAL_VALUE"), sent);
    }
}
