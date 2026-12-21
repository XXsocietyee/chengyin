package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Change;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Rehearsal;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Row;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** TEST distribution has an independent pointer. Public identifiers never double as invitation codes. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioDirectoryService {
    private final StudioDirectoryMapper works;
    private final StudioReleaseMapper releases;
    private final StudioPublisherService publisher;
    private final StudioPublicReviewService reviews;
    private final StudioCmsProjectionService cms;
    private final StudioPreviewService preview;
    private final StudioChannelService channels;
    private final StudioClipBinding clips;

    public StudioDirectoryService(StudioDirectoryMapper works, StudioReleaseMapper releases,
            StudioPublisherService publisher, StudioPublicReviewService reviews, StudioCmsProjectionService cms,
            StudioPreviewService preview, StudioChannelService channels, StudioClipBinding clips) {
        this.works = works;
        this.releases = releases;
        this.publisher = publisher;
        this.reviews = reviews;
        this.cms = cms;
        this.preview = preview;
        this.channels = channels;
        this.clips = clips;
    }

    public record Listing(UUID submissionId, String digest, Integer expectedRevision, Long reviewId,
                          Integer rollout, String region, String reason, UUID requestId) {}
    public record Pointer(String workId, int revision, int version, int rollout, String submissionId,
                          String digest, String region, String reason, Long topicId, Long activityId,
                          Long reviewId, boolean visible, Rehearsal rehearsal) {}
    public record Card(String workId, int revision, int version, String title, int scenes, String region,
                       long topicId, long activityId,
                       @JsonInclude(JsonInclude.Include.NON_NULL) StudioAdaptationService.Credit source) {}
    public record Page(List<Card> items, Long nextBeforeId) {}
    public record History(List<Pointer> items, Integer nextBeforeRevision) {}
    public record Launch(UUID workId, Integer revision, Long teamId, UUID requestId, List<String> capabilities) {}

    public record Signing(String proof) {}

    public Signing signing(long member) {
        if (member <= 0) throw invalid();
        return new Signing(channels.signingProof());
    }

    private static Pointer empty() {
        return new Pointer(null, 0, 0, 0, null, "", "CN", "", null, null, null, false, null);
    }

    private static Pointer pointer(Row row, boolean visible, Rehearsal rehearsal) {
        return new Pointer(row.workId(), row.revision(), row.version(), row.rollout(), row.submissionId(),
                row.digest(), row.region(), row.reason(), row.topicId(), row.activityId(), row.reviewId(), visible, rehearsal);
    }

    private Map<Integer, Rehearsal> rehearsals(long owner, String work, List<Row> rows) {
        var revisions = rows.stream().filter(r -> r.rollout() > 0).map(Row::revision).toList();
        if (revisions.isEmpty()) return Map.of();
        var result = new HashMap<Integer, Rehearsal>();
        for (var check : works.rehearsals(owner, work, revisions)) {
            if (!revisions.contains(check.revision()) || result.putIfAbsent(check.revision(), check) != null)
                throw conflict();
        }
        return result;
    }

    private StudioDirectoryMapper.Work project(long owner, UUID submission) {
        if (owner <= 0 || submission == null) throw invalid();
        if (releases.info(owner, submission.toString()) == null) throw unavailable();
        return works.owned(owner, submission.toString(), false);
    }

    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public Pointer status(long owner, UUID submission) {
        var work = project(owner, submission);
        if (work == null || work.revision() == 0) return empty();
        Row row = works.current(work.workId(), false);
        if (row == null || row.owner() != owner) throw unavailable();
        return pointer(row, visible(row), rehearsals(owner, work.workId(), List.of(row)).get(row.revision()));
    }

    @Transactional(readOnly = true)
    public History history(long owner, UUID submission, Integer before) {
        if (before != null && before < 1) throw invalid();
        var work = project(owner, submission);
        if (work == null) return new History(List.of(), null);
        var rows = works.history(owner, work.workId(), before);
        var page = rows.stream().limit(20).toList();
        var checks = rehearsals(owner, work.workId(), page);
        return new History(page.stream()
                .map(r -> pointer(r, work.revision() == r.revision() && visible(r), checks.get(r.revision()))).toList(),
                rows.size() > 20 ? rows.get(19).revision() : null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Pointer change(long owner, Listing input) {
        if (owner <= 0 || input == null || input.submissionId() == null || input.requestId() == null
                || input.expectedRevision() == null || input.expectedRevision() < 0 || input.expectedRevision() == Integer.MAX_VALUE
                || input.reviewId() == null || input.reviewId() < 1 || input.digest() == null
                || !input.digest().matches("[0-9a-f]{64}") || !region(input.region()) || input.rollout() == null
                || !Set.of(0, 1, 10, 25, 50, 100).contains(input.rollout()) || input.reason() == null) throw invalid();
        String reason = input.reason().strip();
        if (reason.isEmpty() || reason.codePointCount(0, reason.length()) > 200 || StudioPreviewService.unsafe(reason)
                || reason.codePoints().anyMatch(Character::isISOControl)
                || SensitiveTextNormalizer.normalize(reason).matches(".*(1[3-9][0-9]{9}|私信|聊天记录|私聊|微信号).*"))
            throw invalid();
        String id = input.submissionId().toString(), request = input.requestId().toString();
        var action = new Change(id, input.digest(), input.expectedRevision() + 1, input.reviewId(),
                input.rollout(), input.region(), reason);
        publisher.lockOwner(owner);
        works.prepare(owner, id, UUID.randomUUID().toString());
        var work = works.owned(owner, id, true);
        if (work == null) throw unavailable();
        Change prior = works.prior(owner, request);
        if (prior != null) {
            if (!action.equals(prior)) throw conflict();
            return status(owner, input.submissionId());
        }
        if (input.expectedRevision() != work.revision()) throw conflict();
        long grant;
        Rehearsal rehearsal = null;
        if (input.rollout() == 0) {
            // Expired or withdrawn authors must still be able to turn distribution off.
            var previous = works.current(work.workId(), true);
            if (previous == null || previous.rollout() == 0 || !id.equals(previous.submissionId())
                    || !input.digest().equals(previous.digest()) || !input.region().equals(previous.region())
                    || previous.reviewId() != input.reviewId()) throw conflict();
            grant = previous.grantId();
        } else {
            requireSigner();
            grant = publisher.requireActiveForUpdate(owner);
            if (reviews.requireApprovedForUpdate(owner, input.submissionId(), input.digest(), grant) != input.reviewId())
                throw conflict();
            var version = releases.listedForUpdate(id);
            if (version == null || !input.digest().equals(version.digest())) throw conflict();
            var report = verify(version);
            reviews.credit(owner, id);
            clips.require(owner, version.document());
            rehearsal = StudioChannelService.rehearse(version.document(), report, action.revision());
            var projection = cms.ensure(owner, input.submissionId(), input.digest());
            if (projection.activityId() == null || projection.topicId() <= 0 || projection.activityId() <= 0)
                throw conflict();
        }
        try {
            if (works.append(owner, work.workId(), UUID.randomUUID().toString(), grant, request, action) != 1
                    || works.advance(owner, work.workId(), work.revision()) != 1) throw conflict();
            if (rehearsal != null && works.saveRehearsal(owner, work.workId(), request, rehearsal) != 1)
                throw conflict();
        } catch (DuplicateKeyException concurrent) {
            throw conflict();
        }
        Row after = works.current(work.workId(), false);
        if (after == null || after.revision() != action.revision() || !id.equals(after.submissionId())) throw conflict();
        return pointer(after, visible(after), rehearsal);
    }

    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public Page browse(long member, Long before, String region) {
        if (member <= 0 || (before != null && before <= 0) || !region(region)) throw invalid();
        requireSigner();
        var rows = works.catalog(before, region);
        var items = new ArrayList<Card>();
        for (Row row : rows.stream().limit(20).toList()) {
            if (!inBatch(row.workId(), member, row.rollout()) || !visible(row)) continue;
            items.add(new Card(row.workId(), row.revision(), row.version(), row.title(), row.scenes(),
                    row.region(), row.topicId(), row.activityId(), reviews.credit(row.owner(), row.submissionId())));
        }
        return new Page(List.copyOf(items), rows.size() > 20 ? rows.get(19).id() : null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public StudioChannelService.View launch(long member, Launch input) {
        if (member <= 0 || input == null || input.workId() == null || input.teamId() == null || input.teamId() <= 0
                || input.requestId() == null || input.revision() == null || input.revision() <= 0
                || input.capabilities() == null || input.capabilities().size() > 128
                || input.capabilities().stream().anyMatch(c -> c == null || !c.matches("[a-zA-Z.]{1,40}@1"))
                || new HashSet<>(input.capabilities()).size() != input.capabilities().size()) throw invalid();
        requireSigner();
        var replay = channels.resumePublic(member, input.teamId(), input.requestId(), input.workId(), input.revision());
        if (replay != null) return replay;
        var current = works.current(input.workId().toString(), false);
        if (current == null || current.revision() != input.revision() || !current.listed()
                || !inBatch(current.workId(), member, current.rollout())) throw unavailable();
        UUID id = UUID.fromString(current.submissionId());
        if (reviews.requireApprovedForUpdate(current.owner(), id, current.digest(), current.grantId()) != current.reviewId())
            throw unavailable();
        // Final read under the pointer lock prevents an old catalog card from opening the next version.
        if (!current.equals(works.current(current.workId(), true))) throw conflict();
        var version = releases.listedForUpdate(current.submissionId());
        if (version == null || !version.digest().equals(current.digest())) throw unavailable();
        var report = verify(version);
        if (!report.requiredGames().stream().allMatch(c -> input.capabilities().contains(c.key() + "@" + c.version())))
            throw new ServiceException("当前客户端不支持全部互动，请升级后再试", 409);
        var projection = cms.read(current.owner(), id, current.digest());
        if (projection.topicId() != current.topicId() || !Objects.equals(projection.activityId(), current.activityId())
                || projection.nodeIds().size() != current.scenes()) throw unavailable();
        var binding = new StudioChannelService.PublicEdition(current.workId(), current.revision(), current.editionId(),
                projection.topicId(), current.activityId(), projection.nodeIds());
        return channels.startPublic(member, input.teamId(), input.requestId(),
                version.document().getBytes(StandardCharsets.UTF_8), id, binding);
    }

    public List<StudioClipSource.Ref> myClips(long member) { return clips.owned(member); }

    // Each range has to survive a fresh roster and publication check, including after storage I/O.
    public StudioClipSource.Chunk clip(long member, Long teamId, UUID roomId, int revision, int scene, long offset) {
        return clips.read(() -> {
            var cursor = channels.clipStage(member, teamId, roomId, revision, scene);
            var ref = cursor.publication();
            var row = works.current(ref.workId(), false);
            if (row == null || !row.workId().equals(ref.workId()) || row.revision() != ref.revision()
                    || !row.editionId().equals(cursor.edition()) || !row.submissionId().equals(cursor.submission())
                    || !row.digest().equals(cursor.digest()) || row.topicId() != ref.topicId()
                    || row.activityId() != ref.activityId() || !visible(row, cursor)) throw unavailable();
            return new StudioClipBinding.Grant(row.owner(), cursor);
        }, offset);
    }

    private StudioPreviewService.Report verify(StudioReleaseMapper.Approved version) {
        if (!CanonicalDigest.sha256Hex(version.document()).equals(version.digest())) throw conflict();
        var report = preview.inspect(version.document().getBytes(StandardCharsets.UTF_8));
        if (!report.playable()) throw conflict();
        return report;
    }

    // The selected city is a browse filter. Admission uses the captain's stable per-work cohort.
    static boolean inBatch(String workId, long member, int rollout) {
        if (rollout <= 0 || member <= 0) return false;
        String bucket = CanonicalDigest.sha256Hex(workId + ":" + member).substring(0, 8);
        return Long.parseLong(bucket, 16) % 100 < rollout;
    }

    boolean visible(Row row) { return visible(row, null); }

    private boolean visible(Row row, StudioChannelService.ClipStage clip) {
        if (!channels.signingEnabled() || row.rollout() == 0 || !row.listed()
                || !Objects.equals(reviews.approvedId(row.owner(), UUID.fromString(row.submissionId()),
                    row.digest(), row.grantId()), row.reviewId())) return false;
        var current = cms.findVisible(row.owner(), UUID.fromString(row.submissionId()), row.digest());
        return current != null && row.topicId() == current.topicId() && Objects.equals(current.activityId(), row.activityId())
                && current.nodeIds().size() == row.scenes()
                && (clip == null || (clip.scene() <= current.nodeIds().size()
                    && Objects.equals(clip.publication().nodeId(), current.nodeIds().get(clip.scene() - 1))));
    }

    private static boolean region(String region) { return region != null && region.matches("CN(?:-[0-9]{6})?"); }
    private void requireSigner() {
        if (!channels.signingEnabled()) throw new ServiceException("当前 TEST 实例尚未启用发行签名", 503);
    }
    private static ServiceException invalid() { return new ServiceException("请检查版本、范围和操作原因", 400); }
    private static ServiceException conflict() { return new ServiceException("版本、审核或发布状态已变化，请刷新", 409); }
    private static ServiceException unavailable() { return new ServiceException("公开作品不可用", 404); }
}
