package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MetricKitEnvelopeParserTest {
    private static final Instant NOW = Instant.parse("2026-12-18T04:00:00.123Z");

    static String payload(String extra) {
        return "{\"timeStampBegin\":\"2026-12-17 00:00:00\",\"timeStampEnd\":\"2026-12-17T23:59:59Z\","
                + "\"crashDiagnostics\":[{\"version\":\"1.0.0\",\"callStackTree\":{\"callStacks\":[]},"
                + "\"diagnosticMetaData\":{\"exceptionType\":1,\"signal\":11}}],"
                + "\"hangDiagnostics\":[{\"diagnosticMetaData\":{\"hangDuration\":\"3 sec\"}},{}]" + extra + "}";
    }

    static String envelope(String payloads) {
        return "{\"platform\":\"iOS\",\"appVersion\":\"1.4.0+212\",\"osVersion\":\"iOS 18.2 (22C152)\","
                + "\"deviceModel\":\"iPhone16,1\",\"region\":\"us\",\"testBuild\":true,\"payloads\":[" + payloads + "]}";
    }

    @Test
    void parsesCountsTimesAndNormalizesEnvelope() {
        List<AppDiagnosticReport> rows = MetricKitEnvelopeParser.parse(envelope(payload("")), NOW);
        assertEquals(1, rows.size());
        AppDiagnosticReport row = rows.get(0);
        assertEquals("ios", row.getPlatform());
        assertEquals("US", row.getRegion());
        assertEquals("1.4.0+212", row.getAppVersion());
        assertEquals("iPhone16,1", row.getDeviceModel());
        assertEquals(1, row.getTestBuild());
        assertEquals(1, row.getCrashCount());
        assertEquals(2, row.getHangCount());
        assertEquals(0, row.getCpuExceptionCount());
        assertEquals(LocalDateTime.parse("2026-12-17T00:00:00"), row.getTimeBeginUtc());
        assertEquals(LocalDateTime.parse("2026-12-17T23:59:59"), row.getTimeEndUtc());
        assertEquals(LocalDateTime.parse("2026-12-18T04:00:00.123"), row.getReceivedAtUtc());
        assertEquals(64, row.getPayloadSha256().length());
        assertEquals(row.getPayloadJson().getBytes(java.nio.charset.StandardCharsets.UTF_8).length,
                row.getPayloadBytes().intValue());
    }

    @Test
    void unknownTopLevelKeysAreDroppedSoHashIgnoresThem() {
        AppDiagnosticReport plain = MetricKitEnvelopeParser.parse(envelope(payload("")), NOW).get(0);
        AppDiagnosticReport extra = MetricKitEnvelopeParser.parse(
                envelope(payload(",\"userEmail\":\"a@b.c\",\"deviceName\":\"Ann's iPhone\"")), NOW).get(0);
        assertFalse(extra.getPayloadJson().contains("userEmail"));
        assertFalse(extra.getPayloadJson().contains("deviceName"));
        assertEquals(plain.getPayloadSha256(), extra.getPayloadSha256());
        AppDiagnosticReport other = MetricKitEnvelopeParser.parse(envelope(payload(
                ",\"cpuExceptionDiagnostics\":[{}]")), NOW).get(0);
        assertNotEquals(plain.getPayloadSha256(), other.getPayloadSha256());
        assertEquals(1, other.getCpuExceptionCount());
    }

    @Test
    void unparseableTimestampIsStoredAsNullNotRejected() {
        String body = envelope("{\"timeStampBegin\":\"yesterday\",\"appLaunchDiagnostics\":[{}]}");
        AppDiagnosticReport row = MetricKitEnvelopeParser.parse(body, NOW).get(0);
        assertNull(row.getTimeBeginUtc());
        assertNull(row.getTimeEndUtc());
        assertEquals(1, row.getAppLaunchCount());
    }

    @Test
    void rejectsMalformedEnvelopes() {
        assertMessage("诊断数据不是合法 JSON", "{not json");
        assertMessage("诊断数据不是合法 JSON", "[]");
        assertMessage("平台取值不合法", "{\"platform\":\"symbian\",\"payloads\":[{}]}");
        assertMessage("平台取值不合法", "{\"payloads\":[{}]}");
        assertMessage("区域必须为两位国家/地区码", "{\"platform\":\"ios\",\"region\":\"USA\",\"payloads\":[{}]}");
        assertMessage("设备型号格式不合法", "{\"platform\":\"ios\",\"deviceModel\":\"Ann's iPhone\",\"payloads\":[{}]}");
        assertMessage("testBuild 必须为布尔值", "{\"platform\":\"ios\",\"testBuild\":\"yes\",\"payloads\":[{}]}");
        assertMessage("payloads 不能为空", "{\"platform\":\"ios\",\"payloads\":[]}");
        assertMessage("单次最多上报5个诊断 payload",
                "{\"platform\":\"ios\",\"payloads\":[" + String.join(",", java.util.Collections.nCopies(6, "{}")) + "]}");
        assertMessage("诊断 payload 不含任何诊断", "{\"platform\":\"ios\",\"payloads\":[{\"timeStampBegin\":\"x\"}]}");
        assertMessage("crashDiagnostics 必须是数组", "{\"platform\":\"ios\",\"payloads\":[{\"crashDiagnostics\":{}}]}");
        assertMessage("hangDiagnostics 的元素必须是对象", "{\"platform\":\"ios\",\"payloads\":[{\"hangDiagnostics\":[1]}]}");
    }

    @Test
    void oversizedSinglePayloadIsRejected() {
        String big = "\"" + "x".repeat(MetricKitEnvelopeParser.MAX_PAYLOAD_BYTES) + "\"";
        assertMessage("单个诊断 payload 过大",
                "{\"platform\":\"ios\",\"payloads\":[{\"crashDiagnostics\":[{\"blob\":" + big + "}]}]}");
    }

    private static void assertMessage(String expected, String body) {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> MetricKitEnvelopeParser.parse(body, NOW));
        assertEquals(expected, e.getMessage());
        assertTrue(true);
    }
}
