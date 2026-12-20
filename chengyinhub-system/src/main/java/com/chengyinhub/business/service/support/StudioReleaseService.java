package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Entry;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Pointer;
import com.chengyinhub.business.mapper.StudioReleaseMapper.Switch;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioReleaseService {
    private final StudioReleaseMapper versions;
    private final StudioChannelService channel;

    private final StudioMetricsSnapshotMapper snapshots;

    public StudioReleaseService(StudioReleaseMapper versions, StudioChannelService channel,
                                StudioMetricsSnapshotMapper snapshots) {
        this.versions = versions;
        this.channel = channel;
        this.snapshots = snapshots;
    }

    // Never serialize the exact accounting Entry through any publisher endpoint.
    public record Metadata(long id, String submissionId, String title, int version, String digest,
                           int revision, boolean listed) {
        static Metadata from(Entry row) {
            return new Metadata(row.id(), row.submissionId(), row.title(), row.version(), row.digest(),
                    row.revision(), row.listed());
        }
    }

    public record Page(List<Metadata> items, boolean hasMore) {}

    public Page mine(long owner, Long before) {
        if (owner <= 0 || (before != null && before <= 0)) throw invalid();
        List<Entry> rows = versions.mine(owner, before);
        return new Page(rows.stream().limit(20).map(Metadata::from).toList(), rows.size() > 20);
    }

    public record SceneReport(int scene, StudioMetrics.Share pass, StudioMetrics.Share wrong,
                              StudioMetrics.Share slow, StudioMetrics.Share reportedExit,
                              StudioMetrics.Share reportedDeepHint) {
        static SceneReport hidden(int scene, StudioMetrics.Share state) {
            return new SceneReport(scene, state, state, state, state, state);
        }

        static SceneReport from(StudioReleaseMapper.Metrics m) {
            return new SceneReport(m.scene(), StudioMetrics.share(m.passed(), m.entered()),
                    privateShare(m.wrong(), m.judged()), privateShare(m.slow(), m.timed()),
                    privateShare(m.exits(), m.reporting()), privateShare(m.deep(), m.helped()));
        }

        // No reporting, a legacy room, an unreached branch and an undersized cell must not
        // identify the only person who chose a route or opted into client reports.
        private static StudioMetrics.Share privateShare(long count, long base) {
            return base == 0 ? StudioMetrics.Share.PENDING : StudioMetrics.share(count, base);
        }
    }
    public record Week(String weekStart, StudioMetrics.Band rooms, StudioMetrics.Share completion,
                       List<SceneReport> stages) {}
    public record Journey(UUID submissionId, String digest, List<Week> weeks) {}

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Journey journey(long owner, UUID submission) {
        var entry = owned(owner, submission);
        String id = submission.toString();
        var weeks = StudioMetrics.closedWeeks(snapshots, owner, "release:" + id + ":" + entry.digest(),
                Week.class, () -> channel.settleForSeal(id), window -> {
                    var batch = versions.batch(owner, id, window.start(), window.end());
                    if (batch == null || batch.scenes() < 1 || batch.scenes() > 128) throw unavailable();
                    var stages = new ArrayList<SceneReport>();
                    // Always return every authored scene. For a populated week no visit and fewer than
                    // five visits look identical. No branch reach counts or subtractable denominators.
                    var hidden = batch.rooms() == 0 ? StudioMetrics.Share.NONE : StudioMetrics.Share.PENDING;
                    for (int scene = 1; scene <= batch.scenes(); scene++) stages.add(SceneReport.hidden(scene, hidden));
                    if (batch.rooms() >= 5) {
                        for (var stage : versions.stages(owner, id, window.start(), window.end())) {
                            if (stage.scene() > 0 && stage.scene() <= batch.scenes() && stage.entered() >= 5
                                    && stage.entered() <= batch.rooms()) {
                                stages.set(stage.scene() - 1, SceneReport.from(stage));
                            }
                        }
                    }
                    return new Week(window.label(), StudioMetrics.band(batch.rooms()),
                            StudioMetrics.share(batch.completed(), batch.rooms()), stages);
                });
        return new Journey(submission, entry.digest(), weeks);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Metadata info(long owner, UUID submission) {
        Entry row = owned(owner, submission);
        return Metadata.from(channel.recoverVersion(submission.toString()) ? owned(owner, submission) : row);
    }

    private Entry owned(long owner, UUID submission) {
        if (owner <= 0 || submission == null) throw invalid();
        Entry row = versions.info(owner, submission.toString());
        if (row == null) throw unavailable();
        return row;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Metadata listing(long owner, UUID submission, Integer revision, Boolean listed) {
        if (owner <= 0 || submission == null || revision == null || revision < 0 || listed == null) throw invalid();
        int changed = versions.change(owner, submission.toString(), revision, listed);
        Entry row = owned(owner, submission);
        if (changed == 0 && (row.listed() != listed ||
                (row.revision() != revision && row.revision() != revision + 1))) {
            throw new ServiceException("发布状态已变化，请刷新", 409);
        }
        return Metadata.from(row);
    }

    public Pointer defaultInvite(long owner, UUID submission) {
        if (owner <= 0 || submission == null) throw invalid();
        Pointer pointer = versions.pointer(owner, submission.toString());
        if (pointer == null) throw unavailable();
        return pointer;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Pointer switchDefault(long owner, UUID submission, Integer revision, UUID request, String reason) {
        if (owner <= 0 || submission == null || request == null || revision == null || revision < 0
                || revision == Integer.MAX_VALUE || reason == null) throw invalid();
        String detail = reason.strip();
        if (detail.isBlank() || detail.codePointCount(0, detail.length()) > 200
                || detail.codePoints().anyMatch(Character::isISOControl) || StudioPreviewService.unsafe(detail)
                || SensitiveTextNormalizer.normalize(detail).matches(".*(1[3-9][0-9]{9}|私信|聊天记录|私聊|微信号).*"))
            throw new ServiceException("请写明切换原因，限 200 字，不含联系方式、对话或链接", 400);

        String id = submission.toString(), key = request.toString();
        versions.lockProject(owner, id, UUID.randomUUID().toString());
        Pointer current = defaultInvite(owner, submission);
        Switch change = new Switch(id, revision + 1, detail);
        Switch previous = versions.priorSwitch(owner, key);
        if (previous != null) {
            if (!previous.equals(change)) throw conflict();
            return current;
        }
        if (current.inviteId() == null || current.revision() != revision || id.equals(current.submissionId()))
            throw conflict();
        checkedVersion(id);
        try {
            if (versions.recordSwitch(owner, current.inviteId(), change, key) != 1) throw unavailable();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
        if (versions.advance(owner, current.inviteId(), revision) != 1) throw conflict();
        return defaultInvite(owner, submission);
    }

    @Transactional(rollbackFor = Exception.class)
    public StudioChannelService.View launchDefault(long member, UUID invite, Long team, UUID request) {
        if (member <= 0 || invite == null || team == null || team <= 0 || request == null) throw invalid();
        String selected = versions.invitedForUpdate(invite.toString());
        if (selected == null) return channel.resumeRelease(member, team, request, null, invite);
        // Resolve only at start. The channel pins the concrete submission in its existing room.
        var version = checkedVersion(selected);
        return channel.startRelease(member, team, request, version.document().getBytes(StandardCharsets.UTF_8),
                UUID.fromString(selected), invite);
    }

    // A share code only identifies the frozen release. The normal team membership,
    // captain, channel and room checks still apply. Never return the author file.
    @Transactional(rollbackFor = Exception.class)
    public StudioChannelService.View launch(long member, UUID submission, Long team, UUID request) {
        if (member <= 0 || submission == null || team == null || team <= 0 || request == null) throw invalid();
        var version = versions.listedForUpdate(submission.toString());
        if (version == null) return channel.resumeRelease(member, team, request, submission, null);
        if (!CanonicalDigest.sha256Hex(version.document()).equals(version.digest())) throw unavailable();
        return channel.startRelease(member, team, request, version.document().getBytes(StandardCharsets.UTF_8),
                submission, null);
    }

    private StudioReleaseMapper.Approved checkedVersion(String id) {
        var version = versions.listedForUpdate(id);
        if (version == null || !CanonicalDigest.sha256Hex(version.document()).equals(version.digest()))
            throw unavailable();
        return version;
    }

    private static ServiceException conflict() { return new ServiceException("默认邀请或请求已变化，请刷新", 409); }
    private static ServiceException invalid() { return new ServiceException("版本参数无效", 400); }
    private static ServiceException unavailable() { return new ServiceException("版本不可用", 404); }
}
