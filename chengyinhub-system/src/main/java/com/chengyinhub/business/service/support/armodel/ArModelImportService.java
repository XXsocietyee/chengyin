package com.chengyinhub.business.service.support.armodel;

import com.chengyinhub.business.domain.ArModelImport;
import com.chengyinhub.business.domain.ArModelVariant;
import com.chengyinhub.business.mapper.ArModelImportMapper;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * AR 模型导入(业主 2026-12-19 #16 / #51 / Q15)。
 *
 * <p>流程:作者上传 → {@link ArModelInspector} 服务端校验(格式、50 MB、30 万面)→ 源文件进私有存储 →
 * 按两端规划版本:iOS 要 USDZ(.reality 原生可放),小程序要 GLB ≤ 10 MB。原文件能直接用的版本立即 READY,
 * 需要转换的置 PENDING,由 {@code arModelConvertTask.run()} 调 {@link ArModelConverter} 转换并复核(面数、体积)。
 * 转换器没配置时 PENDING 原样等待，不伪造成功，也不判失败。
 *
 * <p>幂等:app_ar_model_import 的唯一键 (owner_member_id, request_id) —— 同作者同 requestId 同文件重放拿回原结果，
 * 同 requestId 换文件 409。不借用 AuthorWriteReceiptService(那是冻结了消费者清单的存储端口)。
 */
@Service
public class ArModelImportService {
    public static final int MAX_ATTEMPTS = 3;
    public static final int SIGNED_URL_SECONDS = 600;

    private final ArModelImportMapper mapper;
    private final ArModelStorage storage;
    private final ArModelConverter converter;

    public ArModelImportService(ArModelImportMapper mapper, ArModelStorage storage, ArModelConverter converter) {
        this.mapper = mapper;
        this.storage = storage;
        this.converter = converter;
    }

    // ---------------------------------------------------------------- author

    @org.springframework.transaction.annotation.Transactional(rollbackFor = Exception.class)
    public AjaxResult importModel(Long owner, String requestId, String fileName, byte[] data) {
        requireOwner(owner);
        if (requestId == null || !requestId.matches("[A-Za-z0-9._:-]{8,64}")) {
            throw new ServiceException("requestId 无效(8–64 位字母数字或 ._:-)", 400);
        }
        String name = safeName(fileName);
        ArModelInspector.Inspection inspection;
        try {
            inspection = ArModelInspector.inspect(name, data);
        } catch (ArModelInspector.Rejected rejected) {
            throw new ServiceException(rejected.getMessage() + "(" + rejected.getCode() + ")", 400);
        }
        String sha = sha256(data);
        ArModelImport existing = mapper.selectImportByRequest(owner, requestId);
        if (existing != null) return replay(existing, sha);
        ArModelFormat format = inspection.format();
        String sourceKey = objectKey(sha, format);
        storage.put(sourceKey, data, format.contentType());
        ArModelImport row = new ArModelImport();
        row.setOwnerMemberId(owner);
        row.setRequestId(requestId);
        row.setSourceFormat(format.name());
        row.setSourceName(name);
        row.setSourceBytes(inspection.bytes());
        row.setSourceSha256(sha);
        row.setSourceObjectKey(sourceKey);
        row.setFaceCount(inspection.faces());
        row.setNote(inspection.note());
        try {
            if (mapper.insertImport(row) != 1 || row.getId() == null) throw new IllegalStateException("模型导入写入失败");
        } catch (org.springframework.dao.DuplicateKeyException concurrent) {
            // 同号并发:另一请求已落库(内容寻址对象 key 相同，重复写入无害)。回读原结果。
            ArModelImport winner = mapper.selectImportByRequest(owner, requestId);
            if (winner == null) throw concurrent;
            return replay(winner, sha);
        }
        for (ArModelVariant variant : plan(row, format, inspection)) {
            if (mapper.insertVariant(variant) != 1) throw new IllegalStateException("模型版本写入失败");
        }
        return AjaxResult.success("已导入", fact(mapper.selectImportById(row.getId())));
    }

    /** 同号重放:同一文件拿回原结果;换了文件 409,不覆盖。 */
    private AjaxResult replay(ArModelImport existing, String sha) {
        if (!sha.equals(existing.getSourceSha256())) {
            return new AjaxResult(409, "该 requestId 已用于另一个文件，请换一个 requestId");
        }
        return AjaxResult.success("已导入", fact(existing));
    }

    public Map<String, Object> detail(Long owner, Long importId) {
        return fact(owned(owner, importId));
    }

    public Map<String, Object> mine(Long owner, String cursor, Integer limit) {
        requireOwner(owner);
        int size = limit == null || limit <= 0 ? 20 : Math.min(limit, 50);
        Long before = null;
        if (cursor != null && !cursor.isBlank()) {
            if (!cursor.matches("[1-9][0-9]{0,18}")) throw new ServiceException("分页参数无效", 400);
            before = Long.valueOf(cursor);
        }
        List<ArModelImport> rows = mapper.selectImportsByOwner(owner, before, size + 1);
        List<Map<String, Object>> items = new ArrayList<>();
        for (int i = 0; i < Math.min(size, rows.size()); i++) items.add(fact(rows.get(i)));
        Map<String, Object> page = new LinkedHashMap<>();
        page.put("items", items);
        page.put("hasMore", rows.size() > size);
        page.put("nextCursor", rows.size() > size && !items.isEmpty() ? items.get(items.size() - 1).get("importId") : null);
        return page;
    }

    /** 本人某端 READY 版本的短时地址。 */
    public Map<String, Object> variantUrl(Long owner, Long importId, String target) {
        ArModelImport row = owned(owner, importId);
        return signedVariant(row, target);
    }

    /** 已审核发布的 AR 场景游戏给玩家取模型(调用方已核对游戏在目录中)。 */
    public Map<String, Object> publishedVariantUrl(Long importId, String target) {
        ArModelImport row = importId == null ? null : mapper.selectImportById(importId);
        if (row == null) throw new ServiceException("模型不存在", 404);
        return signedVariant(row, target);
    }

    /** 模型归属(给外部游戏 AR_SCENE 关联校验用);不存在返回 null。 */
    public Long ownerOf(Long importId) {
        if (importId == null || importId <= 0) return null;
        ArModelImport row = mapper.selectImportById(importId);
        return row == null ? null : row.getOwnerMemberId();
    }

    /** 某导入在各端的状态摘要(不含对象 key)。 */
    public List<Map<String, Object>> variantFacts(Long importId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (ArModelVariant v : mapper.selectVariantsByImport(importId)) out.add(variantFact(v));
        return out;
    }

    public static Map<String, Object> formats() {
        List<Map<String, Object>> formats = new ArrayList<>();
        for (ArModelFormat f : ArModelFormat.values()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("format", f.name());
            row.put("extension", f.extension());
            row.put("ios", f.iosNative() ? "NATIVE" : f.convertibleToUsdz() ? "CONVERTED_TO_USDZ" : "UNSUPPORTED");
            row.put("miniProgram", f.miniProgramNative() ? "NATIVE" : f.convertibleToGlb() ? "CONVERTED_TO_GLB" : "UNSUPPORTED");
            formats.add(row);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("formats", formats);
        data.put("appMaxBytes", ArModelInspector.APP_MAX_BYTES);
        data.put("appMaxFaces", ArModelInspector.APP_MAX_FACES);
        data.put("miniProgramMaxGlbBytes", ArModelInspector.MINI_PROGRAM_MAX_GLB_BYTES);
        data.put("upload", "PUT /api/ar-model/imports?requestId=&fileName= (Content-Type: application/octet-stream)");
        return data;
    }

    // ---------------------------------------------------------------- conversion job

    /** 处理待转换版本。返回 {converted, failed, waitingForConverter}。由 arModelConvertTask 定时调用。 */
    public Map<String, Integer> processPending(int limit) {
        int converted = 0, failed = 0, waiting = 0;
        for (ArModelVariant pending : mapper.selectPendingVariants(MAX_ATTEMPTS, Math.max(1, Math.min(limit, 100)))) {
            ArModelImport source = mapper.selectImportById(pending.getImportId());
            if (source == null) continue;
            ArModelFormat sourceFormat = ArModelFormat.valueOf(source.getSourceFormat());
            ArModelFormat target = ArModelFormat.valueOf(pending.getFormat());
            if (!converter.supports(sourceFormat, target)) { waiting++; continue; }
            int attempt = (pending.getAttempts() == null ? 0 : pending.getAttempts()) + 1;
            byte[] output;
            try {
                output = converter.convert(sourceFormat, storage.get(source.getSourceObjectKey()), target);
            } catch (ArModelConverter.ConversionFailed e) {
                if (attempt >= MAX_ATTEMPTS) { finish(pending, ArModelVariant.FAILED, null, null, null, e.getMessage()); failed++; }
                else mapper.bumpVariantAttempt(pending.getId(), e.getMessage());
                continue;
            }
            Long faces;
            try {
                if (target == ArModelFormat.GLB) faces = ArModelInspector.glbFaces(output);
                else faces = ArModelInspector.usdz(output).faces();
            } catch (ArModelInspector.Rejected rejected) {
                finish(pending, ArModelVariant.FAILED, null, null, null, "OUTPUT_" + rejected.getCode());
                failed++;
                continue;
            }
            if (faces != null && faces > ArModelInspector.APP_MAX_FACES) {
                finish(pending, ArModelVariant.FAILED, null, null, faces, "TOO_MANY_FACES");
                failed++;
                continue;
            }
            if (ArModelVariant.TARGET_MINI_PROGRAM.equals(pending.getTarget())
                    && output.length > ArModelInspector.MINI_PROGRAM_MAX_GLB_BYTES) {
                finish(pending, ArModelVariant.TOO_LARGE, null, (long) output.length, faces, "MINI_PROGRAM_GLB_OVER_10MB");
                failed++;
                continue;
            }
            String sha = sha256(output);
            String key = objectKey(sha, target);
            storage.put(key, output, target.contentType());
            finish(pending, ArModelVariant.READY, key, (long) output.length, faces, null);
            converted++;
        }
        Map<String, Integer> result = new LinkedHashMap<>();
        result.put("converted", converted);
        result.put("failed", failed);
        result.put("waitingForConverter", waiting);
        return result;
    }

    private ArModelVariant finish(ArModelVariant pending, String status, String key, Long bytes, Long faces, String reason) {
        ArModelVariant row = new ArModelVariant();
        row.setId(pending.getId());
        row.setStatus(status);
        row.setObjectKey(key);
        row.setBytes(bytes);
        row.setFaceCount(faces);
        row.setReason(reason);
        row.setSha256(key == null ? null : key.substring(key.indexOf('/') + 1, key.lastIndexOf('.')));
        return mapper.updateVariantResult(row, ArModelVariant.PENDING) == 1 ? row : null;
    }

    // ---------------------------------------------------------------- planning & facts

    static List<ArModelVariant> plan(ArModelImport row, ArModelFormat format, ArModelInspector.Inspection inspection) {
        List<ArModelVariant> variants = new ArrayList<>();
        ArModelVariant ios = variant(row, ArModelVariant.TARGET_IOS);
        if (format.iosNative()) ready(ios, row, format);
        else if (format.convertibleToUsdz()) pending(ios, ArModelFormat.USDZ, null);
        else unsupported(ios, ArModelFormat.USDZ, "NO_USDZ_CONVERSION");
        variants.add(ios);

        ArModelVariant mp = variant(row, ArModelVariant.TARGET_MINI_PROGRAM);
        if (format == ArModelFormat.GLB && inspection.bytes() <= ArModelInspector.MINI_PROGRAM_MAX_GLB_BYTES) ready(mp, row, format);
        else if (format == ArModelFormat.GLB) pending(mp, ArModelFormat.GLB, "COMPRESS_TO_10MB");
        else if (format.convertibleToGlb()) pending(mp, ArModelFormat.GLB, null);
        else unsupported(mp, ArModelFormat.GLB, format == ArModelFormat.REALITY ? "REALITY_IOS_ONLY" : "NO_GLB_CONVERSION");
        variants.add(mp);
        return variants;
    }

    private static ArModelVariant variant(ArModelImport row, String target) {
        ArModelVariant v = new ArModelVariant();
        v.setImportId(row.getId());
        v.setTarget(target);
        return v;
    }

    private static void ready(ArModelVariant v, ArModelImport row, ArModelFormat format) {
        v.setFormat(format.name());
        v.setStatus(ArModelVariant.READY);
        v.setObjectKey(row.getSourceObjectKey());
        v.setBytes(row.getSourceBytes());
        v.setFaceCount(row.getFaceCount());
        v.setSha256(row.getSourceSha256());
    }

    private static void pending(ArModelVariant v, ArModelFormat target, String reason) {
        v.setFormat(target.name());
        v.setStatus(ArModelVariant.PENDING);
        v.setReason(reason);
    }

    private static void unsupported(ArModelVariant v, ArModelFormat target, String reason) {
        v.setFormat(target.name());
        v.setStatus(ArModelVariant.UNSUPPORTED);
        v.setReason(reason);
    }

    Map<String, Object> fact(ArModelImport row) {
        List<ArModelVariant> variants = mapper.selectVariantsByImport(row.getId());
        Map<String, Object> fact = new LinkedHashMap<>();
        fact.put("importId", String.valueOf(row.getId()));
        fact.put("sourceFormat", row.getSourceFormat());
        fact.put("sourceName", row.getSourceName());
        fact.put("sourceBytes", row.getSourceBytes());
        fact.put("sha256", row.getSourceSha256());
        fact.put("faceCount", row.getFaceCount());
        fact.put("faceCountVerified", row.getFaceCount() != null);
        fact.put("note", row.getNote());
        fact.put("status", aggregate(variants));
        List<Map<String, Object>> items = new ArrayList<>();
        for (ArModelVariant v : variants) items.add(variantFact(v));
        fact.put("variants", items);
        fact.put("createTime", row.getCreateTime());
        return fact;
    }

    static String aggregate(List<ArModelVariant> variants) {
        if (variants == null || variants.isEmpty()) return "FAILED";
        int ready = 0, pending = 0;
        for (ArModelVariant v : variants) {
            if (ArModelVariant.READY.equals(v.getStatus())) ready++;
            else if (ArModelVariant.PENDING.equals(v.getStatus())) pending++;
        }
        if (ready == variants.size()) return "READY";
        if (pending > 0) return "PROCESSING";
        return ready > 0 ? "PARTIAL" : "FAILED";
    }

    private static Map<String, Object> variantFact(ArModelVariant v) {
        Map<String, Object> fact = new LinkedHashMap<>();
        fact.put("target", v.getTarget());
        fact.put("format", v.getFormat());
        fact.put("status", v.getStatus());
        fact.put("bytes", v.getBytes());
        fact.put("faceCount", v.getFaceCount());
        fact.put("reason", v.getReason());
        return fact;
    }

    private Map<String, Object> signedVariant(ArModelImport row, String target) {
        if (!ArModelVariant.TARGET_IOS.equals(target) && !ArModelVariant.TARGET_MINI_PROGRAM.equals(target)) {
            throw new ServiceException("目标端无效，只支持 IOS / MINI_PROGRAM", 400);
        }
        for (ArModelVariant v : mapper.selectVariantsByImport(row.getId())) {
            if (!target.equals(v.getTarget())) continue;
            if (!ArModelVariant.READY.equals(v.getStatus()) || v.getObjectKey() == null) {
                throw new ServiceException("该端模型尚不可用(" + v.getStatus() + ")", 409);
            }
            Map<String, Object> data = new LinkedHashMap<>(variantFact(v));
            data.put("url", storage.signedUrl(v.getObjectKey(), SIGNED_URL_SECONDS));
            data.put("expiresInSeconds", SIGNED_URL_SECONDS);
            return data;
        }
        throw new ServiceException("该端模型不存在", 404);
    }

    private ArModelImport owned(Long owner, Long importId) {
        requireOwner(owner);
        if (importId == null || importId <= 0) throw new ServiceException("模型参数无效", 400);
        ArModelImport row = mapper.selectImportById(importId);
        if (row == null || !owner.equals(row.getOwnerMemberId())) throw new ServiceException("模型不存在", 404);
        return row;
    }

    static String objectKey(String sha, ArModelFormat format) {
        return "ar_model/" + sha + "." + format.extension();
    }

    static String safeName(String fileName) {
        if (fileName == null) throw new ServiceException("缺少文件名", 400);
        String name = fileName.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).trim();
        if (name.isEmpty() || name.length() > 120 || name.chars().anyMatch(c -> c < 0x20)) {
            throw new ServiceException("文件名无效", 400);
        }
        return name;
    }

    static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void requireOwner(Long owner) {
        if (owner == null || owner <= 0) throw new ServiceException("请先登录", 401);
    }
}
