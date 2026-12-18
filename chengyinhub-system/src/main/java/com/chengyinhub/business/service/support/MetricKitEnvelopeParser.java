package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * be-platform L09:把 {@code POST /api/app/diagnostics} 的请求体解析成要落库的行。纯函数,无 IO。
 *
 * <p>信封:{@code {platform, appVersion, osVersion, deviceModel, region, testBuild, payloads:[MXDiagnosticPayload JSON…]}}。
 * 每个 payload 只保留 MetricKit 已知顶层键(时间戳与五类诊断数组),其余键丢弃;
 * 归一后的 JSON 取 SHA-256 作幂等键。任何字段不合法都整体拒绝(抛 {@link IllegalArgumentException},消息可直接返回)。
 */
public final class MetricKitEnvelopeParser {
    public static final int MAX_PAYLOADS = 5;
    public static final int MAX_PAYLOAD_BYTES = 256 * 1024;
    static final List<String> DIAGNOSTIC_KEYS = List.of("crashDiagnostics", "hangDiagnostics",
            "cpuExceptionDiagnostics", "diskWriteExceptionDiagnostics", "appLaunchDiagnostics");
    private static final Set<String> PLATFORMS = Set.of("ios", "android");
    private static final Pattern APP_VERSION = Pattern.compile("[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}");
    private static final Pattern OS_VERSION = Pattern.compile("[\\x20-\\x7E]{1,64}");
    private static final Pattern DEVICE_MODEL = Pattern.compile("[A-Za-z0-9,._-]{1,32}");
    private static final Pattern REGION = Pattern.compile("[A-Z]{2}");
    private static final DateTimeFormatter METRICKIT_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final ObjectMapper JSON = new ObjectMapper();

    private MetricKitEnvelopeParser() { }

    public static List<AppDiagnosticReport> parse(String body, Instant receivedAt) {
        JsonNode root;
        try {
            root = JSON.readTree(body == null ? "" : body);
        } catch (Exception malformed) {
            throw new IllegalArgumentException("诊断数据不是合法 JSON");
        }
        if (root == null || !root.isObject()) {
            throw new IllegalArgumentException("诊断数据不是合法 JSON");
        }
        String platform = lower(text(root, "platform"));
        if (platform == null || !PLATFORMS.contains(platform)) {
            throw new IllegalArgumentException("平台取值不合法");
        }
        String appVersion = text(root, "appVersion");
        if (appVersion != null && !APP_VERSION.matcher(appVersion).matches()) {
            throw new IllegalArgumentException("客户端版本号格式不合法");
        }
        String osVersion = text(root, "osVersion");
        if (osVersion != null && !OS_VERSION.matcher(osVersion).matches()) {
            throw new IllegalArgumentException("系统版本格式不合法");
        }
        String deviceModel = text(root, "deviceModel");
        if (deviceModel != null && !DEVICE_MODEL.matcher(deviceModel).matches()) {
            throw new IllegalArgumentException("设备型号格式不合法");
        }
        String region = text(root, "region");
        region = region == null ? null : region.toUpperCase(Locale.ROOT);
        if (region != null && !REGION.matcher(region).matches()) {
            throw new IllegalArgumentException("区域必须为两位国家/地区码");
        }
        JsonNode testBuildNode = root.get("testBuild");
        if (testBuildNode != null && !testBuildNode.isNull() && !testBuildNode.isBoolean()) {
            throw new IllegalArgumentException("testBuild 必须为布尔值");
        }
        boolean testBuild = testBuildNode != null && testBuildNode.asBoolean(false);
        JsonNode payloads = root.get("payloads");
        if (payloads == null || !payloads.isArray() || payloads.isEmpty()) {
            throw new IllegalArgumentException("payloads 不能为空");
        }
        if (payloads.size() > MAX_PAYLOADS) {
            throw new IllegalArgumentException("单次最多上报" + MAX_PAYLOADS + "个诊断 payload");
        }
        LocalDateTime received = LocalDateTime.ofInstant(receivedAt, ZoneOffset.UTC);
        List<AppDiagnosticReport> reports = new ArrayList<>();
        for (JsonNode payload : payloads) {
            if (payload == null || !payload.isObject()) {
                throw new IllegalArgumentException("诊断 payload 必须是对象");
            }
            ObjectNode normalized = JSON.createObjectNode();
            for (String key : List.of("timeStampBegin", "timeStampEnd")) {
                JsonNode value = payload.get(key);
                if (value != null && value.isTextual()) normalized.put(key, value.asText());
            }
            int[] counts = new int[DIAGNOSTIC_KEYS.size()];
            int total = 0;
            for (int i = 0; i < DIAGNOSTIC_KEYS.size(); i++) {
                JsonNode list = payload.get(DIAGNOSTIC_KEYS.get(i));
                if (list == null || list.isNull()) continue;
                if (!list.isArray()) {
                    throw new IllegalArgumentException(DIAGNOSTIC_KEYS.get(i) + " 必须是数组");
                }
                for (JsonNode item : list) {
                    if (item == null || !item.isObject()) {
                        throw new IllegalArgumentException(DIAGNOSTIC_KEYS.get(i) + " 的元素必须是对象");
                    }
                }
                counts[i] = list.size();
                total += list.size();
                normalized.set(DIAGNOSTIC_KEYS.get(i), list);
            }
            if (total == 0) {
                throw new IllegalArgumentException("诊断 payload 不含任何诊断");
            }
            byte[] bytes;
            try {
                bytes = JSON.writeValueAsBytes(normalized);
            } catch (Exception unwritable) {
                throw new IllegalArgumentException("诊断数据不是合法 JSON");
            }
            if (bytes.length > MAX_PAYLOAD_BYTES) {
                throw new IllegalArgumentException("单个诊断 payload 过大");
            }
            AppDiagnosticReport report = new AppDiagnosticReport();
            report.setPayloadSha256(sha256(bytes));
            report.setPlatform(platform);
            report.setAppVersion(appVersion);
            report.setOsVersion(osVersion);
            report.setDeviceModel(deviceModel);
            report.setRegion(region);
            report.setTestBuild(testBuild ? 1 : 0);
            report.setCrashCount(counts[0]);
            report.setHangCount(counts[1]);
            report.setCpuExceptionCount(counts[2]);
            report.setDiskWriteExceptionCount(counts[3]);
            report.setAppLaunchCount(counts[4]);
            report.setTimeBeginUtc(utc(text(payload, "timeStampBegin")));
            report.setTimeEndUtc(utc(text(payload, "timeStampEnd")));
            report.setPayloadBytes(bytes.length);
            report.setPayloadJson(new String(bytes, StandardCharsets.UTF_8));
            report.setReceivedAtUtc(received);
            reports.add(report);
        }
        return reports;
    }

    /** MetricKit 的 "yyyy-MM-dd HH:mm:ss"(UTC)或 ISO-8601 瞬时;无法解析返回 null,不拒收。 */
    static LocalDateTime utc(String value) {
        if (value == null) return null;
        try {
            return LocalDateTime.ofInstant(Instant.parse(value), ZoneOffset.UTC);
        } catch (Exception notInstant) {
            try {
                return LocalDateTime.parse(value, METRICKIT_TIME);
            } catch (Exception unparseable) {
                return null;
            }
        }
    }

    private static String text(JsonNode node, String key) {
        JsonNode value = node.get(key);
        if (value == null || value.isNull() || !value.isValueNode()) return null;
        String text = value.asText().trim();
        return text.isEmpty() ? null : text;
    }

    private static String lower(String value) {
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
