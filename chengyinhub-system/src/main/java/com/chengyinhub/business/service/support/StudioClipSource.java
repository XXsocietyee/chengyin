package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.file.FileOssUploadUtils;
import com.chengyinhub.common.utils.file.FileOssUploadUtils.StudioClipRange;
import java.io.IOException;
import java.text.Normalizer;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Internal source for a separately authorized author or signed scene. A receipt never grants access. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioClipSource {
    public record Ref(String type, long id, long version, String receipt) {}
    public record Chunk(String mediaType, String extension, long offset, long total,
                        String fingerprint, String data, String attribution) {}
    private record Clip(Ref ref, String key, String attribution) {}

    @FunctionalInterface
    interface Reader {
        StudioClipRange read(Long owner, String key, long offset) throws IOException;
    }

    private static final Pattern HEX = Pattern.compile("[0-9a-f]{64}");
    private static final Pattern CREDIT = Pattern.compile("[\\p{L}\\p{M}\\p{N} .·,、&'’()©_-]+");
    private static final Pattern CONTACT = Pattern.compile("(?i)\\.[a-z]{2,}|(?:\\d[. _-]*){7}|微信号|手机号|身份证号|银行卡号");
    private final AppMediaAssetMapper mapper;
    private final Reader reader;

    @Autowired
    public StudioClipSource(AppMediaAssetMapper mapper) {
        this(mapper, FileOssUploadUtils::readStudioClip);
    }

    StudioClipSource(AppMediaAssetMapper mapper, Reader reader) {
        this.mapper = mapper;
        this.reader = reader;
    }

    public List<Ref> owned(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        return rows(member, null).stream().map(row -> approved(member, row)).filter(Objects::nonNull)
                .map(Clip::ref).limit(50).toList();
    }

    /** Publish-time check only. Never contacts object storage while a publication transaction is open. */
    public void require(Long owner, Ref ref) {
        resolve(owner, ref);
    }

    public Chunk read(Long owner, Ref ref, long offset) {
        if (offset < 0 || offset >= FileOssUploadUtils.STUDIO_CLIP_LIMIT
                || TransactionSynchronizationManager.isActualTransactionActive()) throw unavailable();
        Clip clip = resolve(owner, ref);
        StudioClipRange part;
        try {
            part = reader.read(owner, clip.key(), offset);
        } catch (IOException | RuntimeException failure) {
            throw unavailable();
        }
        if (part == null || part.total() <= offset || part.total() > FileOssUploadUtils.STUDIO_CLIP_LIMIT
                || part.fingerprint() == null || !HEX.matcher(part.fingerprint()).matches()
                || part.bytes() == null || part.bytes().length != Math.min(FileOssUploadUtils.STUDIO_CLIP_BLOCK,
                        part.total() - offset)) throw unavailable();
        // Author or safety decisions can change during the SDK call. Do not keep a lock across storage I/O.
        require(owner, ref);
        return new Chunk(ref.type(), clip.key().substring(clip.key().lastIndexOf('.') + 1), offset,
                part.total(), part.fingerprint(), Base64.getEncoder().encodeToString(part.bytes()), clip.attribution());
    }

    private Clip resolve(Long owner, Ref ref) {
        if (owner == null || owner <= 0 || ref == null || ref.id() <= 0 || ref.version() < 0
                || !("AUDIO".equals(ref.type()) || "VIDEO".equals(ref.type()))
                || ref.receipt() == null || !HEX.matcher(ref.receipt()).matches()) throw unavailable();
        List<Map<String,Object>> rows = rows(owner, ref.id());
        Clip clip = rows.size() == 1 ? approved(owner, rows.get(0)) : null;
        if (clip == null || !clip.ref().equals(ref)) throw unavailable();
        return clip;
    }

    private List<Map<String,Object>> rows(Long owner, Long id) {
        try {
            return mapper.selectStudioClips(owner, id);
        } catch (RuntimeException failure) {
            throw unavailable();
        }
    }

    private static Clip approved(Long owner, Map<String,Object> row) {
        if (row == null || !"APP".equals(row.get("ownerType")) || !"OSS".equals(row.get("storageType"))
                || row.get("publicUrl") != null
                || !"APPROVED".equals(row.get("reviewState")) || AppMediaProvenance.missing(row)
                || !(row.get("memberId") instanceof Number member) || member.longValue() != owner
                || !(row.get("id") instanceof Number id) || id.longValue() <= 0
                || !(row.get("version") instanceof Number version) || version.longValue() < 0
                || !(row.get("objectKey") instanceof String key) || !FileOssUploadUtils.isStudioClipKey(key)
                || !(key.endsWith(".mp4") ? "VIDEO" : "AUDIO").equals(row.get("mediaType"))) return null;
        Object safety = row.get("safetyRejected");
        if (!(Boolean.FALSE.equals(safety) || safety instanceof Number n && n.longValue() == 0)) return null;
        String credit = Objects.toString(row.get("attribution"), "");
        if (!credit.isEmpty()) {
            String normalized = Normalizer.normalize(credit, Normalizer.Form.NFKC);
            if (credit.length() > 255 || normalized.isBlank() || !CREDIT.matcher(normalized).matches()
                    || StudioPreviewService.unsafe(normalized) || CONTACT.matcher(normalized).find()) return null;
        }
        return new Clip(new Ref((String) row.get("mediaType"), id.longValue(), version.longValue(), receipt(row)),
                key, credit);
    }

    // Provenance edits do not increment the asset review version. Frame each field independently,
    // including absent values, so a signed reference cannot silently adopt a changed declaration.
    private static String receipt(Map<String,Object> row) {
        StringBuilder text = new StringBuilder("studio-clip/1");
        for (String name : List.of("memberId", "id", "mediaType", "version", "objectKey",
                "sourceType", "licenseNote", "attribution", "aiModel", "sourceCreatedAt")) {
            Object value = row.get(name);
            if (value == null) text.append("-1:");
            else {
                String field = value.toString();
                text.append(field.length()).append(':').append(field);
            }
        }
        return CanonicalDigest.sha256Hex(text.toString());
    }

    private static ServiceException unavailable() {
        return new ServiceException("音视频素材不可用", 404);
    }
}
