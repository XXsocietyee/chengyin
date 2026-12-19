package com.chengyinhub.business.appleauth;

import com.chengyinhub.business.appleauth.mapper.UmsMemberAppleTokenMapper;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.security.PiiCryptoService;
import com.chengyinhub.business.service.impl.AlarmService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** AUTH-PROPOSAL B/C：令牌换取加密保存、注销后撤销的重试/审计/告警，全部不外抛。 */
class AppleTokenServiceTest {

    private final UmsMemberAppleTokenMapper mapper = mock(UmsMemberAppleTokenMapper.class);
    private final AppleSignInClient apple = mock(AppleSignInClient.class);
    private final BusinessAuditEventMapper audit = mock(BusinessAuditEventMapper.class);
    private final AlarmService alarm = mock(AlarmService.class);
    private final PiiCryptoService pii = new PiiCryptoService(
            java.util.Base64.getEncoder().encodeToString(new byte[32]), "hmac");
    private final AppleTokenService service = new AppleTokenService();
    private final Date now = new Date(1_800_000_000_000L);

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "tokenMapper", mapper);
        ReflectionTestUtils.setField(service, "appleClient", apple);
        ReflectionTestUtils.setField(service, "piiCryptoService", pii);
        ReflectionTestUtils.setField(service, "auditMapper", audit);
        ReflectionTestUtils.setField(service, "alarmService", alarm);
        when(apple.isConfigured()).thenReturn(true);
    }

    @Test
    void captureStoresEncryptedRefreshTokenForSameAppleId() {
        when(apple.exchangeCode("code")).thenReturn(AppleSignInClient.TokenResult.ok("refresh-secret", "sub-1"));

        assertTrue(service.captureFromCode(7L, "sub-1", "code", AppleTokenService.SOURCE_LOGIN));

        ArgumentCaptor<UmsMemberAppleToken> row = ArgumentCaptor.forClass(UmsMemberAppleToken.class);
        verify(mapper).upsertToken(row.capture());
        assertEquals(7L, row.getValue().getMemberId());
        assertEquals("LOGIN", row.getValue().getSource());
        assertTrue(row.getValue().getRefreshTokenEnc().startsWith("v1:"));
        assertFalse(row.getValue().getRefreshTokenEnc().contains("refresh-secret"));
        assertEquals("refresh-secret", pii.decrypt(row.getValue().getRefreshTokenEnc()));
    }

    @Test
    void captureDropsTokenOfAnotherAppleId() {
        when(apple.exchangeCode("code")).thenReturn(AppleSignInClient.TokenResult.ok("r", "someone-else"));

        assertFalse(service.captureFromCode(7L, "sub-1", "code", AppleTokenService.SOURCE_DEREGISTER));
        verify(mapper, never()).upsertToken(any());
    }

    @Test
    void captureNeverThrows() {
        when(apple.exchangeCode("code")).thenThrow(new IllegalStateException("boom"));
        assertFalse(service.captureFromCode(7L, "sub-1", "code", AppleTokenService.SOURCE_LOGIN));

        when(apple.exchangeCode("code2")).thenReturn(AppleSignInClient.TokenResult.fail("invalid_grant"));
        assertFalse(service.captureFromCode(7L, "sub-1", "code2", AppleTokenService.SOURCE_LOGIN));

        when(apple.isConfigured()).thenReturn(false);
        assertFalse(service.captureFromCode(7L, "sub-1", "code", AppleTokenService.SOURCE_LOGIN));
        assertFalse(service.captureFromCode(7L, "sub-1", null, AppleTokenService.SOURCE_LOGIN));
        verify(mapper, never()).upsertToken(any());
    }

    @Test
    void revokeSuccessClearsTokenAndAudits() {
        UmsMemberAppleToken row = row(0);
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(row));
        when(apple.revokeRefreshToken("refresh-secret"))
                .thenReturn(new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.REVOKED, "200"));
        when(mapper.markRevoked(11L, now, "200")).thenReturn(1);

        assertEquals(1, service.revokeDue(now));

        ArgumentCaptor<BusinessAuditEvent> event = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(event.capture());
        assertEquals("APPLE_TOKEN_REVOKED", event.getValue().getAction());
        assertEquals("ACCOUNT", event.getValue().getDomainType());
        assertEquals(7L, event.getValue().getDomainId());
        assertEquals("apple-revoke-11-1", event.getValue().getRequestId());
        assertFalse(event.getValue().getAfterJson().contains("refresh-secret"));
    }

    @Test
    void alreadyInvalidTokenIsClosedAsRevoked() {
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(row(2)));
        when(apple.revokeRefreshToken(anyString()))
                .thenReturn(new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.ALREADY_INVALID, "invalid_grant"));
        when(mapper.markRevoked(11L, now, "invalid_grant")).thenReturn(1);

        assertEquals(1, service.revokeDue(now));
        ArgumentCaptor<BusinessAuditEvent> event = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(event.capture());
        assertEquals("APPLE_TOKEN_ALREADY_INVALID", event.getValue().getAction());
    }

    @Test
    void transientFailureSchedulesRetryWithBackoff() {
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt())).thenReturn(Collections.singletonList(row(0)));
        when(apple.revokeRefreshToken(anyString()))
                .thenReturn(new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.RETRY, "http_503"));
        when(mapper.markRevokeAttemptFailed(eq(11L), eq(now), any(Date.class), eq("http_503"), eq(false))).thenReturn(1);

        assertEquals(0, service.revokeDue(now));

        ArgumentCaptor<Date> nextAt = ArgumentCaptor.forClass(Date.class);
        verify(mapper).markRevokeAttemptFailed(eq(11L), eq(now), nextAt.capture(), eq("http_503"), eq(false));
        assertEquals(now.getTime() + AppleTokenService.backoffMs(1), nextAt.getValue().getTime());
        verify(alarm, never()).alarm(anyString(), anyString());
        ArgumentCaptor<BusinessAuditEvent> event = ArgumentCaptor.forClass(BusinessAuditEvent.class);
        verify(audit).insertBusinessAuditEvent(event.capture());
        assertEquals("APPLE_TOKEN_REVOKE_RETRY", event.getValue().getAction());
    }

    @Test
    void lastAttemptMarksFailedAndAlarms() {
        when(mapper.selectDueRevocations(eq(now), anyInt(), anyInt()))
                .thenReturn(Collections.singletonList(row(AppleTokenService.MAX_ATTEMPTS - 1)));
        when(apple.revokeRefreshToken(anyString()))
                .thenReturn(new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.RETRY, "invalid_client"));
        when(mapper.markRevokeAttemptFailed(eq(11L), eq(now), isNull(), eq("invalid_client"), eq(true))).thenReturn(1);

        service.revokeDue(now);

        verify(mapper).markRevokeAttemptFailed(eq(11L), eq(now), isNull(), eq("invalid_client"), eq(true));
        verify(alarm).alarm(eq("Apple 令牌撤销失败"), anyString());
    }

    @Test
    void scanOrAuditFailureNeverEscapes() {
        when(mapper.selectDueRevocations(any(Date.class), anyInt(), anyInt())).thenThrow(new IllegalStateException("no table"));
        assertEquals(0, service.revokeDue(now));

        UmsMemberAppleToken row = row(0);
        when(mapper.selectDueRevocations(any(Date.class), anyInt(), anyInt())).thenReturn(Collections.singletonList(row));
        when(apple.revokeRefreshToken(anyString()))
                .thenReturn(new AppleSignInClient.RevokeResult(AppleSignInClient.RevokeOutcome.REVOKED, "200"));
        when(mapper.markRevoked(anyLong(), any(Date.class), anyString())).thenReturn(1);
        when(audit.insertBusinessAuditEvent(any())).thenThrow(new IllegalStateException("audit down"));
        assertEquals(1, service.revokeDue(now));
    }

    @Test
    void backoffGrowsAndIsCapped() {
        assertEquals(5L * 60 * 1000, AppleTokenService.backoffMs(1));
        assertEquals(10L * 60 * 1000, AppleTokenService.backoffMs(2));
        assertEquals(1280L * 60 * 1000, AppleTokenService.backoffMs(9));
        assertEquals(24L * 60 * 60 * 1000, AppleTokenService.backoffMs(10));
    }

    private UmsMemberAppleToken row(int attempts) {
        UmsMemberAppleToken row = new UmsMemberAppleToken();
        row.setId(11L);
        row.setMemberId(7L);
        row.setRefreshTokenEnc(pii.encrypt("refresh-secret"));
        row.setRevokeAttempts(attempts);
        row.setRevokeStatus(attempts == 0 ? "NONE" : "PENDING");
        return row;
    }
}
