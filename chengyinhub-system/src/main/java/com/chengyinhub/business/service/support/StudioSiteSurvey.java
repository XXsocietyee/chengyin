package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper.Binding;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper.Evidence;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper.Image;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Optional TEST field evidence, tied to one site revision. No client path, player location or media URL. */
public final class StudioSiteSurvey {
    public record Photo(long assetId, Integer version, String receipt, long observedAt) {}
    public record Page(List<Photo> items, String nextBeforeId) {}
    public record Survey(Photo photo, String coordinateSystem, String permissionBasis, String indoorAlternative,
                         String safetyNotice, int residentialDistanceM, String residentialBasis,
                         boolean publicAccess, boolean permanent) {}
    public record Open(UUID bindingId, int expectedRevision) {}
    public record Preview(String bindingId, int revision, String receipt, UUID previewId, String thumbnail) {}
    record Status(Survey survey, String state, Long checkedAt, boolean available) {}
    interface Reader { byte[] load(long assetId, String key) throws IOException; }

    private static final long WINDOW = Duration.ofDays(30).toMillis();
    private static final ObjectMapper JSON = new ObjectMapper();
    private final StudioSiteBindingMapper mapper;
    private final StudioPublisherMapper reviewers;
    private final Clock clock;
    private final Reader reader;

    StudioSiteSurvey(StudioSiteBindingMapper mapper, StudioPublisherMapper reviewers, Clock clock, Reader reader) {
        this.mapper = mapper;
        this.reviewers = reviewers;
        this.clock = clock;
        this.reader = reader;
    }

    Page photos(long owner, Long before) {
        if (before != null && before <= 0) throw invalid();
        var rows = mapper.images(owner, before, null, false);
        return new Page(rows.stream().limit(20).map(row -> photo(owner, row)).filter(Objects::nonNull).toList(),
                rows.size() > 20 ? Long.toString(rows.get(19).id()) : null);
    }

    // The upload declaration is evidence for staff to check, never independent proof of attendance.
    // Include provenance fields because editing a declaration need not bump the media review version.
    private Photo photo(long owner, Image image) {
        long now = clock.millis();
        if (image.id() <= 0 || image.version() < 0 || image.observedAt() <= now - WINDOW || image.observedAt() > now
                || image.licenseNote() == null || image.licenseNote().isBlank() || image.objectKey() == null
                || !image.objectKey().matches("upload/[0-9a-f]{32}\\.(jpg|jpeg|png)")) return null;
        return new Photo(image.id(), image.version(), CanonicalDigest.sha256Hex(
                CanonicalDigest.join("studio-site/1", Long.toString(owner), encode(image))), image.observedAt());
    }

    private Image resolve(long owner, Photo expected, boolean lock) {
        if (expected == null || expected.assetId() <= 0 || expected.version() == null || expected.version() < 0
                || expected.receipt() == null || !expected.receipt().matches("[0-9a-f]{64}")) return null;
        var rows = mapper.images(owner, null, expected.assetId(), lock);
        return rows.size() == 1 && expected.equals(photo(owner, rows.getFirst())) ? rows.getFirst() : null;
    }

    private static boolean plain(String text, int max) {
        return StudioSiteBindingService.text(text, max) && text.equals(text.strip());
    }

    void submit(long owner, Binding binding, Survey survey, String city) {
        if (!survey.publicAccess() || !survey.permanent()
                || !("HK".equals(city) ? "WGS84" : "GCJ-02").equals(survey.coordinateSystem())
                || !plain(survey.permissionBasis(), 200) || !plain(survey.indoorAlternative(), 300)
                || !plain(survey.safetyNotice(), 200) || !plain(survey.residentialBasis(), 200)
                || survey.residentialDistanceM() < 1 || survey.residentialDistanceM() > 100000)
            throw invalid();
        if (resolve(owner, survey.photo(), true) == null) throw changed();
        archive(binding, new Evidence(owner, binding.placeId(), binding.placeStamp(), encode(survey),
                binding.mode(), null, null, null, null));
    }

    void archive(Binding next, Evidence old) {
        if (old != null && mapper.archive(next.bindingId(), next.revision(), old, clock.millis()) != 1)
            throw changed();
    }

    Status status(String binding, int revision, String mode, Long validUntil) {
        Evidence row = mapper.evidence(binding, revision);
        if (row == null) return new Status(null, "NONE", null, false);
        Survey survey = read(row);
        boolean available = resolve(row.owner(), survey.photo(), false) != null;
        long now = clock.millis();
        boolean reviewed = "reviewed".equals(row.mode()) && "reviewed".equals(mode)
                && available && row.checkedAt() != null && row.checkedAt() >= survey.photo().observedAt()
                && row.checkedAt() <= now && row.reviewer() != null && row.basis() != null
                && validUntil != null && validUntil.equals(row.validUntil())
                && validUntil > now && validUntil <= survey.photo().observedAt() + WINDOW;
        String state = reviewed ? "VERIFIED" : available && "candidate".equals(mode) ? "PENDING" : "RECHECK";
        return new Status(survey, state, "reviewed".equals(row.mode()) ? row.checkedAt() : null, available);
    }

    private void independent(long reviewer, Evidence row) {
        if (!Long.valueOf(reviewer).equals(reviewers.independent(row.owner(), reviewer)))
            throw new ServiceException("请交由独立审核员处理", 403);
    }

    Preview preview(long reviewer, Binding binding) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) throw changed();
        Evidence row = mapper.evidence(binding.bindingId(), binding.revision());
        if (row == null || !List.of("candidate", "reviewed").contains(binding.mode())) throw changed();
        independent(reviewer, row);
        Photo photo = read(row).photo();
        Image image = resolve(row.owner(), photo, false);
        if (image == null) throw changed();
        byte[] bytes;
        try {
            bytes = reader.load(photo.assetId(), image.objectKey());
        } catch (IOException | RuntimeException unavailable) {
            throw unreadable();
        }
        if (!StudioSiteThumbnail.valid(bytes)) throw unreadable();
        // Recheck after storage I/O without holding publication or media locks over the network.
        if (!binding.equals(mapper.current(binding.submissionId(), binding.sceneId()))
                || mapper.reviewSource(binding.bindingId()) == null
                || resolve(row.owner(), photo, false) == null) throw changed();
        independent(reviewer, row);
        UUID preview = UUID.randomUUID();
        if (mapper.previewed(binding.bindingId(), binding.revision(), reviewer,
                photo.receipt(), preview.toString(), clock.millis()) < 1) throw changed();
        return new Preview(binding.bindingId(), binding.revision(), photo.receipt(), preview,
                "data:image/webp;base64," + Base64.getEncoder().encodeToString(bytes));
    }

    Evidence check(long reviewer, Binding binding, StudioSiteBindingService.Review decision) {
        Evidence row = mapper.evidence(binding.bindingId(), binding.revision());
        if (row == null || !"reviewed".equals(decision.mode())) {
            if (decision.previewId() != null) throw invalid();
            return row;
        }
        independent(reviewer, row);
        Photo photo = read(row).photo();
        if (decision.previewId() == null || resolve(row.owner(), photo, true) == null) throw changed();
        var at = mapper.viewedAt(binding.bindingId(), binding.revision(), reviewer,
                photo.receipt(), decision.previewId().toString());
        long now = clock.millis();
        if (at == null || at > now || at <= now - Duration.ofMinutes(5).toMillis()) throw changed();
        if (decision.validUntil() <= now || decision.validUntil() > photo.observedAt() + WINDOW) throw invalid();
        return row;
    }

    private static String encode(Object object) {
        try {
            return JSON.writeValueAsString(object);
        } catch (JsonProcessingException error) {
            throw invalid();
        }
    }

    private static Survey read(Evidence evidence) {
        try {
            Survey survey = JSON.readValue(evidence.declaration(), Survey.class);
            if (survey == null || survey.photo() == null) throw changed();
            return survey;
        } catch (JsonProcessingException error) {
            throw changed();
        }
    }

    private static ServiceException invalid() { return new ServiceException("请检查勘验资料和复核期限", 400); }
    private static ServiceException changed() { return new ServiceException("勘验证据已变化或未查看，请重新核对", 409); }
    private static ServiceException unreadable() { return new ServiceException("勘验缩略图暂不可用", 503); }
}
