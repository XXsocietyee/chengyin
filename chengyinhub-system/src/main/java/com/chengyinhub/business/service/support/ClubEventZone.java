package com.chengyinhub.business.service.support;

import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.exception.ErrorCode;
import com.chengyinhub.common.exception.ServiceException;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 俱乐部活动的「当地时区」口径,全仓只此一处。
 *
 * <ul>
 *   <li>{@link #resolve(String, String)}:这场活动的时区 = 活动自己的列(cms_activity.timezone),
 *       否则系列(club_event_series.timezone),否则 null。日历、订阅、回复、签到与提醒文案都走它。</li>
 *   <li>{@link #requested(String)}:请求里可选的 timezone。不传或空白 = 没传(行为与今天相同);
 *       只收 ZoneId 认识的地区名(如 America/Los_Angeles、Asia/Shanghai、UTC),不收 +08:00、GMT+8、Etc/GMT-8
 *       这类偏移写法,否则 400 + errorCode TIMEZONE_INVALID。</li>
 *   <li>{@link #label(Date, ZoneId, String)}:给玩家看的时刻文字。没有时区或时区与中国时间同规则 ⇒
 *       逐字与今天相同(中国时间、无后缀);否则按当地时刻 + 短时区名(如「3月20日 19:00 PDT」)。</li>
 * </ul>
 *
 * <p>存储不变:cms_activity.start_date / end_date 仍是同一时刻按中国时间写下的值。
 * 钱、结算、退款截止与售卖期仍按中国时间,不读这里。
 */
public final class ClubEventZone {
    public static final ZoneId CHINA = ZoneId.of("Asia/Shanghai");
    public static final String INVALID = "TIMEZONE_INVALID";
    public static final String MISMATCH = "TIMEZONE_MISMATCH";
    public static final String NOT_AVAILABLE = "TIMEZONE_NOT_AVAILABLE";
    public static final String REQUIRED = "TIMEZONE_REQUIRED";
    private static final int MAX_LENGTH = 64;
    /** 偏移伪装成地区名的写法:Etc/GMT+8、GMT-03、UTC+8 等。 */
    private static final Pattern OFFSET_LIKE = Pattern.compile("(?i)^(etc/)?(gmt|utc|ut)[+-].*");

    private ClubEventZone() { }

    /** 这场活动的时区:活动列,否则系列,否则 null。存量里不合法的值按「没有」处理,不猜。 */
    public static ZoneId resolve(String eventZone, String seriesZone) {
        ZoneId own = stored(eventZone);
        return own != null ? own : stored(seriesZone);
    }

    /** {@link #resolve} 的 IANA 名;没有时 null。 */
    public static String resolveId(String eventZone, String seriesZone) {
        ZoneId zone = resolve(eventZone, seriesZone);
        return zone == null ? null : zone.getId();
    }

    /** 库里存的值:宽松读取,非法即 null。 */
    public static ZoneId stored(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return regionOrNull(value.trim());
        } catch (DateTimeException invalid) {
            return null;
        }
    }

    /** 请求里的 timezone:null/空白 = 没传;其余必须是地区名,否则抛 400 TIMEZONE_INVALID。 */
    public static ZoneId requested(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String value = raw.trim();
        ZoneId zone;
        try {
            zone = value.length() > MAX_LENGTH ? null : regionOrNull(value);
        } catch (DateTimeException invalid) {
            zone = null;
        }
        if (zone == null) throw invalid();
        return zone;
    }

    /** {@link #requested(String)},但接收 Map 请求体里的任意值(非字符串一律拒)。 */
    public static ZoneId requested(Object raw) {
        if (raw == null) return null;
        if (!(raw instanceof String)) throw invalid();
        return requested((String) raw);
    }

    /** 排期用的钟:没有时区就是中国时间(今天的行为)。 */
    public static ZoneId scheduling(ZoneId zone) {
        return zone == null ? CHINA : zone;
    }

    /** 没有时区,或时区规则与中国时间完全相同(Asia/Shanghai、Asia/Chongqing、PRC 等)。 */
    public static boolean chinaTime(ZoneId zone) {
        return zone == null || CHINA.equals(zone) || CHINA.getRules().equals(zone.getRules());
    }

    /**
     * 给玩家看的时刻文字。中国时间(含没有时区)⇒ 按原 pattern 用中国时间,文字与今天逐字相同;
     * 其他时区 ⇒ 当地时刻 + 空格 + 短时区名(英文缩写,如 PST/PDT;没有缩写的时区给 GMT-03:00 一类)。
     */
    public static String label(Date instant, ZoneId zone, String pattern) {
        if (instant == null) return null;
        return label(instant.toInstant(), zone, pattern);
    }

    public static String label(Instant instant, ZoneId zone, String pattern) {
        if (instant == null) return null;
        if (chinaTime(zone)) {
            return DateTimeFormatter.ofPattern(pattern).format(instant.atZone(CHINA));
        }
        return DateTimeFormatter.ofPattern(pattern).format(instant.atZone(zone)) + " " + shortName(instant, zone);
    }

    /** 该时刻在该时区的短名(夏令时分得开:PST / PDT)。 */
    public static String shortName(Instant instant, ZoneId zone) {
        return DateTimeFormatter.ofPattern("zzz", Locale.US).format(instant.atZone(zone));
    }

    /** 时刻的 ISO-8601 UTC 文本(…Z,秒精度);null 原样。 */
    public static String isoUtc(Date instant) {
        if (instant == null) return null;
        return DateTimeFormatter.ISO_INSTANT.format(Instant.ofEpochSecond(instant.getTime() / 1000L));
    }

    /**
     * Map 行里的时刻值转 UTC 文本:Date(含 Timestamp)按时刻;LocalDateTime(JDBC 直出)按存储口径的中国时间。
     * 其它类型或 null 返回 null。
     */
    public static String isoUtcOf(Object value) {
        if (value instanceof Date) return isoUtc((Date) value);
        if (value instanceof java.time.LocalDateTime) {
            return isoUtc(Date.from(((java.time.LocalDateTime) value).atZone(CHINA).toInstant()));
        }
        if (value instanceof Instant) return isoUtc(Date.from((Instant) value));
        return null;
    }

    /**
     * 给 Map 形状的答案补可选读字段:时区已知时放 timezone,并把 pairs(本地时刻键, UTC 键 …)里有值的时刻
     * 另给 …Utc;时区未知时什么也不放,原有键与值一字不动。
     */
    public static void putEventTimes(Map<String, Object> row, String zoneId, String... pairs) {
        if (row == null || zoneId == null) return;
        row.put("timezone", zoneId);
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            String utc = isoUtcOf(row.get(pairs[i]));
            if (utc != null) row.put(pairs[i + 1], utc);
        }
    }

    public static ServiceException invalid() {
        return reject(INVALID, "时区无效:请传 IANA 地区名,如 America/Los_Angeles(不接受 +08:00 这类偏移)");
    }

    public static ServiceException mismatch() {
        return reject(MISMATCH, "系列时区不能修改:请保持原时区,或新建系列");
    }

    public static ServiceException notAvailable() {
        return reject(NOT_AVAILABLE, "当前版本暂不支持按当地时区排期,请更新应用后再试");
    }

    public static ServiceException required() {
        return reject(REQUIRED, "该系列使用当地时区,请在最新版应用中修改日期或时间");
    }

    /** 时区拒绝的机器可读数据:data.errorCode / data.reason 同值,data.field = "timezone"。 */
    public static boolean isZoneError(ServiceException e) {
        if (e == null || !(e.getData() instanceof Map)) return false;
        Object code = ((Map<?, ?>) e.getData()).get("errorCode");
        return INVALID.equals(code) || MISMATCH.equals(code) || NOT_AVAILABLE.equals(code) || REQUIRED.equals(code);
    }

    /** 给自己处理 ServiceException 的控制器用:与全局异常处理同形(code/msg/data + errorCode 信封)。 */
    public static com.chengyinhub.common.core.domain.AjaxResult toResult(ServiceException e) {
        return com.chengyinhub.common.core.domain.ErrorEnvelope.decorate(
                new com.chengyinhub.common.core.domain.AjaxResult(e.getCode(), e.getMessage(), e.getData()),
                e.getErrorCode());
    }

    private static ServiceException reject(String code, String message) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("errorCode", code);
        data.put("reason", code);
        data.put("field", "timezone");
        return new ServiceException(message, HttpStatus.BAD_REQUEST)
                .withErrorCode(ErrorCode.VALIDATION_FAILED)
                .setData(data);
    }

    private static ZoneId regionOrNull(String value) {
        if (OFFSET_LIKE.matcher(value).matches()) return null;
        Set<String> known = ZoneId.getAvailableZoneIds();
        if (!known.contains(value)) return null;
        ZoneId zone = ZoneId.of(value);
        return zone instanceof ZoneOffset ? null : zone;
    }
}
