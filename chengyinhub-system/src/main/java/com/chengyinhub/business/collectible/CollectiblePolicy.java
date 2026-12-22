package com.chengyinhub.business.collectible;

import com.chengyinhub.business.domain.CollectibleItem;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import java.util.TreeSet;
import java.util.regex.Pattern;

/**
 * bet ② 扫码收藏品的纯规则(无 IO):字段校验、隐藏款条件、可找到判定、到店判定、店码、时间口径。
 *
 * <p>护栏写在这里而不是散在服务里:
 * <ul>
 *   <li>不可买卖、不可转让:规则里没有价格、库存、转让字段;故事文本拒绝价格与促销字样。</li>
 *   <li>不靠抽奖:隐藏款只认固定条件(时段 / 星期 / 店里开关),同一时刻到店的玩家机会完全一样。</li>
 *   <li>到店:定位进半径(精度够)或柜台店码,二选一;AR 识别在手机上算、可伪造,不参与判定。</li>
 * </ul>
 */
public final class CollectiblePolicy {

    public static final String COMMON = "COMMON";
    public static final String LIMITED = "LIMITED";
    public static final String HIDDEN = "HIDDEN";

    public static final String DRAFT = "DRAFT";
    public static final String REVIEW = "REVIEW";
    public static final String LIVE = "LIVE";
    public static final String REJECTED = "REJECTED";
    public static final String PAUSED = "PAUSED";
    public static final String RETIRED = "RETIRED";

    public static final String RULE_TIME_OF_DAY = "TIME_OF_DAY";
    public static final String RULE_WEEKDAY = "WEEKDAY";
    public static final String RULE_MERCHANT_SWITCH = "MERCHANT_SWITCH";

    /** 玩家视角的可找到状态。 */
    public static final String AVAILABLE = "AVAILABLE";
    public static final String NOT_STARTED = "NOT_STARTED";
    public static final String ENDED = "ENDED";
    public static final String HIDDEN_NOT_NOW = "HIDDEN_NOT_NOW";
    public static final String NOT_FINDABLE = "NOT_FINDABLE";

    public static final String IN_RANGE = "IN_RANGE";
    public static final String OUT_OF_RANGE = "OUT_OF_RANGE";
    public static final String LOCATION_UNKNOWN = "LOCATION_UNKNOWN";

    public static final String PROOF_GEOFENCE = "GEOFENCE";
    public static final String PROOF_SHOP_CODE = "SHOP_CODE";

    public static final String FORMAT_USDZ = "USDZ";
    public static final String FORMAT_GLB = "GLB";

    public static final int MAX_NAME = 20;
    public static final int MAX_STORY = 120;
    public static final int MAX_HINT = 40;
    public static final int MAX_PLACE = 20;
    public static final int MIN_RADIUS_M = 30;
    public static final int MAX_RADIUS_M = 300;
    public static final int DEFAULT_RADIUS_M = 100;
    public static final double MAX_ACCURACY_M = 100d;
    /** 一家店同时在用(未下架)的收藏品上限。v1 是「一件招牌 + 它的隐藏款 / 限时款」,留一点余量。 */
    public static final int MAX_ACTIVE_PER_MERCHANT = 6;
    public static final long MAX_LIMITED_DAYS = 120;
    public static final String DEFAULT_TIME_ZONE = "Asia/Shanghai";

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    public static final int SHOP_CODE_LENGTH = 6;
    private static final Pattern REQUEST_ID = Pattern.compile("[A-Za-z0-9_-]{8,64}");
    /** 收藏品讲的是这件东西本身,不带价格、折扣、优惠(审核驳回最常见的原因,提前在保存时拦下)。 */
    private static final Pattern PROMO = Pattern.compile(
            "[¥￥$€£]|\\d+\\s*(元|块|折|%)|优惠|促销|打折|折扣|特价|满减|团购|下单|买一送一|代金券|优惠券"
                    + "|(?i:\\bdiscount\\b|\\bcoupon\\b|\\bon sale\\b|\\bpromo\\b|% off|\\bbuy one\\b)");
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final DateTimeFormatter ISO = DateTimeFormatter.ISO_INSTANT;
    private static final SecureRandom RANDOM = new SecureRandom();

    private CollectiblePolicy() {
    }

    // ---------------------------------------------------------------- text

    public static String requireText(String raw, int max, String field, boolean required) {
        String value = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
        if (value.isEmpty()) {
            if (required) throw CollectibleException.badRequest(field + "不能为空");
            return null;
        }
        if (value.codePointCount(0, value.length()) > max) {
            throw CollectibleException.badRequest(field + "不能超过 " + max + " 个字");
        }
        return value;
    }

    /** 有价格 / 促销字样返回 true。 */
    public static boolean looksPromotional(String text) {
        return text != null && PROMO.matcher(text).find();
    }

    public static String normalizeRarity(String raw) {
        String value = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
        if (COMMON.equals(value) || LIMITED.equals(value) || HIDDEN.equals(value)) return value;
        throw CollectibleException.badRequest("稀有度只能是常驻、限时或隐藏款");
    }

    public static String normalizeRequestId(String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        String value = raw.trim();
        if (!REQUEST_ID.matcher(value).matches()) throw CollectibleException.badRequest("请求号格式不正确");
        return value;
    }

    public static ZoneId zone(String raw) {
        String value = raw == null || raw.trim().isEmpty() ? DEFAULT_TIME_ZONE : raw.trim();
        try {
            if (!value.contains("/") && !"UTC".equals(value)) throw new IllegalArgumentException();
            return ZoneId.of(value);
        } catch (RuntimeException e) {
            throw CollectibleException.badRequest("时区需为 IANA 名称,例如 Asia/Shanghai 或 America/Los_Angeles");
        }
    }

    public static int radius(Integer raw) {
        int value = raw == null ? DEFAULT_RADIUS_M : raw;
        if (value < MIN_RADIUS_M || value > MAX_RADIUS_M) {
            throw CollectibleException.badRequest("到店半径需在 " + MIN_RADIUS_M + "-" + MAX_RADIUS_M + " 米之间");
        }
        return value;
    }

    /** 模型格式取自已登记对象 key 的扩展名;USDZ 是 App 主格式,GLB 兼容。 */
    public static String modelFormat(String objectKey) {
        String key = objectKey == null ? "" : objectKey.toLowerCase(Locale.ROOT);
        if (key.endsWith(".usdz")) return FORMAT_USDZ;
        if (key.endsWith(".glb")) return FORMAT_GLB;
        return null;
    }

    // ---------------------------------------------------------------- limited window

    public static void validateWindow(Instant start, Instant end) {
        if (start == null || end == null) throw CollectibleException.badRequest("限时款要填开始和结束时间");
        if (!end.isAfter(start)) throw CollectibleException.badRequest("结束时间要晚于开始时间");
        if (end.getEpochSecond() - start.getEpochSecond() > MAX_LIMITED_DAYS * 86400L) {
            throw CollectibleException.badRequest("限时款最长 " + MAX_LIMITED_DAYS + " 天");
        }
    }

    public static Instant parseInstant(String raw, String field) {
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            return java.time.OffsetDateTime.parse(raw.trim()).toInstant();
        } catch (RuntimeException e) {
            throw CollectibleException.badRequest(field + "需为带时区的 ISO-8601 时间,例如 2026-12-20T12:00:00Z");
        }
    }

    // ---------------------------------------------------------------- hidden rule

    /**
     * 校验并规范化隐藏款条件。支持:
     * <ul>
     *   <li>{@code {"type":"TIME_OF_DAY","fromMinute":1200,"toMinute":1440}} 门店当地时间段,可跨午夜</li>
     *   <li>{@code {"type":"WEEKDAY","days":[5]}} ISO 星期(1=周一 … 7=周日)</li>
     *   <li>{@code {"type":"MERCHANT_SWITCH"}} 店里开着才出现(活动日、雨天由店员手动开)</li>
     * </ul>
     * 没有概率字段:免费的随机也不做(见报告开放问题)。
     */
    public static String normalizeHiddenRule(JsonNode rule) {
        if (rule == null || rule.isNull() || !rule.isObject()) {
            throw CollectibleException.badRequest("隐藏款要选一个出现条件");
        }
        String type = rule.path("type").asText("").trim().toUpperCase(Locale.ROOT);
        ObjectNode out = JSON.createObjectNode();
        out.put("type", type);
        if (RULE_TIME_OF_DAY.equals(type)) {
            int from = minute(rule.get("fromMinute"));
            int to = minute(rule.get("toMinute"));
            if (from == to) throw CollectibleException.badRequest("出现时段的开始和结束不能相同");
            out.put("fromMinute", from);
            out.put("toMinute", to);
        } else if (RULE_WEEKDAY.equals(type)) {
            JsonNode days = rule.get("days");
            if (days == null || !days.isArray() || days.size() == 0 || days.size() > 6) {
                throw CollectibleException.badRequest("星期条件要选 1 到 6 天");
            }
            TreeSet<Integer> set = new TreeSet<>();
            for (JsonNode d : days) {
                if (!d.isInt() || d.asInt() < 1 || d.asInt() > 7) {
                    throw CollectibleException.badRequest("星期只能是 1(周一)到 7(周日)");
                }
                set.add(d.asInt());
            }
            ArrayNode arr = out.putArray("days");
            for (Integer day : set) arr.add(day.intValue());
        } else if (!RULE_MERCHANT_SWITCH.equals(type)) {
            throw CollectibleException.badRequest("隐藏款条件只能是时段、星期或店里开关");
        }
        return out.toString();
    }

    private static int minute(JsonNode node) {
        if (node == null || !node.isInt() || node.asInt() < 0 || node.asInt() > 1440) {
            throw CollectibleException.badRequest("时段需为 0-1440 的分钟数");
        }
        return node.asInt();
    }

    /** 规则读不懂时按「不出现」处理(fail closed)。 */
    public static boolean hiddenConditionMet(String ruleJson, boolean switchOn, Instant now, ZoneId zone) {
        JsonNode rule;
        try {
            rule = ruleJson == null ? null : JSON.readTree(ruleJson);
        } catch (Exception e) {
            return false;
        }
        if (rule == null) return false;
        String type = rule.path("type").asText("");
        ZonedDateTime local = now.atZone(zone);
        if (RULE_TIME_OF_DAY.equals(type)) {
            int m = local.getHour() * 60 + local.getMinute();
            int from = rule.path("fromMinute").asInt(-1);
            int to = rule.path("toMinute").asInt(-1);
            if (from < 0 || to < 0 || from == to) return false;
            return from < to ? m >= from && m < to : m >= from || m < to;
        }
        if (RULE_WEEKDAY.equals(type)) {
            int today = local.getDayOfWeek().getValue();
            for (JsonNode d : rule.path("days")) {
                if (d.asInt() == today) return true;
            }
            return false;
        }
        if (RULE_MERCHANT_SWITCH.equals(type)) return switchOn;
        return false;
    }

    // ---------------------------------------------------------------- availability

    /** 玩家此刻能不能在店里找到它。只有 LIVE 才可能;PAUSED / RETIRED / 审核中一律 NOT_FINDABLE。 */
    public static String availability(CollectibleItem item, Instant now) {
        if (item == null || !LIVE.equals(item.getStatus())) return NOT_FINDABLE;
        if (LIMITED.equals(item.getRarity())) {
            Instant start = toInstant(item.getWindowStartUtc());
            Instant end = toInstant(item.getWindowEndUtc());
            if (start == null || end == null) return NOT_FINDABLE;
            if (now.isBefore(start)) return NOT_STARTED;
            if (!now.isBefore(end)) return ENDED;
        }
        if (HIDDEN.equals(item.getRarity())) {
            boolean switchOn = item.getHiddenSwitchOn() != null && item.getHiddenSwitchOn() == 1;
            ZoneId zone;
            try {
                zone = ZoneId.of(item.getTimeZone() == null ? DEFAULT_TIME_ZONE : item.getTimeZone());
            } catch (RuntimeException e) {
                return NOT_FINDABLE;
            }
            if (!hiddenConditionMet(item.getHiddenRuleJson(), switchOn, now, zone)) return HIDDEN_NOT_NOW;
        }
        return AVAILABLE;
    }

    // ---------------------------------------------------------------- presence

    /** 定位判定:精度缺失按半径本身(宁宽),精度过粗或坐标非法 → LOCATION_UNKNOWN。 */
    public static String presence(double shopLat, double shopLng, int radiusM,
                                  Double lat, Double lng, Double accuracyM) {
        if (lat == null || lng == null || !Double.isFinite(lat) || !Double.isFinite(lng)) return LOCATION_UNKNOWN;
        if (accuracyM != null && (accuracyM.isNaN() || accuracyM < 0 || accuracyM > MAX_ACCURACY_M)) {
            return LOCATION_UNKNOWN;
        }
        double meters = distanceMeters(shopLat, shopLng, lat, lng);
        double slack = accuracyM == null ? 0d : accuracyM;
        return meters <= radiusM + slack ? IN_RANGE : OUT_OF_RANGE;
    }

    /** 球面距离(米),haversine。 */
    public static double distanceMeters(double lat1, double lng1, double lat2, double lng2) {
        double r = 6371008.8d;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * r * Math.asin(Math.min(1d, Math.sqrt(a)));
    }

    // ---------------------------------------------------------------- shop code

    public static String newShopCode() {
        StringBuilder sb = new StringBuilder(SHOP_CODE_LENGTH);
        for (int i = 0; i < SHOP_CODE_LENGTH; i++) sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
        return sb.toString();
    }

    /** 去空白 / 连字符、转大写;O→0 之类的易混字符不在字母表里,所以不做替换。 */
    public static String normalizeShopCode(String raw) {
        if (raw == null) return null;
        String value = raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        return value.isEmpty() ? null : value;
    }

    public static boolean shopCodeMatches(String expected, String given) {
        String g = normalizeShopCode(given);
        if (expected == null || g == null) return false;
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII), g.getBytes(StandardCharsets.US_ASCII));
    }

    // ---------------------------------------------------------------- time

    public static LocalDateTime utc(Instant instant) {
        return instant == null ? null : LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    public static Instant toInstant(LocalDateTime utc) {
        return utc == null ? null : utc.toInstant(ZoneOffset.UTC);
    }

    public static String iso(LocalDateTime utc) {
        return utc == null ? null : ISO.format(utc.toInstant(ZoneOffset.UTC));
    }

    /** 门店当地本周一 00:00,换算成 UTC。 */
    public static LocalDateTime weekStartUtc(Instant now, ZoneId zone) {
        ZonedDateTime monday = now.atZone(zone).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                .toLocalDate().atStartOfDay(zone);
        return LocalDateTime.ofInstant(monday.toInstant(), ZoneOffset.UTC);
    }
}
