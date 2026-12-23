package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberDataCopyRequest;
import com.chengyinhub.business.mapper.MemberDataCopyRequestMapper;
import com.chengyinhub.business.mapper.PersonalDataCopyMapper;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Column;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Section;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Treatment;
import com.chengyinhub.business.service.privacy.PersonalDataCopyException;
import com.fasterxml.jackson.core.JsonEncoding;
import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonGenerator;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAccessor;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 「下载我的数据副本」：不存导出文件，下载时按 {@link PersonalDataCopyCatalog} 白名单现查现写。
 * 每段按 id 游标分页（每页 {@value #PAGE_SIZE} 行），整份副本有行数与字节两道上限，不会把大账号整个读进内存。
 */
@Service
public class PersonalDataCopyServiceImpl implements IPersonalDataCopyService {
    static final int VALID_DAYS = 7;
    static final int MAX_DOWNLOADS = 3;
    static final int MAX_REQUESTS_PER_30_DAYS = 3;
    static final int PAGE_SIZE = 500;
    /** 一行很大的段(整条轨迹)每页少读几行,免得一页就占很多内存;上限不变。 */
    static final int SMALL_PAGE_SIZE = 20;
    private static final java.util.Set<String> LARGE_ROW_SECTIONS = java.util.Set.of("walks", "tracks");
    static final long MAX_ROWS = 200_000L;
    static final long MAX_BYTES = 64L * 1024 * 1024;
    static final String FORMAT = "chengyin.personal-data-copy.v1";
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final JsonFactory JSON = new JsonFactory();
    private static final com.fasterxml.jackson.databind.ObjectMapper PATH_JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    /** 当前仍有效的登录会话(Redis);读不到时副本里这一段标 unavailable,不影响其余各段。 */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.service.IAppSessionRegistryService sessionRegistry;

    /** 提现资料解密(本人姓名、手机号、开户行、卡号末 4 位);没配密钥或解不开时该字段写 null 并标 unreadable。 */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.business.security.WithdrawalPiiProtector withdrawalPii;

    /** 脱敏字段旁边的一句说明(文件顶层 maskedValues)。 */
    static final String MASKED_NOTE = "如需完整信息，请联系客服 / Full value on request: contact customer service.";
    /** 下载页与文件里的提示(App 与小程序显示同一句)。 */
    public static final String SAFETY_NOTICE = PersonalDataCopyCatalog.SAFETY_NOTICE;

    private final MemberDataCopyRequestMapper requestMapper;
    private final PersonalDataCopyMapper copyMapper;
    private final TransactionTemplate transaction;
    private Clock clock = Clock.system(ZONE);
    private long maxBytes = MAX_BYTES;
    private long maxRows = MAX_ROWS;

    public PersonalDataCopyServiceImpl(MemberDataCopyRequestMapper requestMapper, PersonalDataCopyMapper copyMapper,
                                       PlatformTransactionManager transactionManager) {
        this.requestMapper = requestMapper;
        this.copyMapper = copyMapper;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    @Override
    public Status findReplay(Long memberId, String clientRequestId, String sessionKey) {
        return view(requestMapper.selectByClientRequestId(memberId, clientRequestId), sessionKey);
    }

    @Override
    public Status request(Long memberId, String clientRequestId, String sessionKey, String proofMethod) {
        String sessionHash = sessionHash(sessionKey);
        if (sessionHash == null) throw new PersonalDataCopyException("DATA_COPY_LOGIN_REQUIRED", "请先登录");
        try {
            return transaction.execute(tx -> insertWithinLimit(memberId, clientRequestId, sessionHash, sessionKey, proofMethod));
        } catch (DuplicateKeyException sameClientRequest) {
            // 并发重试：同一幂等键已有一行，回放那一行。
            Status existing = findReplay(memberId, clientRequestId, sessionKey);
            if (existing != null) return existing;
            throw sameClientRequest;
        }
    }

    /**
     * 先锁本会员的 ums_member 行（主键记录锁），再计数、再插入，同一事务。两个同时到达的申请因此排队，
     * 后到的那个在前一个提交后才计数，「30 天 3 次」不会被并发冲破；不需要锁表，也不依赖隔离级别。
     */
    private Status insertWithinLimit(Long memberId, String clientRequestId, String sessionHash, String sessionKey,
                                     String proofMethod) {
        requestMapper.lockMember(memberId);
        Date now = Date.from(clock.instant());
        // 还有一份没下载过、仍有效的申请:不新建第二份,把它改绑到这次做了本人确认的会话(确认照样要做)。
        MemberDataCopyRequest unused = requestMapper.selectUnusedValid(memberId, now);
        if (unused != null) {
            requestMapper.rebindProofSession(unused.getId(), memberId, sessionHash, proofMethod);
            unused.setProofSessionHash(sessionHash);
            unused.setProofMethod(proofMethod);
            return view(unused, sessionKey);
        }
        Date since = Date.from(clock.instant().minusSeconds(30L * 24 * 3600));
        if (requestMapper.countRequestedSince(memberId, since) >= MAX_REQUESTS_PER_30_DAYS) {
            throw new PersonalDataCopyException("DATA_COPY_REQUEST_LIMIT", "30 天内最多申请 " + MAX_REQUESTS_PER_30_DAYS + " 次");
        }
        MemberDataCopyRequest row = new MemberDataCopyRequest();
        row.setMemberId(memberId);
        row.setRequestNo(newRequestNo());
        row.setClientRequestId(clientRequestId);
        row.setProofSessionHash(sessionHash);
        row.setProofMethod(proofMethod);
        row.setRequestedAt(now);
        row.setExpiresAt(Date.from(clock.instant().plusSeconds(VALID_DAYS * 24L * 3600)));
        row.setMaxDownloads(MAX_DOWNLOADS);
        row.setDownloadCount(0);
        requestMapper.insert(row);
        return view(row, sessionKey);
    }

    @Override
    public Status status(Long memberId, String sessionKey) {
        return view(requestMapper.selectLatest(memberId), sessionKey);
    }

    @Override
    public long openDownload(Long memberId, String requestNo, String sessionKey) {
        MemberDataCopyRequest row = requestNo == null ? null : requestMapper.selectByRequestNo(memberId, requestNo);
        if (row == null) {
            // 别人的编号与不存在的编号同一个回答：不泄露编号是否存在。
            throw new PersonalDataCopyException("DATA_COPY_NOT_FOUND", "没有找到这次申请");
        }
        String sessionHash = sessionHash(sessionKey);
        if (!sameSession(row, sessionHash)) {
            // 本人的申请，但不是做本人确认的那个登录会话（另一台设备、重新登录、重装）。
            throw new PersonalDataCopyException("DATA_COPY_OTHER_SESSION", "请在申请时的设备上下载，或重新申请");
        }
        Date now = Date.from(clock.instant());
        if (!row.getExpiresAt().after(now)) {
            throw new PersonalDataCopyException("DATA_COPY_EXPIRED", "下载已过期，请重新申请");
        }
        if (row.getDownloadCount() >= row.getMaxDownloads()) {
            throw new PersonalDataCopyException("DATA_COPY_DOWNLOAD_LIMIT", "下载次数已用完，请重新申请");
        }
        if (requestMapper.consumeDownload(row.getId(), memberId, sessionHash, now) != 1) {
            throw new PersonalDataCopyException("DATA_COPY_DOWNLOAD_LIMIT", "下载次数已用完，请重新申请");
        }
        return row.getId();
    }

    @Override
    public void refundDownload(Long memberId, long requestId) {
        requestMapper.refundDownload(requestId, memberId);
    }

    static final String HOW_TO_GET_THE_REST = "再下载一次并带上 continueFrom 即可拿到其余部分，每一部分计一次下载；"
            + "下载次数用完时可以重新申请，或联系客服 / Download again with continueFrom to get the rest; each part "
            + "counts as one download. If no downloads are left, request a new copy or contact customer service.";

    @Override
    public void writeCopy(Long memberId, OutputStream out, String fromSection, long fromId) throws IOException {
        CountingStream counted = new CountingStream(out);
        JsonGenerator json = JSON.createGenerator(counted, JsonEncoding.UTF8);
        json.useDefaultPrettyPrinter();
        json.writeStartObject();
        json.writeStringField("format", FORMAT);
        json.writeStringField("generatedAt", Date.from(clock.instant()).toInstant().atZone(ZONE).toOffsetDateTime().toString());
        json.writeNumberField("memberId", memberId);
        json.writeStringField("notice", SAFETY_NOTICE);
        json.writeStringField("maskedValues", MASKED_NOTE);
        json.writeObjectFieldStart("sections");
        Map<Long, String> conversations = new java.util.HashMap<>();
        Limits limits = new Limits(counted);
        List<Section> all = PersonalDataCopyCatalog.sections();
        int start = 0;
        if (fromSection != null) {
            while (start < all.size() && !all.get(start).key().equals(fromSection)) start++;
            if (start == all.size() || !all.get(start).paged()) throw new PersonalDataCopyException("DATA_COPY_CONTINUE_INVALID", "续下的位置不对，请重新下载");
        }
        int stoppedIndex = -1;
        for (int i = start; i < all.size(); i++) {
            Section section = all.get(i);
            json.writeObjectFieldStart(section.key());
            json.writeStringField("description", section.description());
            json.writeArrayFieldStart("rows");
            boolean full = writeSection(json, section, memberId, conversations, i == start && fromSection != null ? fromId : 0L, limits);
            json.writeEndArray();
            if (!full) json.writeBooleanField("partial", true);
            json.writeEndObject();
            if (!full) {
                stoppedIndex = i;
                break;
            }
        }
        if (stoppedIndex < 0) {
            writeActiveSignIns(json, memberId);
        }
        json.writeEndObject();
        boolean complete = stoppedIndex < 0 && fromSection == null;
        json.writeBooleanField("complete", complete);
        if (fromSection != null) {
            json.writeObjectFieldStart("continuedFrom");
            json.writeStringField("section", fromSection);
            json.writeNumberField("afterId", fromId);
            json.writeEndObject();
            json.writeStringField("earlierParts", "本文件是续下的一部分，前面的段在之前下载的文件里 / This file continues an earlier part.");
        }
        // 写到了结尾 = 最后一部分(整份一次下完时也是 true)。续下的最后一份 complete 为 false(前面的段在之前的文件里),
        // 有了这一项就不会读成被截断。
        json.writeBooleanField("lastPart", stoppedIndex < 0);
        if (stoppedIndex >= 0) {
            Section stopped = all.get(stoppedIndex);
            json.writeStringField("stoppedAtSection", stopped.key());
            json.writeObjectFieldStart("continueFrom");
            json.writeStringField("section", stopped.key());
            json.writeNumberField("afterId", limits.lastId);
            json.writeEndObject();
            // 没写全与没写到的段一个不落地列出来(含当前登录会话),不悄悄截断。
            json.writeArrayFieldStart("missingSections");
            for (int i = stoppedIndex; i < all.size(); i++) {
                Section missing = all.get(i);
                json.writeStartObject();
                json.writeStringField("section", missing.key());
                json.writeStringField("description", missing.description());
                if (missing.paged()) {
                    Long rows = null;
                    try {
                        rows = count(missing.key(), memberId);
                    } catch (RuntimeException uncountable) {
                        // 计数失败不影响文件:只是不写行数。
                    }
                    if (rows == null) json.writeNullField("rows");
                    else json.writeNumberField("rows", rows);
                }
                if (i == stoppedIndex) json.writeBooleanField("partial", true);
                json.writeEndObject();
            }
            json.writeStartObject();
            json.writeStringField("section", ACTIVE_SIGN_INS);
            json.writeStringField("description", "当前仍有效的登录");
            json.writeEndObject();
            json.writeEndArray();
            json.writeStringField("howToGetTheRest", HOW_TO_GET_THE_REST);
        }
        json.writeEndObject();
        json.flush();
    }

    /** 一个文件的行数与字节上限;lastId 是停下时最后写出的那一行的 id(续下从它之后开始)。 */
    private final class Limits {
        final CountingStream counted;
        long rows;
        long lastId;

        Limits(CountingStream counted) {
            this.counted = counted;
        }

        boolean reached() {
            return rows >= maxRows || counted.count > maxBytes;
        }
    }

    /** @return false = 达到字节上限，已停止 */
    private boolean writeSection(JsonGenerator json, Section section, Long memberId,
                                 Map<Long, String> conversations, long startAfterId, Limits limits) throws IOException {
        if (!section.paged()) {
            for (Map<String, Object> row : page(section.key(), memberId, 0L)) {
                if ("signInMethods".equals(section.key())) {
                    writeSignInMethods(json, section, row);
                } else {
                    writeRow(json, section, row, conversations);
                }
            }
            return true;
        }
        long afterId = startAfterId;
        limits.lastId = afterId;
        while (true) {
            if (limits.reached()) return false;
            List<Map<String, Object>> rows = page(section.key(), memberId, afterId);
            for (Map<String, Object> row : rows) {
                writeRow(json, section, row, conversations);
                afterId = ((Number) value(row, "id")).longValue();
                limits.lastId = afterId;
                limits.rows++;
                json.flush();
                if (limits.reached()) return false;
            }
            if (rows.size() < pageSize(section.key())) return true;
        }
    }

    private void writeRow(JsonGenerator json, Section section, Map<String, Object> row,
                          Map<Long, String> conversations) throws IOException {
        json.writeStartObject();
        for (Column column : section.columns()) {
            if (!column.included()) continue;
            Object raw = value(row, column.name());
            switch (column.treatment()) {
                case CURSOR_ONLY -> { }
                case CONVERSATION_LABEL -> writeValue(json, "conversation", conversationLabel(raw, conversations));
                case WITHDRAWAL_PII, WITHDRAWAL_PII_MASKED -> writeWithdrawalValue(json, column, raw);
                case JSON_KEYS -> writeValue(json, column.name(), raw == null ? null : jsonKeysOnly(String.valueOf(raw), column.keys()));
                default -> writeValue(json, column.name(), present(column.treatment(), raw));
            }
        }
        if ("following".equals(section.key()) || "followers".equals(section.key())) {
            writeValue(json, "nickname", value(row, "nickname"));
        }
        json.writeEndObject();
    }

    private void writeSignInMethods(JsonGenerator json, Section section, Map<String, Object> row) throws IOException {
        Map<String, String> labels = new LinkedHashMap<>();
        labels.put("phone", "phone");
        labels.put("wx_open_id", "wechatMiniProgram");
        labels.put("app_open_id", "wechatApp");
        labels.put("union_id", "wechatUnion");
        labels.put("apple_id", "apple");
        for (Column column : section.columns()) {
            if (!column.included()) continue;
            Object raw = value(row, column.name());
            boolean linked = raw != null && !String.valueOf(raw).trim().isEmpty();
            json.writeStartObject();
            json.writeStringField("method", labels.getOrDefault(column.name(), column.name()));
            json.writeBooleanField("linked", linked);
            if (linked) json.writeStringField("value", (String) present(column.treatment(), raw));
            json.writeEndObject();
        }
    }

    /** 会话 id 不写;单聊写「其他用户」,群聊写群名。同一会话只查一次。 */
    private String conversationLabel(Object raw, Map<Long, String> cache) {
        if (raw == null) return null;
        Long id = ((Number) raw).longValue();
        return cache.computeIfAbsent(id, key -> {
            String label = copyMapper.selectConversationLabel(key);
            return label == null ? "已删除的会话 / deleted conversation" : label;
        });
    }

    /** 已迁移的行是密文(v1:...),解密;老行是明文。卡号只给末 4 位。解不开:写 null 并标 <列>_unreadable。 */
    private void writeWithdrawalValue(JsonGenerator json, Column column, Object raw) throws IOException {
        String text = raw == null ? null : String.valueOf(raw);
        boolean unreadable = false;
        if (text != null && text.startsWith("v1:")) {
            try {
                if (withdrawalPii == null) throw new IllegalStateException("no key");
                text = withdrawalPii.decrypt(text);
            } catch (RuntimeException cannotDecrypt) {
                text = null;
                unreadable = true;
            }
        }
        if (text != null && column.treatment() == Treatment.WITHDRAWAL_PII_MASKED) {
            text = (String) present(Treatment.MASK_TAIL4, text);
        }
        writeValue(json, column.name(), text);
        if (unreadable) json.writeBooleanField(column.name() + "_unreadable", true);
    }

    static final String ACTIVE_SIGN_INS = "activeSignIns";
    private static final List<String> SIGN_IN_FIELDS = List.of("loginTime", "expireTime", "ipaddr", "loginLocation",
            "browser", "os");

    /** 不在数据库:当前仍有效的登录会话。只写白名单里的几项,不写令牌。 */
    private void writeActiveSignIns(JsonGenerator json, Long memberId) throws IOException {
        List<Map<String, Object>> sessions;
        boolean unavailable = false;
        try {
            sessions = sessionRegistry == null ? null : sessionRegistry.describeActiveSessions(memberId);
        } catch (RuntimeException unreadable) {
            sessions = null;
        }
        if (sessions == null) {
            sessions = List.of();
            unavailable = true;
        }
        json.writeObjectFieldStart(ACTIVE_SIGN_INS);
        json.writeStringField("description", "当前仍有效的登录(时间、IP、所在地、浏览器、系统)");
        if (unavailable) json.writeBooleanField("unavailable", true);
        json.writeArrayFieldStart("rows");
        for (Map<String, Object> session : sessions) {
            json.writeStartObject();
            for (String field : SIGN_IN_FIELDS) writeValue(json, field, session.get(field));
            json.writeEndObject();
        }
        json.writeEndArray();
        json.writeEndObject();
    }

    static Object present(Treatment treatment, Object raw) {
        if (raw == null || treatment == Treatment.PLAIN) return raw;
        if (treatment == Treatment.PATH_ONLY) return pathOnly(String.valueOf(raw));
        if (treatment == Treatment.JSON_PATHS) return jsonPathsOnly(String.valueOf(raw));
        String text = String.valueOf(raw).trim();
        return text.length() > 4 ? "****" + text.substring(text.length() - 4) : "****";
    }

    /**
     * 只留列出的键。「a」= 顶层对象的键 a；「a[].b」= 数组 a 里每个对象的键 b；「[].b」= 顶层数组里每个对象的键 b。
     * 留下的文字值若像路径或网址，去掉 ? 与 # 之后的部分；嵌套对象只在被点名时整体保留（这里不点名任何嵌套对象）。
     * 不是 JSON 或形状不符：返回 null（不把原文写出去）。
     */
    static String jsonKeysOnly(String text, List<String> keys) {
        com.fasterxml.jackson.databind.JsonNode root;
        try {
            root = PATH_JSON.readTree(text);
        } catch (IOException notJson) {
            return null;
        }
        if (root == null) return null;
        java.util.Set<String> top = new java.util.LinkedHashSet<>();
        Map<String, java.util.Set<String>> inArrays = new LinkedHashMap<>();
        for (String key : keys) {
            int bracket = key.indexOf("[].");
            if (bracket < 0) top.add(key);
            else inArrays.computeIfAbsent(key.substring(0, bracket), k -> new java.util.LinkedHashSet<>())
                    .add(key.substring(bracket + 3));
        }
        com.fasterxml.jackson.databind.JsonNode kept;
        if (root.isArray()) {
            java.util.Set<String> fields = inArrays.get("");
            if (fields == null) return null;
            kept = keepEach((com.fasterxml.jackson.databind.node.ArrayNode) root, fields);
        } else if (root.isObject()) {
            com.fasterxml.jackson.databind.node.ObjectNode out = PATH_JSON.createObjectNode();
            for (String key : top) {
                com.fasterxml.jackson.databind.JsonNode value = root.get(key);
                if (value != null && value.isValueNode()) out.set(key, scalar(value));
            }
            for (Map.Entry<String, java.util.Set<String>> array : inArrays.entrySet()) {
                com.fasterxml.jackson.databind.JsonNode value = root.get(array.getKey());
                if (value != null && value.isArray()) {
                    out.set(array.getKey(), keepEach((com.fasterxml.jackson.databind.node.ArrayNode) value, array.getValue()));
                }
            }
            kept = out;
        } else {
            return null;
        }
        try {
            return PATH_JSON.writeValueAsString(kept);
        } catch (IOException e) {
            return null;
        }
    }

    private static com.fasterxml.jackson.databind.node.ArrayNode keepEach(
            com.fasterxml.jackson.databind.node.ArrayNode array, java.util.Set<String> fields) {
        com.fasterxml.jackson.databind.node.ArrayNode out = PATH_JSON.createArrayNode();
        for (com.fasterxml.jackson.databind.JsonNode element : array) {
            com.fasterxml.jackson.databind.node.ObjectNode row = PATH_JSON.createObjectNode();
            if (element.isObject()) {
                for (String field : fields) {
                    com.fasterxml.jackson.databind.JsonNode value = element.get(field);
                    if (value != null && value.isValueNode()) row.set(field, scalar(value));
                }
            }
            out.add(row);
        }
        return out;
    }

    private static com.fasterxml.jackson.databind.JsonNode scalar(com.fasterxml.jackson.databind.JsonNode value) {
        if (value.isTextual() && looksLikePath(value.asText())) {
            return com.fasterxml.jackson.databind.node.TextNode.valueOf(pathOnly(value.asText()));
        }
        return value;
    }

    /** 去掉 ? 或 # 起的部分。 */
    static String pathOnly(String path) {
        int cut = -1;
        for (int i = 0; i < path.length(); i++) {
            char c = path.charAt(i);
            if (c == '?' || c == '#') {
                cut = i;
                break;
            }
        }
        return cut < 0 ? path : path.substring(0, cut);
    }

    private static boolean looksLikePath(String value) {
        String v = value.trim().toLowerCase(Locale.ROOT);
        return v.startsWith("/") || v.startsWith("pages/") || v.startsWith("http://") || v.startsWith("https://")
                || v.contains("://");
    }

    /** JSON 里看起来是路径或网址的字符串值去掉 ? 与 # 之后；不是 JSON 时按单个值处理。 */
    static String jsonPathsOnly(String text) {
        try {
            com.fasterxml.jackson.databind.JsonNode root = PATH_JSON.readTree(text);
            if (root == null || !root.isContainerNode()) {
                return looksLikePath(text) ? pathOnly(text) : text;
            }
            stripPaths(root);
            return PATH_JSON.writeValueAsString(root);
        } catch (IOException notJson) {
            return looksLikePath(text) ? pathOnly(text) : text;
        }
    }

    private static void stripPaths(com.fasterxml.jackson.databind.JsonNode node) {
        if (node instanceof com.fasterxml.jackson.databind.node.ObjectNode object) {
            List<String> names = new java.util.ArrayList<>();
            object.fieldNames().forEachRemaining(names::add);
            for (String name : names) {
                com.fasterxml.jackson.databind.JsonNode value = object.get(name);
                if (value.isTextual() && looksLikePath(value.asText())) {
                    object.put(name, pathOnly(value.asText()));
                } else {
                    stripPaths(value);
                }
            }
        } else if (node instanceof com.fasterxml.jackson.databind.node.ArrayNode array) {
            for (int i = 0; i < array.size(); i++) {
                com.fasterxml.jackson.databind.JsonNode value = array.get(i);
                if (value.isTextual() && looksLikePath(value.asText())) {
                    array.set(i, com.fasterxml.jackson.databind.node.TextNode.valueOf(pathOnly(value.asText())));
                } else {
                    stripPaths(value);
                }
            }
        }
    }

    private static void writeValue(JsonGenerator json, String name, Object value) throws IOException {
        json.writeFieldName(name);
        if (value == null) {
            json.writeNull();
        } else if (value instanceof Boolean b) {
            json.writeBoolean(b);
        } else if (value instanceof BigDecimal d) {
            json.writeNumber(d);
        } else if (value instanceof Long || value instanceof Integer || value instanceof Short || value instanceof Byte) {
            json.writeNumber(((Number) value).longValue());
        } else if (value instanceof java.math.BigInteger i) {
            json.writeNumber(i);
        } else if (value instanceof Number n) {
            json.writeNumber(n.doubleValue());
        } else if (value instanceof Date d) {
            json.writeString(d.toInstant().atZone(ZONE).toOffsetDateTime().toString());
        } else if (value instanceof LocalDateTime t) {
            json.writeString(t.atZone(ZONE).toOffsetDateTime().toString());
        } else if (value instanceof LocalDate d) {
            json.writeString(d.toString());
        } else if (value instanceof TemporalAccessor t) {
            json.writeString(t.toString());
        } else if (value instanceof byte[]) {
            json.writeNull();
        } else {
            json.writeString(String.valueOf(value));
        }
    }

    private static Object value(Map<String, Object> row, String column) {
        if (row.containsKey(column)) return row.get(column);
        return row.get(column.toUpperCase(Locale.ROOT));
    }

    static int pageSize(String key) {
        return LARGE_ROW_SECTIONS.contains(key) ? SMALL_PAGE_SIZE : PAGE_SIZE;
    }

    private List<Map<String, Object>> page(String key, Long memberId, long afterId) {
        int pageSize = pageSize(key);
        return switch (key) {
            case "profile" -> copyMapper.selectProfile(memberId);
            case "signInMethods" -> copyMapper.selectSignInMethods(memberId);
            case "addresses" -> copyMapper.selectAddresses(memberId, afterId, pageSize);
            case "consents" -> copyMapper.selectConsents(memberId, afterId, pageSize);
            case "tickets" -> copyMapper.selectTickets(memberId, afterId, pageSize);
            case "orders" -> copyMapper.selectOrders(memberId, afterId, pageSize);
            case "points" -> copyMapper.selectPoints(memberId, afterId, pageSize);
            case "stamps" -> copyMapper.selectStamps(memberId, afterId, pageSize);
            case "posts" -> copyMapper.selectPosts(memberId, afterId, pageSize);
            case "postComments" -> copyMapper.selectPostComments(memberId, afterId, pageSize);
            case "clubPosts" -> copyMapper.selectClubPosts(memberId, afterId, pageSize);
            case "clubPostComments" -> copyMapper.selectClubPostComments(memberId, afterId, pageSize);
            case "reviews" -> copyMapper.selectReviews(memberId, afterId, pageSize);
            case "messagesSent" -> copyMapper.selectMessagesSent(memberId, afterId, pageSize);
            case "clubs" -> copyMapper.selectClubs(memberId, afterId, pageSize);
            case "following" -> copyMapper.selectFollowing(memberId, afterId, pageSize);
            case "followers" -> copyMapper.selectFollowers(memberId, afterId, pageSize);
            case "reportsMade" -> copyMapper.selectReportsMade(memberId, afterId, pageSize);
            case "shopVisits" -> copyMapper.selectShopVisits(memberId, afterId, pageSize);
            case "placesVisited" -> copyMapper.selectPlacesVisited(memberId, afterId, pageSize);
            case "usageEvents" -> copyMapper.selectUsageEvents(memberId, afterId, pageSize);
            case "pageViews" -> copyMapper.selectPageViews(memberId, afterId, pageSize);
            case "interestProfile" -> copyMapper.selectInterestProfile(memberId);
            case "supportTickets" -> copyMapper.selectSupportTickets(memberId, afterId, pageSize);
            case "walks" -> copyMapper.selectWalks(memberId, afterId, pageSize);
            case "tracks" -> copyMapper.selectTracks(memberId, afterId, pageSize);
            case "timeCapsules" -> copyMapper.selectTimeCapsules(memberId, afterId, pageSize);
            case "withdrawals" -> copyMapper.selectWithdrawals(memberId, afterId, pageSize);
            case "wechatWithdrawals" -> copyMapper.selectWechatWithdrawals(memberId, afterId, pageSize);
            case "balance" -> copyMapper.selectBalance(memberId, afterId, pageSize);
            case "refunds" -> copyMapper.selectRefunds(memberId, afterId, pageSize);
            case "passOrders" -> copyMapper.selectPassOrders(memberId, afterId, pageSize);
            case "passes" -> copyMapper.selectPasses(memberId, afterId, pageSize);
            case "workshopOrders" -> copyMapper.selectWorkshopOrders(memberId, afterId, pageSize);
            case "bundleOrders" -> copyMapper.selectBundleOrders(memberId, afterId, pageSize);
            case "productOrders" -> copyMapper.selectProductOrders(memberId, afterId, pageSize);
            case "ticketEntitlements" -> copyMapper.selectTicketEntitlements(memberId, afterId, pageSize);
            default -> throw new IllegalStateException("副本段没有查询:" + key);
        };
    }

    private long count(String key, Long memberId) {
        return switch (key) {
            case "addresses" -> copyMapper.countAddresses(memberId);
            case "consents" -> copyMapper.countConsents(memberId);
            case "tickets" -> copyMapper.countTickets(memberId);
            case "orders" -> copyMapper.countOrders(memberId);
            case "points" -> copyMapper.countPoints(memberId);
            case "stamps" -> copyMapper.countStamps(memberId);
            case "posts" -> copyMapper.countPosts(memberId);
            case "postComments" -> copyMapper.countPostComments(memberId);
            case "clubPosts" -> copyMapper.countClubPosts(memberId);
            case "clubPostComments" -> copyMapper.countClubPostComments(memberId);
            case "reviews" -> copyMapper.countReviews(memberId);
            case "messagesSent" -> copyMapper.countMessagesSent(memberId);
            case "clubs" -> copyMapper.countClubs(memberId);
            case "following" -> copyMapper.countFollowing(memberId);
            case "followers" -> copyMapper.countFollowers(memberId);
            case "reportsMade" -> copyMapper.countReportsMade(memberId);
            case "shopVisits" -> copyMapper.countShopVisits(memberId);
            case "placesVisited" -> copyMapper.countPlacesVisited(memberId);
            case "usageEvents" -> copyMapper.countUsageEvents(memberId);
            case "pageViews" -> copyMapper.countPageViews(memberId);
            case "supportTickets" -> copyMapper.countSupportTickets(memberId);
            case "walks" -> copyMapper.countWalks(memberId);
            case "tracks" -> copyMapper.countTracks(memberId);
            case "timeCapsules" -> copyMapper.countTimeCapsules(memberId);
            case "withdrawals" -> copyMapper.countWithdrawals(memberId);
            case "wechatWithdrawals" -> copyMapper.countWechatWithdrawals(memberId);
            case "balance" -> copyMapper.countBalance(memberId);
            case "refunds" -> copyMapper.countRefunds(memberId);
            case "passOrders" -> copyMapper.countPassOrders(memberId);
            case "passes" -> copyMapper.countPasses(memberId);
            case "workshopOrders" -> copyMapper.countWorkshopOrders(memberId);
            case "bundleOrders" -> copyMapper.countBundleOrders(memberId);
            case "productOrders" -> copyMapper.countProductOrders(memberId);
            case "ticketEntitlements" -> copyMapper.countTicketEntitlements(memberId);
            default -> throw new IllegalStateException("副本段没有计数:" + key);
        };
    }

    private Status view(MemberDataCopyRequest row, String sessionKey) {
        if (row == null) return null;
        int max = row.getMaxDownloads() == null ? MAX_DOWNLOADS : row.getMaxDownloads();
        int used = row.getDownloadCount() == null ? 0 : row.getDownloadCount();
        String state = !row.getExpiresAt().after(Date.from(clock.instant())) ? "EXPIRED"
                : used >= max ? "USED_UP" : "READY";
        return new Status(row.getRequestNo(), row.getRequestedAt(), row.getExpiresAt(), max, used,
                Math.max(0, max - used), state, sameSession(row, sessionHash(sessionKey)));
    }

    private static boolean sameSession(MemberDataCopyRequest row, String sessionHash) {
        return sessionHash != null && row.getProofSessionHash() != null
                && MessageDigest.isEqual(row.getProofSessionHash().getBytes(StandardCharsets.US_ASCII),
                sessionHash.getBytes(StandardCharsets.US_ASCII));
    }

    /** 只存会话令牌标识的 SHA-256，库里没有能直接拿去用的令牌。 */
    static String sessionHash(String sessionKey) {
        if (sessionKey == null || sessionKey.isBlank()) return null;
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(sessionKey.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String newRequestNo() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private static final class CountingStream extends FilterOutputStream {
        long count;

        CountingStream(OutputStream out) {
            super(out);
        }

        @Override
        public void write(int b) throws IOException {
            out.write(b);
            count++;
        }

        @Override
        public void write(byte[] b, int off, int len) throws IOException {
            out.write(b, off, len);
            count += len;
        }
    }
}
