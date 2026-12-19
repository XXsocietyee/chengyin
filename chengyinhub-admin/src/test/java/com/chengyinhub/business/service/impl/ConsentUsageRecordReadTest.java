package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AgreementDocument;
import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.service.IAgreementDocumentService;
import com.chengyinhub.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** routes-v11 usage-records:本人 app_launch 同意记录只读,字段对齐 iOS Core/UsageConsentRead.swift。 */
class ConsentUsageRecordReadTest {

    private final ConsentRecordMapper mapper = mock(ConsentRecordMapper.class);
    private final IAgreementDocumentService docs = mock(IAgreementDocumentService.class);
    private final ISysConfigService config = mock(ISysConfigService.class);

    private ConsentRecordServiceImpl service() {
        ConsentRecordServiceImpl s = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(s, "consentRecordMapper", mapper);
        ReflectionTestUtils.setField(s, "agreementDocumentService", docs);
        ReflectionTestUtils.setField(s, "configService", config);
        return s;
    }

    private static ConsentRecord record(long id, String type, String version, String event) {
        ConsentRecord r = new ConsentRecord();
        r.setId(id);
        r.setMemberId(7L);
        r.setDocType(type);
        r.setDocVersion(version);
        r.setScene("app_launch");
        r.setEventType(event);
        r.setRequestId("req-" + id);
        r.setOccurredAt(new Date(1_766_000_000_000L + id));
        r.setIpAddress("10.0.0.1");
        return r;
    }

    @Test
    void flagDefaultsOff() {
        assertFalse(service().usageRecordsEnabled());
        when(config.selectConfigByKey(ConsentRecordServiceImpl.USAGE_RECORDS_FLAG_KEY)).thenReturn("true");
        assertTrue(service().usageRecordsEnabled());
    }

    @Test
    @SuppressWarnings("unchecked")
    void pageCarriesOwnerAndIosEnvelope() {
        List<ConsentRecord> rows = new ArrayList<>();
        rows.add(record(12, "privacy_policy", "v2.1", "AGREE"));
        rows.add(record(5, "user_service_agreement", "v2.2", "REVOKE"));
        when(mapper.selectAppLaunchHistory(7L, 0L, 51)).thenReturn(rows);

        Map<String, Object> page = service().usageRecordPage(7L, 0L);

        assertEquals(7L, page.get("accountId"));
        assertEquals("app_launch", page.get("scene"));
        assertEquals(true, page.get("readOnly"));
        assertEquals("UNPROVEN", page.get("nativeMarketBinding"));
        assertNull(page.get("nextBeforeId"));
        List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("items");
        assertEquals(2, items.size());
        assertEquals(12L, items.get(0).get("id"));
        assertEquals(1_766_000_000_012L, items.get(0).get("occurredAt"));
        assertFalse(items.get(0).containsKey("ipAddress"), "不回显 IP");
    }

    @Test
    void fullPageSetsNextBeforeIdToLastItem() {
        List<ConsentRecord> rows = new ArrayList<>();
        for (long id = 200; id > 149; id--) rows.add(record(id, "privacy_policy", "v2.1", "AGREE"));
        when(mapper.selectAppLaunchHistory(7L, 201L, 51)).thenReturn(rows);
        Map<String, Object> page = service().usageRecordPage(7L, 201L);
        assertEquals(50, ((List<?>) page.get("items")).size());
        assertEquals(151L, page.get("nextBeforeId"));
    }

    @Test
    void anonymousNeverQueries() {
        assertThrows(IllegalArgumentException.class, () -> service().usageRecordPage(0L, 0L));
        assertThrows(IllegalArgumentException.class, () -> service().usageRecordOriginal(null, "req-1"));
        verify(mapper, never()).selectAppLaunchHistory(org.mockito.ArgumentMatchers.any(), anyLong(), anyInt());
    }

    @Test
    void originalOfAnotherMemberIsNull() {
        when(mapper.selectAppLaunchByRequestId(8L, "req-12")).thenReturn(null);
        assertNull(service().usageRecordOriginal(8L, "req-12"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void originalReturnsPublishedSourceThroughLegacyAlias() {
        when(mapper.selectAppLaunchByRequestId(7L, "req-12")).thenReturn(record(12, "privacy_policy", "v2.1", "AGREE"));
        when(mapper.selectLatest(7L, "privacy_policy", "app_launch")).thenReturn(record(20, "privacy_policy", "v2.1", "AGREE"));
        AgreementDocument doc = new AgreementDocument();
        doc.setDocType("privacy");
        doc.setVersion("v2.1");
        doc.setTitle("隐私政策");
        doc.setContent("正文");
        doc.setStatus(1);
        doc.setPublishTime(new Date(1_700_000_000_000L));
        when(docs.byTypeAndVersion("privacy", "v2.1")).thenReturn(doc);

        Map<String, Object> view = service().usageRecordOriginal(7L, "req-12");

        assertEquals(20L, view.get("latestRecordId"));
        Map<String, Object> d = (Map<String, Object>) view.get("document");
        assertEquals("privacy_policy", d.get("docType"), "docType 回原记录口径,iOS 逐字比对");
        assertEquals("v2.1", d.get("version"));
        assertEquals("SOURCE_AVAILABLE", d.get("availability"));
        assertEquals(1_700_000_000_000L, d.get("publishedAt"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void documentAvailabilityNeverInventsText() {
        ConsentRecordServiceImpl s = service();
        ConsentRecord r = record(3, "user_service_agreement", "v2.2", "AGREE");

        when(docs.byTypeAndVersion(anyString(), anyString())).thenReturn(null);
        when(docs.hasType(anyString())).thenReturn(false);
        Map<String, Object> missing = s.sourceDocument(r);
        assertEquals("MISSING", missing.get("availability"));
        assertFalse(missing.containsKey("content"));

        when(docs.hasType("user_agreement")).thenReturn(true);
        assertEquals("MISMATCH", s.sourceDocument(r).get("availability"));

        AgreementDocument draft = new AgreementDocument();
        draft.setStatus(0);
        draft.setTitle("用户服务协议");
        draft.setContent("草稿");
        when(docs.byTypeAndVersion("user_service_agreement", "v2.2")).thenReturn(draft);
        Map<String, Object> unpublished = s.sourceDocument(r);
        assertEquals("UNPUBLISHED", unpublished.get("availability"));
        assertFalse(unpublished.containsKey("title"));

        draft.setStatus(1);
        draft.setPublishTime(new Date());
        draft.setContent(" ");
        assertEquals("INCOMPLETE", s.sourceDocument(r).get("availability"));
    }
}
