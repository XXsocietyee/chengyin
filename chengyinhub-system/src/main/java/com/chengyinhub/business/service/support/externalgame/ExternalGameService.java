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
import com.chengyinhub.business.service.support.armodel.ArModelImportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
    private final ExternalGameLinkPolicy linkPolicy;
    private final ExternalGameLinkMetadataFetcher metadataFetcher;
    /** AR_SCENE + AR_MODEL 来源用;未接线(旧构造器/测试)时为 null,AR 模型来源一律拒绝。 */
    private final ArModelImportService arModels;

    @Autowired
    public ExternalGameService(ExternalGameSubmissionMapper mapper, AuthorWriteReceiptService receipts,
                               ExternalGameSigner signer, ICmsMemberTemplateService templates,
                               ExternalGameLinkMetadataFetcher metadataFetcher, ArModelImportService arModels,
                               @Value("${chengyin.external-game.link.allowed-hosts:}") String allowedHosts) {
        this(mapper, receipts, signer, id -> {
            CmsMemberTemplate template = templates.selectCmsMemberTemplateById(id);
            return template == null || !Integer.valueOf(0).equals(template.getDelFlag()) ? null : template.getMemberId();
        }, ExternalGameLinkPolicy.fromConfig(allowedHosts), metadataFetcher, arModels);
    }

    public ExternalGameService(ExternalGameSubmissionMapper mapper, AuthorWriteReceiptService receipts,
                               ExternalGameSigner signer, Function<Long, Long> templateOwner) {
        this(mapper, receipts, signer, templateOwner, ExternalGameLinkPolicy.defaults(),
                link -> ExternalGameLinkMetadata.unavailable("NOT_CONFIGURED"), null);
    }

    public ExternalGameService(ExternalGameSubmissionMapper mapper, AuthorWriteReceiptService receipts,
                               ExternalGameSigner signer, Function<Long, Long> templateOwner,
                               ExternalGameLinkPolicy linkPolicy, ExternalGameLinkMetadataFetcher metadataFetcher,
                               ArModelImportService arModels) {
        this.mapper = mapper;
        this.receipts = receipts;
        this.signer = signer;
        this.templateOwner = templateOwner;
        this.linkPolicy = linkPolicy;
        this.metadataFetcher = metadataFetcher;
        this.arModels = arModels;
    }

    /** 链接 / AR 模型投稿参数(JSON body)。gameId 可空(按链接推导);name/summary 可空(取抓到的元数据)。 */
    public record LinkSubmission(String url, String gameKind, String gameId, String name, String summary,
                                 String contentRating, Long arModelId) { }

    // ---------------------------------------------------------------- author writes

    public AjaxResult submit(Long author, String requestId, String monetization, byte[] archive) {
        return submit(author, requestId, monetization, archive, null);
    }

    /** 上传游戏包;gameKind 可为 HTML_PACKAGE(默认)或 STORY_GAME(Twine/Ink 等导出的 H5 包)。 */
    public AjaxResult submit(Long author, String requestId, String monetization, byte[] archive, String gameKind) {
        requireAuthor(author);
        requireMonetization(monetization);
        ExternalGameKind kind = requireKind(gameKind, ExternalGameKind.Source.PACKAGE);
        ExternalGamePackageValidator.Parsed parsed = validate(archive);
        Map<String, Object> input = kind == ExternalGameKind.HTML_PACKAGE
                ? Map.of("archiveSha256", parsed.archiveSha256())
                : Map.of("archiveSha256", parsed.archiveSha256(), "gameKind", kind.name());
        return receipts.execute(author, "EXTERNAL_GAME_SUBMIT", requestId, input, () -> {
            if (mapper.countOtherAuthors(parsed.gameId(), author) > 0) {
                return new AjaxResult(409, "游戏标识已被其他作者占用");
            }
            ExternalGameSubmission row = rowFrom(parsed, author);
            row.setGameKind(kind.name());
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
            if (sourceOf(current) != ExternalGameKind.Source.PACKAGE) {
                return new AjaxResult(409, "链接/AR 模型投稿请用 resubmit-link 重新提交");
            }
            ExternalGameSubmission row = rowFrom(parsed, author);
            row.setGameKind(current.getGameKind());
            row.setId(submissionId);
            if (mapper.updateResubmitted(row) != 1
                    || mapper.replaceArchive(submissionId, new String(archive, StandardCharsets.UTF_8)) != 1) {
                return new AjaxResult(409, "投稿状态已变化，请刷新");
            }
            return AjaxResult.success("已重新提交审核", submissionFact(mapper.selectById(submissionId)));
        });
    }

    // ---------------------------------------------------------------- link / AR model writes (业主 12-19 #50 #51)

    /** 链接外部游戏(https + 白名单主机 + 元数据抓取 + 沙箱声明),或把已导入的 AR 模型发成 AR 场景。 */
    public AjaxResult submitLink(Long author, String requestId, LinkSubmission request) {
        requireAuthor(author);
        PreparedLink link = prepareLink(author, request);
        return receipts.execute(author, "EXTERNAL_GAME_LINK_SUBMIT", requestId, link.receiptInput(), () -> {
            if (mapper.countOtherAuthors(link.row().getGameId(), author) > 0) {
                return new AjaxResult(409, "游戏标识已被其他作者占用");
            }
            ExternalGameSubmission row = link.row();
            row.setStatus(ExternalGameSubmission.PENDING);
            if (mapper.insert(row) != 1) throw new IllegalStateException("投稿写入失败");
            return AjaxResult.success("已提交审核", submissionFact(mapper.selectById(row.getId())));
        });
    }

    public AjaxResult resubmitLink(Long author, Long submissionId, String requestId, LinkSubmission request) {
        requireAuthor(author);
        PreparedLink link = prepareLink(author, request);
        Map<String, Object> input = new LinkedHashMap<>(link.receiptInput());
        input.put("submissionId", String.valueOf(submissionId));
        return receipts.execute(author, "EXTERNAL_GAME_LINK_RESUBMIT", requestId, input, () -> {
            ExternalGameSubmission current = owned(author, submissionId, true);
            if (current == null) return new AjaxResult(404, "投稿不存在");
            if (sourceOf(current) == ExternalGameKind.Source.PACKAGE) {
                return new AjaxResult(409, "游戏包投稿请用 resubmit 上传新包");
            }
            if (!link.row().getGameId().equals(current.getGameId())) return new AjaxResult(400, "重新提交不能更换游戏标识");
            if (!ExternalGameSubmission.REJECTED.equals(current.getStatus())
                    && !ExternalGameSubmission.CANCELLED.equals(current.getStatus())) {
                return new AjaxResult(409, "只有被拒或已撤回的投稿可以重新提交");
            }
            ExternalGameSubmission row = link.row();
            row.setId(submissionId);
            if (mapper.updateResubmitted(row) != 1) return new AjaxResult(409, "投稿状态已变化，请刷新");
            return AjaxResult.success("已重新提交审核", submissionFact(mapper.selectById(submissionId)));
        });
    }

    private record PreparedLink(ExternalGameSubmission row, Map<String, Object> receiptInput) { }

    private PreparedLink prepareLink(Long author, LinkSubmission request) {
        if (request == null) throw new ServiceException("投稿参数无效", 400);
        ExternalGameKind.Source source = request.arModelId() != null ? ExternalGameKind.Source.AR_MODEL
                : ExternalGameKind.Source.LINK;
        ExternalGameKind kind = requireKind(request.gameKind(), source);
        String url = null, host = null, identity;
        ExternalGameLinkMetadata metadata = null;
        if (source == ExternalGameKind.Source.LINK) {
            ExternalGameLinkPolicy.Accepted accepted;
            try {
                accepted = linkPolicy.check(request.url());
            } catch (ExternalGameLinkPolicy.Rejected rejected) {
                throw new ServiceException(rejected.getMessage() + "(" + rejected.getCode() + ")", 400);
            }
            url = accepted.url();
            host = accepted.host();
            identity = url;
            metadata = metadataFetcher.fetch(accepted);
            if (metadata == null) metadata = ExternalGameLinkMetadata.unavailable("NO_RESULT");
        } else {
            if (request.url() != null && !request.url().isBlank()) {
                throw new ServiceException("AR 模型场景不需要链接(二选一)", 400);
            }
            if (arModels == null) throw new ServiceException("AR 模型服务不可用", 503);
            Long owner = arModels.ownerOf(request.arModelId());
            if (owner == null) throw new ServiceException("AR 模型不存在", 404);
            if (!owner.equals(author)) throw new ServiceException("只能使用自己导入的 AR 模型", 403);
            identity = "ar_model:" + request.arModelId();
        }
        String gameId = request.gameId() == null || request.gameId().isBlank()
                ? "link-" + sha256Hex(identity).substring(0, 16) : request.gameId().trim();
        if (!ExternalGamePackageValidator.isValidPackageId(gameId)) {
            throw new ServiceException("游戏标识无效，须为 3–64 位小写字母、数字、点、下划线或连字符", 400);
        }
        String name = firstNonBlank(request.name(), metadata == null ? null : metadata.title());
        if (name == null || name.codePointCount(0, name.length()) > 80) {
            throw new ServiceException("游戏名称不能为空且不能超过 80 个字符", 400);
        }
        String summary = firstNonBlank(request.summary(), metadata == null ? null : metadata.description());
        if (summary != null && summary.codePointCount(0, summary.length()) > 2000) {
            throw new ServiceException("简介最多 2000 字", 400);
        }
        String rating = request.contentRating() == null || request.contentRating().isBlank() ? "4+" : request.contentRating().trim();
        if (!ExternalGamePackageValidator.CONTENT_RATINGS.contains(rating)) {
            throw new ServiceException("内容分级无效，仅支持 4+、9+、12+、17+", 400);
        }
        String digest = sha256Hex(identity);
        ExternalGameSubmission row = new ExternalGameSubmission();
        row.setAuthorMemberId(author);
        row.setGameId(gameId);
        row.setVersion("1.0.0");
        row.setName(name);
        row.setSummary(summary);
        row.setContentRating(rating);
        row.setEntry(source == ExternalGameKind.Source.LINK ? "link" : "ar-model");
        row.setPermissionsJson("[]");
        row.setAllowedDomainsJson(JSON.toJSONString(host == null ? List.of() : List.of(host)));
        row.setPackageSha256(digest);
        row.setArchiveSha256(digest);
        row.setPackageBytes(0);
        row.setFileCount(0);
        row.setReviewDueAt(new Date(System.currentTimeMillis() + REVIEW_WINDOW_MS));
        row.setSourceKind(source.name());
        row.setGameKind(kind.name());
        row.setLinkUrl(url);
        row.setLinkHost(host);
        row.setArModelId(source == ExternalGameKind.Source.AR_MODEL ? request.arModelId() : null);
        row.setSandboxJson(JSON.toJSONString(ExternalGameSandbox.forKind(kind, source)));
        row.setLinkMetadataJson(metadata == null ? null : JSON.toJSONString(metadata.toMap(), JSONWriter.Feature.WriteMapNullValue));
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("identity", identity);
        input.put("gameKind", kind.name());
        input.put("gameId", gameId);
        input.put("name", name);
        input.put("contentRating", rating);
        if (summary != null) input.put("summary", summary);
        return new PreparedLink(row, input);
    }

    /** 种类目录:每种收哪些来源、用什么容器、默认沙箱，以及链接白名单。 */
    public Map<String, Object> kinds() {
        List<Map<String, Object>> kinds = new ArrayList<>();
        for (ExternalGameKind kind : ExternalGameKind.values()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("gameKind", kind.name());
            row.put("runtime", kind.runtime().name());
            List<String> sources = new ArrayList<>();
            for (ExternalGameKind.Source source : kind.sources()) sources.add(source.name());
            row.put("sources", sources);
            row.put("sandbox", ExternalGameSandbox.forKind(kind, kind.sources().iterator().next()));
            kinds.add(row);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kinds", kinds);
        data.put("linkSchemes", List.of("https"));
        data.put("linkAllowedHosts", linkPolicy.describe());
        data.put("monetization", MONETIZATION);
        return data;
    }

    /** 已发布 AR 模型场景:按端取模型短时地址(target=IOS|MINI_PROGRAM)。 */
    public Map<String, Object> catalogArModel(String gameId, String target) {
        ExternalGameSubmission row = published(gameId);
        if (sourceOf(row) != ExternalGameKind.Source.AR_MODEL || row.getArModelId() == null) {
            throw new ServiceException("该游戏不是 AR 模型场景", 409);
        }
        if (arModels == null) throw new ServiceException("AR 模型服务不可用", 503);
        return arModels.publishedVariantUrl(row.getArModelId(), target);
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
        if (sourceOf(row) != ExternalGameKind.Source.PACKAGE) {
            throw new ServiceException("链接/AR 模型游戏没有游戏包，请按 launch 打开", 409);
        }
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
        putKindFacts(fact, row);
        fact.put("linkUrl", row.getLinkUrl());
        fact.put("linkHost", row.getLinkHost());
        fact.put("arModelId", row.getArModelId() == null ? null : String.valueOf(row.getArModelId()));
        fact.put("linkMetadata", row.getLinkMetadataJson() == null ? null : JSON.parseObject(row.getLinkMetadataJson()));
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
        ExternalGameKind.Source source = sourceOf(row);
        fact.put("downloadPath", source == ExternalGameKind.Source.PACKAGE
                ? "/api/external-game/catalog/" + row.getGameId() + "/package?v=" + row.getId() : null);
        fact.put("downloadExpiresAt", null);
        putKindFacts(fact, row);
        Map<String, Object> launch = new LinkedHashMap<>();
        launch.put("type", source.name());
        if (source == ExternalGameKind.Source.LINK) {
            launch.put("url", row.getLinkUrl());
            com.alibaba.fastjson2.JSONObject meta = row.getLinkMetadataJson() == null ? null : JSON.parseObject(row.getLinkMetadataJson());
            launch.put("embeddable", meta == null ? null : meta.get("embeddable"));
            fact.put("coverUrl", meta == null ? null : meta.get("imageUrl"));
        } else if (source == ExternalGameKind.Source.AR_MODEL) {
            launch.put("arModelPath", "/api/external-game/catalog/" + row.getGameId() + "/ar-model?target=");
            launch.put("variants", arModels == null || row.getArModelId() == null ? List.of() : arModels.variantFacts(row.getArModelId()));
        } else {
            launch.put("downloadPath", fact.get("downloadPath"));
        }
        fact.put("launch", launch);
        return fact;
    }

    private static void putKindFacts(Map<String, Object> fact, ExternalGameSubmission row) {
        ExternalGameKind kind = kindOf(row);
        fact.put("sourceKind", sourceOf(row).name());
        fact.put("gameKind", kind.name());
        fact.put("runtime", kind.runtime().name());
        fact.put("sandbox", row.getSandboxJson() == null
                ? ExternalGameSandbox.forKind(kind, sourceOf(row)) : JSON.parseObject(row.getSandboxJson()));
    }

    static ExternalGameKind.Source sourceOf(ExternalGameSubmission row) {
        if (row == null || row.getSourceKind() == null) return ExternalGameKind.Source.PACKAGE;
        try { return ExternalGameKind.Source.valueOf(row.getSourceKind()); }
        catch (IllegalArgumentException e) { return ExternalGameKind.Source.PACKAGE; }
    }

    static ExternalGameKind kindOf(ExternalGameSubmission row) {
        ExternalGameKind kind = row == null ? null : ExternalGameKind.parse(row.getGameKind(), sourceOf(row));
        return kind == null ? ExternalGameKind.HTML_PACKAGE : kind;
    }

    private static ExternalGameKind requireKind(String value, ExternalGameKind.Source source) {
        ExternalGameKind kind = ExternalGameKind.parse(value, source);
        if (kind == null) throw new ServiceException("游戏种类无效", 400);
        if (!kind.accepts(source)) {
            throw new ServiceException("游戏种类 " + kind.name() + " 不支持来源 " + source.name(), 400);
        }
        return kind;
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.trim().isEmpty()) return a.trim();
        if (b != null && !b.trim().isEmpty()) return b.trim();
        return null;
    }

    private static String sha256Hex(String text) {
        try {
            return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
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
