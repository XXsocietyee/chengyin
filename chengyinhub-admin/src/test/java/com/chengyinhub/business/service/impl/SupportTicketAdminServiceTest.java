package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.mapper.CmsSupportTicketMapper;
import com.chengyinhub.business.mapper.PlayRunFeedbackMapper;
import com.chengyinhub.business.service.support.PlayRunFeedbackService;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** r17-L16 §7 后台工单 / 完局反馈：状态白名单、作用域 SQL、反馈列表过滤。 */
class SupportTicketAdminServiceTest {

    @Test
    void statusOnlyAcceptsZeroOneTwo() {
        CmsSupportTicketMapper mapper = mock(CmsSupportTicketMapper.class);
        CmsSupportTicketServiceImpl service = new CmsSupportTicketServiceImpl();
        ReflectionTestUtils.setField(service, "ticketMapper", mapper);
        when(mapper.updateCmsSupportTicketStatus(5L, 2)).thenReturn(1);
        assertEquals(1, service.updateTicketStatus(5L, 2));
        assertThrows(IllegalArgumentException.class, () -> service.updateTicketStatus(5L, 3));
        assertThrows(IllegalArgumentException.class, () -> service.updateTicketStatus(5L, -1));
        assertThrows(IllegalArgumentException.class, () -> service.updateTicketStatus(null, 1));
        verify(mapper, never()).updateCmsSupportTicketStatus(5L, 3);
        service.selectTicketList(null);
        verify(mapper).selectCmsSupportTicketList(any(CmsSupportTicket.class));
    }

    @Test
    void ticketSqlIsScopedAndListHidesSourceIp() throws Exception {
        Configuration configuration = new Configuration();
        String resource = "mapper/business/CmsSupportTicketMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        String ns = "com.chengyinhub.business.mapper.CmsSupportTicketMapper.";
        Map<String, Object> p = new HashMap<>();
        p.put("id", 5L); p.put("status", 1);
        String update = configuration.getMappedStatement(ns + "updateCmsSupportTicketStatus").getBoundSql(p).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertTrue(update.contains("where id = ?"), update);
        CmsSupportTicket q = new CmsSupportTicket();
        q.setStatus(0);
        String list = configuration.getMappedStatement(ns + "selectCmsSupportTicketList").getBoundSql(q).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertFalse(list.contains("source_ip"), list);
        assertTrue(list.contains("status = ?"), list);
    }

    @Test
    void feedbackListFiltersByTopicAndRevisionAndDropsBadCategory() throws Exception {
        PlayRunFeedbackMapper mapper = mock(PlayRunFeedbackMapper.class);
        PlayRunFeedbackService service = new PlayRunFeedbackService(mapper, null, null, null, null);
        service.adminList(7L, 3L, "place");
        verify(mapper).selectFeedbackList(7L, 3L, "PLACE");
        service.adminList(null, null, "DROP TABLE");
        verify(mapper).selectFeedbackList(null, null, null);

        Configuration configuration = new Configuration();
        String resource = "mapper/business/PlayRunFeedbackMapper.xml";
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        Map<String, Object> p = new HashMap<>();
        p.put("topicId", 7L); p.put("contentRevisionId", 3L); p.put("category", null);
        String list = configuration.getMappedStatement(
                "com.chengyinhub.business.mapper.PlayRunFeedbackMapper.selectFeedbackList").getBoundSql(p).getSql()
                .replaceAll("\\s+", " ").toLowerCase();
        assertTrue(list.contains("topic_id = ?") && list.contains("content_revision_id = ?"), list);
        assertFalse(list.contains("request_hash"), list);
    }
}
