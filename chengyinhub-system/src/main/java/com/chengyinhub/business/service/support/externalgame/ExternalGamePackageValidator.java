package com.chengyinhub.business.service.support.externalgame;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * 外部小游戏包的服务端校验。规则与 App 的 {@code ExternalGameValidator}(Core/ExternalGameImport.swift)
 * 和 {@code WorkshopModuleImportGate.inspect} 同口径,客户端校验不可信,服务端必须重做一遍:
 * <ul>
 *   <li>包是 JSON:{@code {"manifest":{...},"files":{"相对路径":"base64"}}};ZIP(.qmod 工坊包)不走这里;</li>
 *   <li>解码后总量 ≤ 10 MiB、单文件 ≤ 5 MiB、文件数 ≤ 200;</li>
 *   <li>只允许 html/htm/css/js/mjs/json/png/jpg/jpeg/webp/svg/gif/mp3/wav/ogg/woff2/txt;入口必须是 html;</li>
 *   <li>路径不得穿越/隐藏文件/反斜杠/冒号;</li>
 *   <li>权限只允许 storage/haptics/audio;支付、内购、相机、定位等一律拒;</li>
 *   <li>html/js 中出现支付/内购调用特征(PaymentRequest、ApplePaySession、StoreKit、微信/支付宝支付 scheme…)即拒;</li>
 *   <li>manifest.sha256 必须等于按 App 同算法计算的内容摘要;</li>
 *   <li>manifest 不得带答案/隐藏坐标字段。</li>
 * </ul>
 */
public final class ExternalGamePackageValidator {
    public static final int MAX_PACKAGE_BYTES = 10 * 1024 * 1024;
    public static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    public static final int MAX_FILE_COUNT = 200;
    public static final int MAX_ALLOWED_DOMAINS = 10;
    /** 原始 JSON 包上限(base64 膨胀约 4/3,另留清单余量)。实际还受 spring.servlet.multipart.max-file-size 限制。 */
    public static final int MAX_ARCHIVE_BYTES = 14 * 1024 * 1024;

    public static final Set<String> ALLOWED_EXTENSIONS = Set.of("html", "htm", "css", "js", "mjs", "json",
            "png", "jpg", "jpeg", "webp", "svg", "gif", "mp3", "wav", "ogg", "woff2", "txt");
    public static final Set<String> ALLOWED_PERMISSIONS = Set.of("storage", "haptics", "audio");
    public static final Set<String> FORBIDDEN_PERMISSIONS = Set.of("payment", "iap", "in-app-purchase", "apple-pay",
            "wechat-pay", "alipay", "camera", "microphone", "location", "geolocation", "contacts", "photos",
            "bluetooth", "nfc", "native-bridge", "eval", "filesystem", "notifications");
    public static final List<String> FORBIDDEN_CONTENT_TOKENS = List.of("PaymentRequest", "ApplePaySession",
            "itms-apps://", "weixin://wap/pay", "alipays://", "webkit.messageHandlers.nativePay", "StoreKit");
    public static final Set<String> CONTENT_RATINGS = Set.of("4+", "9+", "12+", "17+");
    private static final Set<String> FORBIDDEN_MANIFEST_KEYS = Set.of("answer", "answers", "hiddenCoordinate",
            "hiddenCoordinates", "hiddenLat", "hiddenLng", "hiddenLatitude", "hiddenLongitude", "spoilerAnswer");

    private ExternalGamePackageValidator() { }

    /** 校验失败:message 给作者看(中文),code 给 App/后台做机读。 */
    public static final class Rejected extends RuntimeException {
        private final String code;
        public Rejected(String code, String message) { super(message); this.code = code; }
        public String getCode() { return code; }
    }

    /** 通过校验的包。files 已按路径排序。 */
    public record Parsed(String gameId, String name, String version, String entry, List<String> permissions,
                         String contentRating, List<String> allowedDomains, String sha256, String author,
                         String summary, int packageBytes, int fileCount, String archiveSha256, JSONObject root) { }

    public static Parsed validate(byte[] archive) {
        if (archive == null || archive.length == 0) throw new Rejected("MALFORMED_ARCHIVE", "游戏包为空");
        if (archive.length > MAX_ARCHIVE_BYTES) {
            throw new Rejected("PACKAGE_OVERSIZED", "游戏包体积超限(上限 10 MB)");
        }
        if (archive.length >= 2 && archive[0] == 0x50 && archive[1] == 0x4b) {
            throw new Rejected("UNSUPPORTED_ARCHIVE", "ZIP/.qmod 包请走工坊模块导入，这里只收 H5 游戏 JSON 包");
        }
        String text = utf8(archive);
        if (text == null) throw new Rejected("MALFORMED_ARCHIVE", "游戏包格式损坏或无法解析");
        JSONObject root;
        try {
            root = JSON.parseObject(text);
        } catch (RuntimeException e) {
            throw new Rejected("MALFORMED_ARCHIVE", "游戏包格式损坏或无法解析");
        }
        if (root == null || !(root.get("manifest") instanceof JSONObject manifest)
                || !(root.get("files") instanceof JSONObject files)) {
            throw new Rejected("MALFORMED_ARCHIVE", "游戏包缺少 manifest 或 files");
        }

        for (String key : manifest.keySet()) {
            if (FORBIDDEN_MANIFEST_KEYS.contains(key)) {
                throw new Rejected("ANSWERS_FORBIDDEN", "游戏清单不得包含答案或隐藏坐标");
            }
        }
        String gameId = string(manifest, "id");
        if (gameId == null || !isValidPackageId(gameId)) {
            throw new Rejected("INVALID_ID", "游戏标识无效，须为 3–64 位小写字母、数字、点、下划线或连字符");
        }
        String name = string(manifest, "name");
        String trimmedName = name == null ? "" : name.trim();
        if (trimmedName.isEmpty() || trimmedName.codePointCount(0, trimmedName.length()) > 80) {
            throw new Rejected("INVALID_NAME", "游戏名称不能为空且不能超过 80 个字符");
        }
        String version = string(manifest, "version");
        if (version == null || !version.matches("\\d+\\.\\d+\\.\\d+") || version.length() > 32) {
            throw new Rejected("INVALID_VERSION", "版本号格式无效，须符合 x.y.z");
        }
        String rating = manifest.containsKey("contentRating") ? string(manifest, "contentRating") : "4+";
        if (rating == null || !CONTENT_RATINGS.contains(rating)) {
            throw new Rejected("INVALID_RATING", "内容分级无效，仅支持 4+、9+、12+、17+");
        }
        String entry = string(manifest, "entry");
        if (entry == null || !isSafeRelativePath(entry)) {
            throw new Rejected("PATH_TRAVERSAL", "入口路径非法");
        }
        String entryExt = extension(entry);
        if (!"html".equals(entryExt) && !"htm".equals(entryExt)) {
            throw new Rejected("DISALLOWED_FILE_TYPE", "入口文件必须是 html");
        }
        List<String> permissions = stringList(manifest, "permissions");
        for (String permission : permissions) {
            String normalized = permission.trim().toLowerCase(Locale.ROOT);
            if (FORBIDDEN_PERMISSIONS.contains(normalized) || !ALLOWED_PERMISSIONS.contains(normalized)) {
                throw new Rejected("FORBIDDEN_PERMISSION", "请求了未授权或禁止的权限：" + permission);
            }
        }
        List<String> domains = stringList(manifest, "allowedDomains");
        if (domains.size() > MAX_ALLOWED_DOMAINS) {
            throw new Rejected("TOO_MANY_DOMAINS", "域名白名单最多 10 个");
        }
        for (String domain : domains) {
            if (!isValidDomain(domain)) throw new Rejected("INVALID_DOMAIN", "域名白名单不安全或非法：" + domain);
        }
        String author = optional(manifest, "author", 120);
        String summary = optional(manifest, "summary", 1000);

        if (files.isEmpty() || files.size() > MAX_FILE_COUNT) {
            throw new Rejected("TOO_MANY_FILES", "文件数量须为 1–200 个");
        }
        Map<String, byte[]> decoded = new TreeMap<>();
        long total = 0;
        for (Map.Entry<String, Object> file : files.entrySet()) {
            String path = file.getKey();
            if (!isSafeRelativePath(path)) throw new Rejected("PATH_TRAVERSAL", "检测到非法路径或目录穿越：" + path);
            if (!ALLOWED_EXTENSIONS.contains(extension(path))) {
                throw new Rejected("DISALLOWED_FILE_TYPE", "包含不允许的文件类型：" + path);
            }
            if (!(file.getValue() instanceof String encoded)) {
                throw new Rejected("MALFORMED_ARCHIVE", "文件内容须为 base64:" + path);
            }
            byte[] data;
            try {
                data = Base64.getDecoder().decode(encoded);
            } catch (IllegalArgumentException e) {
                throw new Rejected("MALFORMED_ARCHIVE", "文件内容须为 base64:" + path);
            }
            if (data.length > MAX_FILE_BYTES) throw new Rejected("FILE_OVERSIZED", "单文件体积超限(上限 5 MB):" + path);
            total += data.length;
            if (total > MAX_PACKAGE_BYTES) throw new Rejected("PACKAGE_OVERSIZED", "游戏包体积超限(上限 10 MB)");
            String ext = extension(path);
            if (Set.of("html", "htm", "js", "mjs").contains(ext)) {
                String source = utf8(data);
                if (source != null) {
                    for (String token : FORBIDDEN_CONTENT_TOKENS) {
                        if (source.contains(token)) {
                            throw new Rejected("PAYMENT_DETECTED", "外部导入游戏禁止包含支付或内购调用：" + token);
                        }
                    }
                }
            }
            decoded.put(path, data);
        }
        byte[] entryData = decoded.get(entry);
        if (entryData == null) throw new Rejected("MISSING_ENTRY", "缺少入口文件：" + entry);
        if (utf8(entryData) == null) throw new Rejected("MALFORMED_ARCHIVE", "入口文件不是 UTF-8 文本");

        String declared = string(manifest, "sha256");
        String expected = declared == null ? "" : declared.trim().toLowerCase(Locale.ROOT);
        if (!expected.matches("[0-9a-f]{64}")) throw new Rejected("UNSIGNED", "游戏包缺少内容摘要");
        String actual = packageSha256(decoded);
        if (!actual.equals(expected)) throw new Rejected("HASH_MISMATCH", "游戏包内容摘要(SHA-256)与清单不一致");

        return new Parsed(gameId, trimmedName, version, entry, permissions, rating, domains, expected, author, summary,
                (int) total, decoded.size(), sha256(archive), root);
    }

    /** 与 App computePackageSHA256 同算法:按路径排序,逐个 path\0 len\0 data\0。 */
    public static String packageSha256(Map<String, byte[]> files) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            for (Map.Entry<String, byte[]> file : new TreeMap<>(files).entrySet()) {
                digest.update(file.getKey().getBytes(StandardCharsets.UTF_8));
                digest.update((byte) 0);
                digest.update(String.valueOf(file.getValue().length).getBytes(StandardCharsets.US_ASCII));
                digest.update((byte) 0);
                digest.update(file.getValue());
                digest.update((byte) 0);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    public static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    public static boolean isValidPackageId(String id) {
        return id != null && id.matches("[a-z0-9][a-z0-9._-]{2,63}");
    }

    public static boolean isSafeRelativePath(String path) {
        if (path == null || path.isEmpty() || path.getBytes(StandardCharsets.UTF_8).length > 240) return false;
        if (path.startsWith("/") || path.startsWith("\\") || path.startsWith("~")) return false;
        if (path.contains("\\") || path.contains("\0") || path.contains(":") || path.contains("//")) return false;
        for (String segment : path.split("/", -1)) {
            if (segment.isEmpty() || ".".equals(segment) || "..".equals(segment) || segment.startsWith(".")) return false;
            for (int i = 0; i < segment.length(); i++) {
                if (Character.isISOControl(segment.charAt(i))) return false;
            }
        }
        return true;
    }

    public static boolean isValidDomain(String raw) {
        if (raw == null) return false;
        String domain = raw.trim().toLowerCase(Locale.ROOT);
        if (domain.isEmpty() || domain.length() > 253) return false;
        for (String bad : new String[] { "://", "/", ":", "*", "@", "?", "#", "[", "]" }) {
            if (domain.contains(bad)) return false;
        }
        if ("localhost".equals(domain) || domain.endsWith(".local") || domain.endsWith(".internal") || domain.endsWith(".lan")) {
            return false;
        }
        String[] labels = domain.split("\\.", -1);
        if (labels.length < 2) return false;
        boolean allNumeric = true;
        for (String label : labels) {
            if (label.isEmpty() || label.length() > 63 || label.startsWith("-") || label.endsWith("-")) return false;
            for (int i = 0; i < label.length(); i++) {
                char c = label.charAt(i);
                if (!Character.isLetterOrDigit(c) && c != '-') return false;
            }
            if (!label.chars().allMatch(Character::isDigit)) allNumeric = false;
        }
        if (allNumeric) return false;
        String tld = labels[labels.length - 1];
        return tld.length() >= 2 && !tld.chars().allMatch(Character::isDigit);
    }

    static String extension(String path) {
        String last = path.substring(path.lastIndexOf('/') + 1);
        int dot = last.lastIndexOf('.');
        return dot <= 0 || dot == last.length() - 1 ? "" : last.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static String utf8(byte[] bytes) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            return null;
        }
    }

    private static String string(JSONObject object, String key) {
        Object value = object.get(key);
        return value instanceof String s ? s : null;
    }

    private static String optional(JSONObject object, String key, int max) {
        Object value = object.get(key);
        if (value == null) return null;
        if (!(value instanceof String s)) throw new Rejected("MALFORMED_ARCHIVE", "清单字段格式错误：" + key);
        String trimmed = s.trim();
        if (trimmed.codePointCount(0, trimmed.length()) > max) {
            throw new Rejected("MALFORMED_ARCHIVE", "清单字段过长：" + key);
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static List<String> stringList(JSONObject object, String key) {
        Object value = object.get(key);
        if (value == null) return List.of();
        if (!(value instanceof JSONArray array)) throw new Rejected("MALFORMED_ARCHIVE", "清单字段格式错误：" + key);
        List<String> out = new ArrayList<>();
        for (Object item : array) {
            if (!(item instanceof String s)) throw new Rejected("MALFORMED_ARCHIVE", "清单字段格式错误：" + key);
            out.add(s);
        }
        return out;
    }
}
