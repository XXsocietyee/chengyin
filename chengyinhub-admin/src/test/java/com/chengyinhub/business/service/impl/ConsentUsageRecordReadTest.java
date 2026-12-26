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

    /**
     * #512:App 可按 compliance.accepted-versions 记下自己展示的版本(此处 v2.2,默认仍 v2.1)。
     * 只读路线必须原样显示这一版本,并取回 v2.2 的原文,不得换成默认版本的文档。
     */
    @Test
    @SuppressWarnings("unchecked")
    void appRecordWithItsOwnAcceptedVersionShowsThatVersionAndItsDocument() {
        ConsentRecord app = record(30, "privacy_policy", "v2.2", "AGREE");
        ConsentRecord miniProgram = record(29, "privacy_policy", "v2.1", "AGREE");
        List<ConsentRecord> rows = new ArrayList<>();
        rows.add(app);
        rows.add(miniProgram);
        when(mapper.selectAppLaunchHistory(7L, 0L, 51)).thenReturn(rows);
        when(mapper.selectAppLaunchByRequestId(7L, "req-30")).thenReturn(app);
        when(mapper.selectLatest(7L, "privacy_policy", "app_launch")).thenReturn(app);
        AgreementDocument current = new AgreementDocument();
        current.setDocType("privacy");
        current.setVersion("v2.1");
        current.setTitle("隐私政策 v2.1");
        current.setContent("默认版本正文");
        current.setStatus(1);
        current.setPublishTime(new Date(1_700_000_000_000L));
        AgreementDocument appVersion = new AgreementDocument();
        appVersion.setDocType("privacy");
        appVersion.setVersion("v2.2");
        appVersion.setTitle("隐私政策 v2.2");
        appVersion.setContent("App 版本正文");
        appVersion.setStatus(1);
        appVersion.setPublishTime(new Date(1_710_000_000_000L));
        when(docs.byTypeAndVersion("privacy", "v2.1")).thenReturn(current);
        when(docs.byTypeAndVersion("privacy", "v2.2")).thenReturn(appVersion);

        List<Map<String, Object>> items = (List<Map<String, Object>>) service().usageRecordPage(7L, 0L).get("items");
        assertEquals("v2.2", items.get(0).get("docVersion"), "App 记下的版本原样显示");
        assertEquals("v2.1", items.get(1).get("docVersion"), "小程序记下的默认版本不受影响");

        Map<String, Object> view = service().usageRecordOriginal(7L, "req-30");
        Map<String, Object> d = (Map<String, Object>) view.get("document");
        assertEquals("v2.2", d.get("version"));
        assertEquals("SOURCE_AVAILABLE", d.get("availability"));
        assertEquals("隐私政策 v2.2", d.get("title"));
        assertEquals("App 版本正文", d.get("content"), "取回的是 App 当时同意的版本,不是默认版本");
        assertEquals(1_710_000_000_000L, d.get("publishedAt"));
        assertEquals(30L, view.get("latestRecordId"));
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

    /** 新版本生效后旧版本停用(每种协议只有一个生效版本),当时同意旧版本的人仍要看到原文。 */
    @Test
    void retiredVersionStaysReadableButDraftsAndScheduledTextsDoNot() {
        AgreementDocument retired = new AgreementDocument();
        retired.setStatus(0);
        retired.setTitle("隐私政策 v2.1");
        retired.setContent("旧版正文");
        retired.setPublishTime(new Date(1_700_000_000_000L));
        when(docs.byTypeAndVersion("privacy", "v2.1")).thenReturn(retired);
        ConsentRecordServiceImpl s = service();
        ConsentRecord r = record(12, "privacy_policy", "v2.1", "AGREE");

        Map<String, Object> shown = s.sourceDocument(r);
        assertEquals("SOURCE_AVAILABLE", shown.get("availability"));
        assertEquals("旧版正文", shown.get("content"));
        assertEquals(1_700_000_000_000L, shown.get("publishedAt"));

        retired.setPublishTime(new Date(System.currentTimeMillis() + 86_400_000L));
        assertEquals("UNPUBLISHED", s.sourceDocument(r).get("availability"), "排期未到的文本不外发");
        retired.setPublishTime(null);
        Map<String, Object> draft = s.sourceDocument(r);
        assertEquals("UNPUBLISHED", draft.get("availability"));
        assertFalse(draft.containsKey("content"));
    }
}
