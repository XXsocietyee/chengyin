package com.chengyinhub.business.service.support.externalgame;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.alibaba.fastjson2.JSONWriter;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.ExternalGameSubmission;
import com.chengyinhub.business.mapper.ExternalGameSubmissionMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.support.AuthorWriteReceiptService;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 外部小游戏(H5 / Cocos Web 构建)投稿 → 审核 → 发布 → 目录下载。
 *
 * <p>状态:PENDING(待审,默认 3 天审核窗)→ APPROVED / REJECTED;作者可撤回 PENDING(CANCELLED),
 * 可对 REJECTED / CANCELLED 重新提交(回到 PENDING)。APPROVED 由作者发布进目录(同一 gameId 只保留一个已发布版本),
 * 后台可下架。只收免费游戏(monetization=NONE)。写操作复用 {@link AuthorWriteReceiptService}:
 * 同作者同 requestId 同内容只执行一次,丢包重发拿回原结果。</p>
 */
@Service
public class ExternalGameService {
    public static final String MONETIZATION = "NONE";
    public static final long REVIEW_WINDOW_MS = 3L * 24 * 60 * 60 * 1000;
    public static final Set<String> REPORT_REASONS = Set.of("INAPPROPRIATE_CONTENT", "MALICIOUS_CODE",
            "PAYMENT_OR_SCAM", "COPYRIGHT", "BROKEN", "OTHER");

    private final ExternalGameSubmissionMapper mapper;
    private final AuthorWriteReceiptService receipts;
    private final ExternalGameSigner signer;
    private final Function<Long, Long> templateOwner;

    @Autowired
    public ExternalGameService(ExternalGameSubmissionMapper mapper, AuthorWriteReceiptService receipts,
                               ExternalGameSigner signer, ICmsMemberTemplateService templates) {
        this(mapper, receipts, signer, id -> {
            CmsMemberTemplate template = templates.selectCmsMemberTemplateById(id);
            return template == null || !Integer.valueOf(0).equals(template.getDelFlag()) ? null : template.getMemberId();
        });
    }

    public ExternalGameService(ExternalGameSubmissionMapper mapper, AuthorWriteReceiptService receipts,
                               ExternalGameSigner signer, Function<Long, Long> templateOwner) {
        this.mapper = mapper;
        this.receipts = receipts;
        this.signer = signer;
        this.templateOwner = templateOwner;
    }

    // ---------------------------------------------------------------- author writes

    public AjaxResult submit(Long author, String requestId, String monetization, byte[] archive) {
        requireAuthor(author);
        requireMonetization(monetization);
        ExternalGamePackageValidator.Parsed parsed = validate(archive);
        Map<String, Object> input = Map.of("archiveSha256", parsed.archiveSha256());
        return receipts.execute(author, "EXTERNAL_GAME_SUBMIT", requestId, input, () -> {
            if (mapper.countOtherAuthors(parsed.gameId(), author) > 0) {
                return new AjaxResult(409, "游戏标识已被其他作者占用");
            }
            ExternalGameSubmission row = rowFrom(parsed, author);
            row.setStatus(ExternalGameSubmission.PENDING);
            if (mapper.insert(row) != 1 || mapper.insertArchive(row.getId(), new String(archive, StandardCharsets.UTF_8)) != 1) {
                throw new IllegalStateException("投稿写入失败");
            }
            return AjaxResult.success("已提交审核", submissionFact(mapper.selectById(row.getId())));
        });
    }

    public AjaxResult resubmit(Long author, Long submissionId, String requestId, String monetization, byte[] archive) {
        requireAuthor(author);
        requireMonetization(monetization);
        ExternalGamePackageValidator.Parsed parsed = validate(archive);
        Map<String, Object> input = Map.of("submissionId", String.valueOf(submissionId), "archiveSha256", parsed.archiveSha256());
        return receipts.execute(author, "EXTERNAL_GAME_RESUBMIT", requestId, input, () -> {
            ExternalGameSubmission current = owned(author, submissionId, true);
            if (current == null) return new AjaxResult(404, "投稿不存在");
            if (!parsed.gameId().equals(current.getGameId())) return new AjaxResult(400, "重新提交不能更换游戏标识");
            if (!ExternalGameSubmission.REJECTED.equals(current.getStatus())
                    && !ExternalGameSubmission.CANCELLED.equals(current.getStatus())) {
                return new AjaxResult(409, "只有被拒或已撤回的投稿可以重新提交");
            }
            ExternalGameSubmission row = rowFrom(parsed, author);
            row.setId(submissionId);
            if (mapper.updateResubmitted(row) != 1
                    || mapper.replaceArchive(submissionId, new String(archive, StandardCharsets.UTF_8)) != 1) {
                return new AjaxResult(409, "投稿状态已变化，请刷新");
            }
            return AjaxResult.success("已重新提交审核", submissionFact(mapper.selectById(submissionId)));
        });
    }

    public AjaxResult cancel(Long author, Long submissionId, String requestId) {
        requireAuthor(author);
        return receipts.execute(author, "EXTERNAL_GAME_CANCEL", requestId, Map.of("submissionId", String.valueOf(submissionId)), () -> {
            ExternalGameSubmission current = owned(author, submissionId, true);
            if (current == null) return new AjaxResult(404, "投稿不存在");
            if (mapper.updateStatus(submissionId, ExternalGameSubmission.PENDING, ExternalGameSubmission.CANCELLED, null, null) != 1) {
                return new AjaxResult(409, "只有待审核的投稿可以撤回");
            }
            return AjaxResult.success("已撤回", submissionFact(mapper.selectById(submissionId)));
        });
    }

    /** 作者把审核通过的版本发布进目录;同一 gameId 之前发布的版本自动下架。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> publish(Long author, Long submissionId) {
        requireAuthor(author);
        ExternalGameSubmission current = owned(author, submissionId, true);
        if (current == null) throw new ServiceException("投稿不存在", 404);
        if (!ExternalGameSubmission.APPROVED.equals(current.getStatus())) throw new ServiceException("审核通过后才能发布", 409);
        mapper.unpublishGame(current.getGameId());
        if (mapper.updatePublished(submissionId, 1) != 1) throw new ServiceException("投稿状态已变化，请刷新", 409);
        return submissionFact(mapper.selectById(submissionId));
    }

    /** 把投稿关联到作者本人的模板(模板 → 外部游戏入口)。templateId 为 null 表示解除关联。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> linkTemplate(Long author, Long submissionId, Long templateId) {
        requireAuthor(author);
        ExternalGameSubmission current = owned(author, submissionId, true);
        if (current == null) throw new ServiceException("投稿不存在", 404);
        if (templateId != null) {
            if (templateId <= 0) throw new ServiceException("模板参数无效", 400);
            Long owner = templateOwner.apply(templateId);
            if (owner == null || !owner.equals(author)) throw new ServiceException("只能关联自己的模板", 403);
        }
        mapper.updateTemplate(submissionId, templateId);
        return submissionFact(mapper.selectById(submissionId));
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> report(Long reporter, String requestId, String gameId, String version, String sha256,
                                      String reasonCode, String detail, boolean blocked) {
        requireAuthor(reporter);
        if (requestId == null || !requestId.matches("[A-Za-z0-9._:-]{8,64}")
                || !ExternalGamePackageValidator.isValidPackageId(gameId)
                || reasonCode == null || !REPORT_REASONS.contains(reasonCode)
                || (version != null && version.length() > 32)
                || (sha256 != null && !sha256.matches("[0-9a-f]{64}"))) {
            throw new ServiceException("举报参数无效", 400);
        }
        String text = detail == null ? null : detail.trim();
        if ("OTHER".equals(reasonCode) && (text == null || text.isEmpty())) throw new ServiceException("请写明举报原因", 400);
        if (text != null && text.codePointCount(0, text.length()) > 500) throw new ServiceException("举报说明最多 500 字", 400);
        Long existing = mapper.selectReportId(reporter, requestId);
        if (existing == null) {
            try {
                mapper.insertReport(reporter, requestId, gameId, version, sha256, reasonCode, text, blocked ? 1 : 0);
            } catch (org.springframework.dao.DuplicateKeyException replay) { /* 并发重放,下面回读 */ }
            existing = mapper.selectReportId(reporter, requestId);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reportId", String.valueOf(existing));
        data.put("knownToCatalog", mapper.selectPublishedByGameId(gameId) != null);
        return data;
    }

    // ---------------------------------------------------------------- author / player reads

    public Map<String, Object> mine(Long author, String cursor, Integer limit) {
        requireAuthor(author);
        int size = limit(limit);
        List<ExternalGameSubmission> rows = mapper.selectByAuthor(author, cursorId(cursor), size + 1);
        return page(rows, size, this::submissionFact);
    }

    public Map<String, Object> detail(Long author, Long submissionId) {
        requireAuthor(author);
        ExternalGameSubmission row = owned(author, submissionId, false);
        if (row == null) throw new ServiceException("投稿不存在", 404);
        return submissionFact(row);
    }

    public Map<String, Object> catalog(String cursor, Integer limit) {
        int size = limit(limit);
        List<ExternalGameSubmission> rows = mapper.selectPublished(cursorId(cursor), size + 1);
        return page(rows, size, this::catalogFact);
    }

    public Map<String, Object> catalogDetail(String gameId) {
        ExternalGameSubmission row = published(gameId);
        return catalogFact(row);
    }

    /** 下载已发布包:manifest.signature 换成服务端签名(未配置签名则为空串);内容与摘要不变。 */
    public byte[] packageBytes(String gameId, Long version) {
        ExternalGameSubmission row = published(gameId);
        if (version != null && !version.equals(row.getId())) throw new ServiceException("该版本已不在目录中", 410);
        String archive = mapper.selectArchive(row.getId());
        if (archive == null) throw new ServiceException("游戏包不存在", 404);
        JSONObject root = JSON.parseObject(archive);
        JSONObject manifest = root.getJSONObject("manifest");
        manifest.put("signature", signer.sign(canonicalOf(manifest)));
        return JSON.toJSONString(root, JSONWriter.Feature.WriteMapNullValue).getBytes(StandardCharsets.UTF_8);
    }

    public Map<String, Object> signingKey() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("configured", signer.configured());
        data.put("algorithm", "Ed25519");
        data.put("keyId", signer.configured() ? signer.keyId() : null);
        data.put("publicKeyRaw", signer.configured() ? Base64.getEncoder().encodeToString(signer.publicKeyRaw()) : null);
        return data;
    }

    // ---------------------------------------------------------------- back office review

    public List<Map<String, Object>> reviewList(String status, Long beforeId, Integer limit) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (ExternalGameSubmission row : mapper.selectForReview(status, beforeId, limit(limit))) {
            Map<String, Object> fact = submissionFact(row);
            fact.put("authorMemberId", row.getAuthorMemberId());
            fact.put("packageBytes", row.getPackageBytes());
            fact.put("fileCount", row.getFileCount());
            fact.put("permissions", JSON.parseArray(row.getPermissionsJson(), String.class));
            fact.put("allowedDomains", JSON.parseArray(row.getAllowedDomainsJson(), String.class));
            fact.put("sha256", row.getPackageSha256());
            fact.put("published", Integer.valueOf(1).equals(row.getPublished()));
            out.add(fact);
        }
        return out;
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> approve(Long submissionId, String reviewer) {
        requireReviewer(reviewer);
        if (mapper.updateStatus(submissionId, ExternalGameSubmission.PENDING, ExternalGameSubmission.APPROVED, null, reviewer) != 1) {
            throw new ServiceException("只有待审核的投稿可以通过", 409);
        }
        return submissionFact(mapper.selectById(submissionId));
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> reject(Long submissionId, String reason, String reviewer) {
        requireReviewer(reviewer);
        String text = reason == null ? "" : reason.trim();
        if (text.isEmpty() || text.codePointCount(0, text.length()) > 500) throw new ServiceException("驳回原因需为 1–500 字", 400);
        if (mapper.updateStatus(submissionId, ExternalGameSubmission.PENDING, ExternalGameSubmission.REJECTED, text, reviewer) != 1) {
            throw new ServiceException("只有待审核的投稿可以驳回", 409);
        }
        return submissionFact(mapper.selectById(submissionId));
    }

    /** 后台下架:已发布版本退出目录(状态仍为 APPROVED,作者可再发布;要彻底拒绝请先下架再由作者重提)。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> takedown(Long submissionId, String reviewer) {
        requireReviewer(reviewer);
        ExternalGameSubmission row = mapper.selectByIdForUpdate(submissionId);
        if (row == null) throw new ServiceException("投稿不存在", 404);
        mapper.updatePublished(submissionId, 0);
        return submissionFact(mapper.selectById(submissionId));
    }

    // ---------------------------------------------------------------- helpers

    private ExternalGamePackageValidator.Parsed validate(byte[] archive) {
        try {
            return ExternalGamePackageValidator.validate(archive);
        } catch (ExternalGamePackageValidator.Rejected rejected) {
            throw new ServiceException(rejected.getMessage(), 400);
        }
    }

    private ExternalGameSubmission rowFrom(ExternalGamePackageValidator.Parsed parsed, Long author) {
        ExternalGameSubmission row = new ExternalGameSubmission();
        row.setAuthorMemberId(author);
        row.setGameId(parsed.gameId());
        row.setVersion(parsed.version());
        row.setName(parsed.name());
        row.setAuthorName(parsed.author());
        row.setSummary(parsed.summary());
        row.setContentRating(parsed.contentRating());
        row.setEntry(parsed.entry());
        row.setPermissionsJson(JSON.toJSONString(parsed.permissions()));
        row.setAllowedDomainsJson(JSON.toJSONString(parsed.allowedDomains()));
        row.setPackageSha256(parsed.sha256());
        row.setArchiveSha256(parsed.archiveSha256());
        row.setPackageBytes(parsed.packageBytes());
        row.setFileCount(parsed.fileCount());
        row.setReviewDueAt(new Date(System.currentTimeMillis() + REVIEW_WINDOW_MS));
        return row;
    }

    private ExternalGameSubmission owned(Long author, Long submissionId, boolean lock) {
        if (submissionId == null || submissionId <= 0) throw new ServiceException("投稿参数无效", 400);
        ExternalGameSubmission row = lock ? mapper.selectByIdForUpdate(submissionId) : mapper.selectById(submissionId);
        return row == null || !author.equals(row.getAuthorMemberId()) ? null : row;
    }

    private ExternalGameSubmission published(String gameId) {
        if (!ExternalGamePackageValidator.isValidPackageId(gameId)) throw new ServiceException("游戏标识无效", 400);
        ExternalGameSubmission row = mapper.selectPublishedByGameId(gameId);
        if (row == null) throw new ServiceException("游戏不在目录中", 404);
        return row;
    }

    Map<String, Object> submissionFact(ExternalGameSubmission row) {
        Map<String, Object> fact = new LinkedHashMap<>();
        fact.put("submissionId", String.valueOf(row.getId()));
        fact.put("gameId", row.getGameId());
        fact.put("version", row.getVersion());
        fact.put("name", row.getName());
        fact.put("status", row.getStatus());
        fact.put("rejectReason", row.getRejectReason());
        fact.put("canCancel", ExternalGameSubmission.PENDING.equals(row.getStatus()));
        fact.put("canResubmit", ExternalGameSubmission.REJECTED.equals(row.getStatus())
                || ExternalGameSubmission.CANCELLED.equals(row.getStatus()));
        fact.put("canPublish", ExternalGameSubmission.APPROVED.equals(row.getStatus())
                && !Integer.valueOf(1).equals(row.getPublished()));
        fact.put("published", Integer.valueOf(1).equals(row.getPublished()));
        fact.put("templateId", row.getTemplateId());
        fact.put("reviewDueAt", row.getReviewDueAt() == null ? null : Instant.ofEpochMilli(row.getReviewDueAt().getTime()).toString());
        fact.put("monetization", MONETIZATION);
        return fact;
    }

    Map<String, Object> catalogFact(ExternalGameSubmission row) {
        Map<String, Object> fact = new LinkedHashMap<>();
        fact.put("submissionId", String.valueOf(row.getId()));
        fact.put("gameId", row.getGameId());
        fact.put("version", row.getVersion());
        fact.put("name", row.getName());
        fact.put("author", row.getAuthorName());
        fact.put("summary", row.getSummary());
        fact.put("contentRating", row.getContentRating());
        fact.put("permissions", JSON.parseArray(row.getPermissionsJson(), String.class));
        fact.put("allowedDomains", JSON.parseArray(row.getAllowedDomainsJson(), String.class));
        fact.put("sha256", row.getPackageSha256());
        fact.put("monetization", MONETIZATION);
        fact.put("packageBytes", row.getPackageBytes());
        fact.put("fileCount", row.getFileCount());
        fact.put("templateId", row.getTemplateId());
        fact.put("downloadPath", "/api/external-game/catalog/" + row.getGameId() + "/package?v=" + row.getId());
        fact.put("downloadExpiresAt", null);
        return fact;
    }

    private static String canonicalOf(JSONObject manifest) {
        List<String> perms = manifest.getJSONArray("permissions") == null ? List.of()
                : manifest.getJSONArray("permissions").toJavaList(String.class);
        List<String> domains = manifest.getJSONArray("allowedDomains") == null ? List.of()
                : manifest.getJSONArray("allowedDomains").toJavaList(String.class);
        String rating = manifest.getString("contentRating") == null ? "4+" : manifest.getString("contentRating");
        return ExternalGameSigner.canonical(manifest.getString("id"), manifest.getString("name"),
                manifest.getString("version"), manifest.getString("entry"), perms, rating, domains,
                manifest.getString("sha256").trim());
    }

    private static <T> Map<String, Object> page(List<T> rows, int size, Function<T, Map<String, Object>> fact) {
        boolean more = rows.size() > size;
        List<Map<String, Object>> items = new ArrayList<>();
        for (int i = 0; i < Math.min(size, rows.size()); i++) items.add(fact.apply(rows.get(i)));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", items);
        data.put("hasMore", more);
        data.put("nextCursor", more && !items.isEmpty() ? items.get(items.size() - 1).get("submissionId") : null);
        return data;
    }

    private static Long cursorId(String cursor) {
        if (cursor == null || cursor.isBlank()) return null;
        if (!cursor.matches("[1-9][0-9]{0,18}")) throw new ServiceException("分页参数无效", 400);
        return Long.valueOf(cursor);
    }

    private static int limit(Integer limit) { return limit == null || limit <= 0 ? 20 : Math.min(limit, 50); }

    private static void requireAuthor(Long author) {
        if (author == null || author <= 0) throw new ServiceException("请先登录", 401);
    }

    private static void requireReviewer(String reviewer) {
        if (reviewer == null || reviewer.isBlank()) throw new ServiceException("审核人缺失", 401);
    }

    private static void requireMonetization(String monetization) {
        if (monetization != null && !MONETIZATION.equals(monetization)) {
            throw new ServiceException("外部游戏只收免费游戏(monetization=NONE)", 400);
        }
    }
}
