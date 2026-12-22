package com.chengyinhub.business.service.support;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Pattern;

/**
 * 可能存文件地址的数据库列。清单只有一份:{@code resources/media/file-address-columns.txt}。
 *
 * <p>{@link #looksLikeFileAddress} 是「这一列必须登记」的唯一判据,单测对账仓库建表语句、
 * 定时任务对账当前库都用它,两边不会各有一套口径。
 */
public final class FileAddressColumns {
    private static final String RESOURCE = "/media/file-address-columns.txt";
    private static final Set<String> TEXT_TYPES = Set.of("json", "tinytext", "text", "mediumtext", "longtext",
            "tinyblob", "blob", "mediumblob", "longblob");
    private static final Pattern NAME = Pattern.compile("url|pic|photo|img|image|cover|avatar|icon|logo|media|attach"
            + "|evidence|video|audio|voice|file|poster|banner|thumb|object_key|storage_key|gallery|album|qr|cert|license"
            + "|proof|asset|screenshot|hero|_bg|sticker|wechat|snapshot|content|payload|json|detail|body|html|sound|music"
            + "|bgm|path|shot|medal|frames|receipt|description|intro");
    private static final Pattern NOT_ADDRESS = Pattern.compile(
            "(_hash|hashes|_sha256|_status|_state|_no|_type|_version|_time|_key_id|_code|_kind|_format)$");
    private static final Pattern ASSET_ID = Pattern.compile("(^|_)(asset|media|photo|image|picture|file|attachment)s?_ids?$");
    /** 装得下 upload/ + 32 位随机名的最短长度。 */
    private static final int MIN_LENGTH = 40;

    /** 表 → 要查的列。 */
    private static final Map<String, List<String>> SEARCHED = new TreeMap<>();
    /** 直接存登记表数字编号的列(表.列),同时也在 SEARCHED 里。 */
    private static final Set<String> ASSET_IDS = new TreeSet<>();
    /** 表.列 → 不查的原因。 */
    private static final Map<String, String> SKIPPED = new TreeMap<>();

    static {
        load();
    }

    private FileAddressColumns() {
    }

    public static Map<String, List<String>> searched() {
        return Collections.unmodifiableMap(SEARCHED);
    }

    public static boolean storesAssetId(String table, String column) {
        return ASSET_IDS.contains(table + "." + column);
    }

    public static Map<String, String> skipped() {
        return Collections.unmodifiableMap(SKIPPED);
    }

    public static boolean isClassified(String table, String column) {
        return SKIPPED.containsKey(table + "." + column)
                || SEARCHED.getOrDefault(table, List.of()).contains(column);
    }

    /** 建库备份表(_bak_xxx / xxx_bak_日期)不是使用处,整表不看。 */
    public static boolean isBackupTable(String table) {
        return table.startsWith("_bak") || table.startsWith("bak_") || table.contains("_bak_") || table.endsWith("_bak");
    }

    /** @param length 字符长度;TEXT/JSON/BLOB 与整数列不看它 */
    public static boolean looksLikeFileAddress(String column, String dataType, long length) {
        String name = column.toLowerCase(Locale.ROOT);
        String type = dataType.toLowerCase(Locale.ROOT);
        if (TEXT_TYPES.contains(type)) return true;
        if ("bigint".equals(type) || "int".equals(type)) return ASSET_ID.matcher(name).find();
        return ("varchar".equals(type) || "char".equals(type)) && length >= MIN_LENGTH
                && NAME.matcher(name).find() && !NOT_ADDRESS.matcher(name).find();
    }

    private static void load() {
        try (InputStream input = FileAddressColumns.class.getResourceAsStream(RESOURCE)) {
            if (input == null) throw new IllegalStateException("缺少文件地址列清单:" + RESOURCE);
            BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8));
            String section = null;
            String reason = "";
            for (String line = reader.readLine(); line != null; line = reader.readLine()) {
                String text = line.trim();
                if (text.isEmpty() || text.startsWith("#")) continue;
                if (text.startsWith("[")) {
                    int end = text.indexOf(']');
                    section = text.substring(1, end);
                    reason = text.substring(end + 1).trim();
                    if (!Set.of("search", "asset-id", "skip").contains(section)
                            || "skip".equals(section) && reason.isEmpty()) {
                        throw new IllegalStateException("文件地址列清单的分段无效:" + text);
                    }
                    continue;
                }
                if (section == null || !text.matches("[a-z0-9_]+:( [a-z0-9_]+)+")) {
                    throw new IllegalStateException("文件地址列清单的行无效:" + text);
                }
                String table = text.substring(0, text.indexOf(':'));
                for (String column : text.substring(text.indexOf(':') + 2).split(" ")) {
                    if (isClassified(table, column)) {
                        throw new IllegalStateException("文件地址列重复登记:" + table + "." + column);
                    }
                    if ("skip".equals(section)) {
                        SKIPPED.put(table + "." + column, reason);
                    } else {
                        SEARCHED.computeIfAbsent(table, key -> new ArrayList<>()).add(column);
                        if ("asset-id".equals(section)) ASSET_IDS.add(table + "." + column);
                    }
                }
            }
        } catch (IOException failure) {
            throw new IllegalStateException("文件地址列清单读取失败", failure);
        }
    }
}
