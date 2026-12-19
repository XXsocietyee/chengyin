package com.chengyinhub.business.service.support;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * be-platform B06:行为事件归因字段(平台 / 版本 / 区域 / 修订号 / 入口渠道)的唯一校验与归一口径。
 *
 * <p>全部字段可选;非法值整批拒绝(返回错误文案),不静默丢弃,免得客户端以为已归因。
 * 归一:platform、entryChannel 转小写,region 转大写,前后空白去掉,空串视为未上报。
 */
public final class AnalyticsAttribution {
    public static final Set<String> PLATFORMS = Set.of("ios", "android", "wechat_mp", "web");
    private static final Pattern APP_VERSION = Pattern.compile("[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}");
    private static final Pattern REGION = Pattern.compile("[A-Z]{2}");
    private static final Pattern ENTRY_CHANNEL = Pattern.compile("[a-z0-9][a-z0-9_.:-]{0,39}");

    private AnalyticsAttribution() { }

    public static String normalizePlatform(String value) {
        String v = trim(value);
        return v == null ? null : v.toLowerCase(Locale.ROOT);
    }

    public static String normalizeRegion(String value) {
        String v = trim(value);
        return v == null ? null : v.toUpperCase(Locale.ROOT);
    }

    public static String normalizeEntryChannel(String value) {
        String v = trim(value);
        return v == null ? null : v.toLowerCase(Locale.ROOT);
    }

    public static String normalizeAppVersion(String value) {
        return trim(value);
    }

    /** 返回 null 表示合法(含未上报);否则返回错误文案。入参应先经 normalize。 */
    public static String validate(String platform, String appVersion, String region, String entryChannel) {
        if (platform != null && !PLATFORMS.contains(platform)) {
            return "平台取值不合法";
        }
        if (appVersion != null && !APP_VERSION.matcher(appVersion).matches()) {
            return "客户端版本号格式不合法";
        }
        if (region != null && !REGION.matcher(region).matches()) {
            return "区域必须为两位国家/地区码";
        }
        if (entryChannel != null && !ENTRY_CHANNEL.matcher(entryChannel).matches()) {
            return "入口渠道码格式不合法";
        }
        return null;
    }

    public static String validateRevisionNo(Integer revisionNo) {
        return revisionNo != null && revisionNo <= 0 ? "修订号必须为正整数" : null;
    }

    private static String trim(String value) {
        if (value == null) return null;
        String v = value.trim();
        return v.isEmpty() ? null : v;
    }
}
