package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import com.chengyinhub.business.mapper.AppDiagnosticReportMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AppDiagnosticsServiceImplTest {

    @Test
    void duplicatePayloadsAreAcknowledgedButStoredOnce() {
        AppDiagnosticReportMapper mapper = mock(AppDiagnosticReportMapper.class);
        Set<String> stored = new HashSet<>();
        when(mapper.insertIgnore(any(AppDiagnosticReport.class)))
                .thenAnswer(inv -> stored.add(((AppDiagnosticReport) inv.getArgument(0)).getPayloadSha256()) ? 1 : 0);
        AppDiagnosticsServiceImpl service = new AppDiagnosticsServiceImpl();
        ReflectionTestUtils.setField(service, "appDiagnosticReportMapper", mapper);
        String one = "{\"crashDiagnostics\":[{}]}";
        String body = "{\"platform\":\"ios\",\"payloads\":[" + one + "," + one + ",{\"hangDiagnostics\":[{}]}]}";

        Map<String, Object> first = service.ingest(body);
        assertEquals(2, first.get("accepted"));
        assertEquals(1, first.get("duplicates"));
        Map<String, Object> replay = service.ingest(body);
        assertEquals(0, replay.get("accepted"));
        assertEquals(3, replay.get("duplicates"));
        assertEquals(2, stored.size());
    }

    @Test
    void invalidBodyWritesNothing() {
        AppDiagnosticReportMapper mapper = mock(AppDiagnosticReportMapper.class);
        AppDiagnosticsServiceImpl service = new AppDiagnosticsServiceImpl();
        ReflectionTestUtils.setField(service, "appDiagnosticReportMapper", mapper);
        assertThrows(IllegalArgumentException.class, () -> service.ingest(
                "{\"platform\":\"ios\",\"payloads\":[{\"crashDiagnostics\":[{}]},{\"crashDiagnostics\":3}]}"));
        verifyNoInteractions(mapper);
    }
}
