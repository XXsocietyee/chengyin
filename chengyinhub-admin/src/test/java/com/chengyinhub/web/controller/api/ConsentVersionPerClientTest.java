package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.ConsentRecord;
import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.RoamMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.business.service.impl.ConsentRecordServiceImpl;
import com.chengyinhub.business.service.impl.RoamLocationConsentService;
import com.chengyinhub.common.config.ComplianceProperties;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** compliance.accepted-versions + 请求体 docVersion:配置、控制器、读回与漫游门禁的单元边界。 */
class ConsentVersionPerClientTest {

    @AfterEach
    void clearTransaction() {
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    private static ComplianceProperties delivered() {
        ComplianceProperties p = new ComplianceProperties();
        Map<String, String> versions = new HashMap<>();
        versions.put("privacy_policy", "v2.1");
        versions.put("user_service_agreement", "v2.2");
        versions.put("activity_host_data_sharing", "v2.1");
        versions.put("photo_model_processing", "v1.0");
        p.setDocVersions(versions);
        return p;
    }

    private static ComplianceProperties accepting() {
        ComplianceProperties p = delivered();
        p.setAcceptedVersions(Collections.singletonMap("privacy_policy", Collections.singletonList("v2.2")));
        return p;
    }

    // ==================== 配置 ====================

    @Test
    void deliveredConfigurationHasOnlyTheDefaultVersion() {
        ComplianceProperties p = delivered();
        assertEquals(Collections.singleton("v2.1"), p.validVersionsOf("privacy_policy"));
        assertEquals(Collections.singleton("v2.2"), p.validVersionsOf("user_service_agreement"));
        assertFalse(p.isValidVersion("privacy_policy", "v2.2"));
        assertTrue(p.validVersionsOf("unknown_doc").isEmpty());
    }

    @Test
    void acceptedVersionsAddToTheDefaultOnlyForTheTwoClientDocuments() {
        ComplianceProperties p = accepting();
        assertEquals(new LinkedHashSet<>(Arrays.asList("v2.1", "v2.2")), p.validVersionsOf("privacy_policy"));
        assertEquals("v2.1", p.versionOf("privacy_policy"), "默认版本不变");
        assertTrue(p.isValidVersion("privacy_policy", "v2.2"));
        assertFalse(p.isValidVersion("privacy_policy", null));
        Map<String, List<String>> widened = new HashMap<>();
        widened.put("photo_model_processing", Collections.singletonList("v2.0"));
        assertThrows(IllegalArgumentException.class, () -> p.setAcceptedVersions(widened), "其他文件不许放宽");
        Map<String, List<String>> blank = new HashMap<>();
        blank.put("privacy_policy", Collections.singletonList(" "));
        assertThrows(IllegalArgumentException.class, () -> p.setAcceptedVersions(blank));
        assertEquals(Collections.singleton("v1.0"), p.validVersionsOf("photo_model_processing"));
    }

    // ==================== 控制器 ====================

    private static Map<String, Object> body(String docType, String scene, String eventType, String requestId) {
        Map<String, Object> body = new HashMap<>();
        body.put("docType", docType);
        body.put("scene", scene);
        body.put("eventType", eventType);
        body.put("requestId", requestId);
        return body;
    }

    private static ConsentRecord row(String docType, String version, String scene, String event, String requestId) {
        ConsentRecord r = new ConsentRecord();
        r.setMemberId(1001L); r.setDocType(docType); r.setDocVersion(version);
        r.setScene(scene); r.setEventType(event); r.setRequestId(requestId);
        return r;
    }

    private static final class Fixture {
        final IConsentRecordService records = mock(IConsentRecordService.class);
        final RoamLocationConsentService location = mock(RoamLocationConsentService.class);
        final ApiComplianceController controller = new ApiComplianceController() {
            @Override public Long getAppUserId() { return 1001L; }
        };
        Fixture(ComplianceProperties config) {
            ReflectionTestUtils.setField(controller, "consentRecordService", records);
            ReflectionTestUtils.setField(controller, "roamLocationConsentService", location);
            ReflectionTestUtils.setField(controller, "complianceProperties", config);
        }
        AjaxResult write(Map<String, Object> body) { return controller.record(body, mock(HttpServletRequest.class)); }
    }

    @Test
    void liveMiniProgramBodyWithoutVersionStoresAndReadsTheDefaultAsToday() {
        for (ComplianceProperties config : Arrays.asList(delivered(), accepting())) {
            Fixture f = new Fixture(config);
            Map<String, Object> body = body("privacy_policy", "app_launch", "AGREE", "mp-1");
            when(f.records.byRequestId(1001L, "mp-1")).thenReturn(row("privacy_policy", "v2.1", "app_launch", "AGREE", "mp-1"));
            AjaxResult saved = f.write(body);
            assertEquals(200, saved.get(AjaxResult.CODE_TAG));
            assertEquals("v2.1", ((Map<?, ?>) saved.get(AjaxResult.DATA_TAG)).get("docVersion"));
            verify(f.records).record(eq(1001L), eq("privacy_policy"), eq("v2.1"), eq("app_launch"),
                    eq("AGREE"), eq("mp-1"), any());
        }
        Fixture f = new Fixture(delivered());
        ConsentRecord newest = row("privacy_policy", "v2.1", "app_launch", "AGREE", "mp-1");
        when(f.records.latest(1001L, "privacy_policy", "app_launch")).thenReturn(newest);
        Map<String, Object> read = new HashMap<>(Map.of("docType", "privacy_policy", "scene", "app_launch"));
        assertEquals("mp-1", ((Map<?, ?>) f.controller.latest(read).get(AjaxResult.DATA_TAG)).get("requestId"));
        verify(f.records, never()).latestForVersion(any(), any(), any(), any());
    }

    @Test
    void acceptedVersionIsStoredAndAnsweredExactly() {
        Fixture f = new Fixture(accepting());
        Map<String, Object> body = body("privacy_policy", "app_launch", "AGREE", "app-1");
        body.put("docVersion", "v2.2");
        when(f.records.byRequestId(1001L, "app-1")).thenReturn(row("privacy_policy", "v2.2", "app_launch", "AGREE", "app-1"));
        AjaxResult saved = f.write(body);
        assertEquals(200, saved.get(AjaxResult.CODE_TAG));
        assertEquals("v2.2", ((Map<?, ?>) saved.get(AjaxResult.DATA_TAG)).get("docVersion"));
        verify(f.records).record(eq(1001L), eq("privacy_policy"), eq("v2.2"), eq("app_launch"), eq("AGREE"), eq("app-1"), any());

        Map<String, Object> read = new HashMap<>(Map.of("docType", "privacy_policy", "scene", "app_launch", "docVersion", "v2.2"));
        when(f.records.latestForVersion(1001L, "privacy_policy", "app_launch", "v2.2"))
                .thenReturn(row("privacy_policy", "v2.2", "app_launch", "AGREE", "app-1"));
        assertEquals("app-1", ((Map<?, ?>) f.controller.latest(read).get(AjaxResult.DATA_TAG)).get("requestId"));
        read.remove("docVersion");
        f.controller.latest(read);
        verify(f.records).latestForVersion(1001L, "privacy_policy", "app_launch", "v2.1");
    }

    @Test
    void unknownVersionIsRefusedWithReasonAndWritesNothing() {
        for (ComplianceProperties config : Arrays.asList(delivered(), accepting())) {
            Fixture f = new Fixture(config);
            for (String scene : Arrays.asList("app_launch", "roam_location", "home_city_location")) {
                Map<String, Object> body = body("privacy_policy", scene, "AGREE", "x");
                body.put("docVersion", "v9.9");
                AjaxResult refused = f.write(body);
                assertEquals(500, refused.get(AjaxResult.CODE_TAG));
                assertEquals("DOC_VERSION_UNKNOWN", ((Map<?, ?>) refused.get(AjaxResult.DATA_TAG)).get("reason"));
                Map<String, Object> read = new HashMap<>(Map.of("docType", "privacy_policy", "scene", scene, "docVersion", "v9.9"));
                assertEquals("DOC_VERSION_UNKNOWN", ((Map<?, ?>) f.controller.latest(read).get(AjaxResult.DATA_TAG)).get("reason"));
            }
            verifyNoInteractions(f.records, f.location);
        }
    }

    @Test
    void otherDocumentsIgnoreDocVersionAsToday() {
        Fixture f = new Fixture(accepting());
        Map<String, Object> body = body("activity_host_data_sharing", "activity_signup", "AGREE", "host-1");
        body.put("docVersion", "v9.9");
        when(f.records.byRequestId(1001L, "host-1"))
                .thenReturn(row("activity_host_data_sharing", "v2.1", "activity_signup", "AGREE", "host-1"));
        assertEquals(200, f.write(body).get(AjaxResult.CODE_TAG));
        verify(f.records).record(eq(1001L), eq("activity_host_data_sharing"), eq("v2.1"), eq("activity_signup"),
                eq("AGREE"), eq("host-1"), any());
        Map<String, Object> read = new HashMap<>(Map.of("docType", "activity_host_data_sharing", "scene", "activity_signup"));
        f.controller.latest(read);
        verify(f.records).latest(1001L, "activity_host_data_sharing", "activity_signup");
        verify(f.records, never()).latestForVersion(any(), any(), any(), any());
    }

    @Test
    void roamWriteKeepsTheOriginalCallForTheDefaultAndPassesAnAcceptedVersion() {
        Fixture f = new Fixture(accepting());
        Map<String, Object> mp = body("privacy_policy", "roam_location", "AGREE", "mp-roam");
        mp.put("expectedRequestId", "");
        when(f.location.record(eq(1001L), eq("AGREE"), eq("mp-roam"), eq(""), any()))
                .thenReturn(row("privacy_policy", "v2.1", "roam_location", "AGREE", "mp-roam"));
        assertEquals(200, f.write(mp).get(AjaxResult.CODE_TAG));

        Map<String, Object> app = body("privacy_policy", "roam_location", "AGREE", "app-roam");
        app.put("expectedRequestId", "mp-roam");
        app.put("docVersion", "v2.2");
        when(f.location.record(eq(1001L), eq("roam_location"), eq("AGREE"), eq("app-roam"), eq("mp-roam"), any(), eq("v2.2")))
                .thenReturn(row("privacy_policy", "v2.2", "roam_location", "AGREE", "app-roam"));
        AjaxResult saved = f.write(app);
        assertEquals(200, saved.get(AjaxResult.CODE_TAG));
        assertEquals("v2.2", ((Map<?, ?>) saved.get(AjaxResult.DATA_TAG)).get("docVersion"));
        // 回执版本与请求不一致 → 回读失败(不把别的版本当成本次结果)
        when(f.location.record(eq(1001L), eq("roam_location"), eq("AGREE"), eq("app-roam"), eq("mp-roam"), any(), eq("v2.2")))
                .thenReturn(row("privacy_policy", "v2.1", "roam_location", "AGREE", "app-roam"));
        assertEquals(500, f.write(app).get(AjaxResult.CODE_TAG));
        verifyNoInteractions(f.records);
    }

    // ==================== 按版本读回 ====================

    @Test
    void latestForVersionLetsTheNewestRevokeWinAndOtherwisePrefersTheAskedVersion() {
        ConsentRecordMapper mapper = mock(ConsentRecordMapper.class);
        ConsentRecordServiceImpl service = new ConsentRecordServiceImpl();
        ReflectionTestUtils.setField(service, "consentRecordMapper", mapper);

        ConsentRecord revoke = row("privacy_policy", "v2.2", "app_launch", "REVOKE", "r");
        when(mapper.selectLatest(1001L, "privacy_policy", "app_launch")).thenReturn(revoke);
        assertSame(revoke, service.latestForVersion(1001L, "privacy_policy", "app_launch", "v2.1"), "撤回不看版本");

        ConsentRecord appAgree = row("privacy_policy", "v2.2", "app_launch", "AGREE", "a");
        ConsentRecord mpAgree = row("privacy_policy", "v2.1", "app_launch", "AGREE", "m");
        when(mapper.selectLatest(1001L, "privacy_policy", "app_launch")).thenReturn(appAgree);
        assertSame(appAgree, service.latestForVersion(1001L, "privacy_policy", "app_launch", "v2.2"));
        when(mapper.selectLatestAgreeOfVersion(1001L, "privacy_policy", "app_launch", "v2.1", false)).thenReturn(mpAgree);
        assertSame(mpAgree, service.latestForVersion(1001L, "privacy_policy", "app_launch", "v2.1"));
        when(mapper.selectLatestAgreeOfVersion(1001L, "privacy_policy", "app_launch", "v2.1", false)).thenReturn(null);
        assertSame(appAgree, service.latestForVersion(1001L, "privacy_policy", "app_launch", "v2.1"), "没有则仍回最新行");

        ConsentRecord roam = row("privacy_policy", "v2.2", "roam_location", "AGREE", "a");
        when(mapper.selectLatestRoamLocation(1001L)).thenReturn(roam);
        service.latestForVersion(1001L, "privacy_policy", "roam_location", "v2.1");
        verify(mapper).selectLatestAgreeOfVersion(1001L, "privacy_policy", "roam_location", "v2.1", true);
    }

    // ==================== 漫游门禁 ====================

    private static RoamLocationConsentService roamGate(ComplianceProperties config, ConsentRecord newest, ConsentRecordMapper mapper) {
        RoamMapper roam = mock(RoamMapper.class);
        when(roam.lockClaimOwner(1001L)).thenReturn(1001L);
        when(mapper.selectLatestRoamLocationForUpdate(1001L)).thenReturn(newest);
        return new RoamLocationConsentService(roam, mapper, config);
    }

    @Test
    void roamUploadAcceptsAnAcceptedVersionAndStopsAtRevoke() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        ConsentRecord appAgree = row("privacy_policy", "v2.2", "roam_location", "AGREE", "a");
        assertDoesNotThrow(() -> roamGate(accepting(), appAgree, mock(ConsentRecordMapper.class)).requireCurrentAgreement(1001L));
        assertThrows(ServiceException.class,
                () -> roamGate(delivered(), appAgree, mock(ConsentRecordMapper.class)).requireCurrentAgreement(1001L));
        assertDoesNotThrow(() -> roamGate(delivered(), row("privacy_policy", "v2.1", "roam_location", "AGREE", "m"),
                mock(ConsentRecordMapper.class)).requireCurrentAgreement(1001L));
        assertThrows(ServiceException.class, () -> roamGate(accepting(), row("privacy_policy", "v2.2", "roam_location", "REVOKE", "r"),
                mock(ConsentRecordMapper.class)).requireCurrentAgreement(1001L));
    }

    @Test
    void roamWriteRefusesAVersionThatIsNotAcceptedBeforeInserting() {
        ConsentRecordMapper mapper = mock(ConsentRecordMapper.class);
        RoamLocationConsentService gate = roamGate(delivered(), null, mapper);
        assertThrows(IllegalArgumentException.class,
                () -> gate.record(1001L, "roam_location", "AGREE", "app-1", "", "127.0.0.1", "v2.2"));
        verify(mapper, never()).insertConsentRecord(any());
        verify(mapper, never()).selectLatestAgreeOfVersion(any(), anyString(), anyString(), anyString(), anyBoolean());
    }
}
