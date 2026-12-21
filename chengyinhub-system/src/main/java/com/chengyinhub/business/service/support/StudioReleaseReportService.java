package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper.Case;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper.HistoryItem;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper.Receipt;
import com.chengyinhub.business.mapper.StudioReleaseReportMapper.Target;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.common.exception.ServiceException;
import java.util.HashMap;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** A report points to an immutable directory change. Only a human decision can revoke its public review. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioReleaseReportService {
    public record Report(UUID workId, Integer revision, Long teamId, UUID roomId, String reason, UUID requestId) {}
    public record Decision(UUID reportId, String status, UUID requestId) {}
    public record Ticket(long id, String reportId, String workId, int revision, int version, String title,
                         long reviewId, String reason, long reportedAt, boolean current) {}
    public record History(List<HistoryItem> items, boolean hasMore) {}
    public record Page(List<Ticket> items, boolean hasMore) {}
    private record Edition(String id, String submission) {}
    private static final Set<String> REASONS = Set.of("UNSAFE_SITE", "INAPPROPRIATE", "PRIVACY", "RIGHTS", "BROKEN");

    private final StudioReleaseReportMapper reports;
    private final StudioDirectoryMapper works;
    private final StudioDirectoryService directory;
    private final PlayTeamMapper teams;
    private final StudioChannelService games;
    private final StudioReleaseRunMapper runs;
    private final StudioPublisherMapper accounts;
    private final StudioPublicReviewService reviews;

    public StudioReleaseReportService(StudioReleaseReportMapper reports, StudioDirectoryMapper works,
                                      StudioDirectoryService directory, PlayTeamMapper teams,
                                      StudioChannelService games, StudioReleaseRunMapper runs,
                                      StudioPublisherMapper accounts, StudioPublicReviewService reviews) {
        this.reports = reports;
        this.works = works;
        this.directory = directory;
        this.teams = teams;
        this.games = games;
        this.runs = runs;
        this.accounts = accounts;
        this.reviews = reviews;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt report(Long member, Report input) {
        if (input == null || input.requestId() == null || input.reason() == null || !REASONS.contains(input.reason())
                || (input.teamId() == null) != (input.roomId() == null)
                || (input.teamId() != null && input.teamId() <= 0)) throw invalid();
        String work = target(member, input.workId(), input.revision());
        String request = input.requestId().toString();
        String prior = reports.submitted(member, request);
        Receipt old = reports.receipt(member, work, input.revision());
        if (prior != null && (old == null || !old.reportId().equals(prior))) throw conflict();
        // A retry after leaving a room can only return the player's own existing receipt.
        if (old != null) {
            if (!old.reason().equals(input.reason())) throw conflict();
            return old;
        }

        Edition version = evidence(member, work, input);
        var receipt = new Receipt(UUID.randomUUID().toString(), work, input.revision(), input.reason(), "PENDING");
        try {
            if (reports.insert(receipt, member, request, version.id(), version.submission(),
                    System.currentTimeMillis()) != 1) throw conflict();
        } catch (DuplicateKeyException concurrent) {
            throw conflict();
        }
        return receipt;
    }

    private Edition evidence(long member, String work, Report input) {
        if (input.teamId() == null) {
            var card = works.current(work, true);
            if (card == null || card.revision() != input.revision()
                    || !StudioDirectoryService.inBatch(work, member, card.rollout())
                    || !directory.visible(card)) throw missing();
            return new Edition(card.editionId(), card.submissionId());
        }
        // Membership is checked in the signed room, not against the captain's current rollout bucket.
        if (teams.selectPlayTeamByIdForUpdate(input.teamId()) == null) throw missing();
        var room = games.state(member, input.teamId());
        var ref = room.publication();
        if (ref == null || room.releaseId() == null || room.stationPack() == null
                || !input.roomId().toString().equals(room.roomId())
                || !work.equals(ref.workId()) || ref.revision() != input.revision()) throw missing();
        String submission = runs.publishedRelease(room.roomId(), work, ref.revision(), room.releaseId());
        if (submission == null) throw missing();
        return new Edition(room.releaseId(), submission);
    }

    public Receipt status(Long member, UUID workId, Integer revision) {
        String work = target(member, workId, revision);
        Receipt receipt = reports.receipt(member, work, revision);
        if (receipt == null) throw missing();
        return receipt;
    }

    // Receipts remain private and readable after the team or public listing is gone.
    public History history(Long member, UUID before) {
        requireMember(member);
        Long cursor = before == null ? null : reports.ownedCursor(member, before.toString());
        if (before != null && cursor == null) throw missing();
        var rows = reports.history(member, cursor);
        return new History(List.copyOf(rows.subList(0, Math.min(20, rows.size()))), rows.size() > 20);
    }

    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public Page queue(Long reviewer, Long before) {
        requireReviewer(reviewer);
        if (before != null && before <= 0) throw invalid();
        var rows = reports.queue(reviewer, before);
        var currentByEdition = new HashMap<String, Boolean>();
        var items = rows.stream().limit(20).map(row -> new Ticket(row.id(), row.reportId(), row.workId(),
                row.revision(), row.version(), row.title(), row.reviewId(), row.reason(), row.reportedAt(),
                currentByEdition.computeIfAbsent(row.editionId(), key -> stillCurrent(row, false)))).toList();
        return new Page(items, rows.size() > 20);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Receipt decide(Long reviewer, Decision input) {
        requireReviewer(reviewer);
        if (input == null || input.reportId() == null || input.requestId() == null
                || !("DISMISSED".equals(input.status()) || "REVOKED".equals(input.status())
                || "STALE".equals(input.status()))) throw invalid();
        String report = input.reportId().toString(), request = input.requestId().toString();
        Case source = reports.find(report, false);
        if (source == null) throw missing();
        // Match directory changes' owner-first lock order. Check both parties in their own identity domains.
        if (!reviewer.equals(accounts.independent(source.owner(), reviewer))
                || !reviewer.equals(accounts.independent(source.reporter(), reviewer)))
            throw new ServiceException("请交由独立审核员处理", 403);
        Case row = reports.find(report, true);
        if (row == null || row.owner() != source.owner() || row.reporter() != source.reporter()) throw conflict();
        if (!"PENDING".equals(row.status())) {
            if (!reviewer.equals(row.reviewer()) || !request.equals(row.reviewRequest())
                    || !input.status().equals(row.status())) throw conflict();
            return new Receipt(report, row.workId(), row.revision(), row.reason(), row.status());
        }

        String result = input.status();
        // Never convert a revoke into an archive or vice versa after a concurrent directory change.
        boolean current = stillCurrent(row, true);
        if (current == "STALE".equals(result)) throw conflict();
        if ("REVOKED".equals(result)) {
            reviews.revoke(reviewer, new StudioPublicReviewService.Revoke(row.reviewId(), row.digest(),
                    row.grantId(), "经人工复核，撤销该版本的公开资格", input.requestId()));
        }
        try {
            if (reports.decide(report, reviewer, request, result) != 1) throw conflict();
        } catch (DuplicateKeyException concurrent) {
            throw conflict();
        }
        return new Receipt(report, row.workId(), row.revision(), row.reason(), result);
    }

    private boolean stillCurrent(Target row, boolean lock) {
        var current = works.current(row.workId(), lock);
        return current != null && current.revision() == row.revision() && current.owner() == row.owner()
                && current.editionId().equals(row.editionId()) && current.submissionId().equals(row.submissionId())
                && current.digest().equals(row.digest()) && current.grantId() == row.grantId()
                && current.reviewId() == row.reviewId() && current.rollout() > 0 && current.listed()
                && Objects.equals(reviews.approvedId(row.owner(), UUID.fromString(row.submissionId()),
                        row.digest(), row.grantId()), row.reviewId());
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static String target(Long member, UUID work, Integer revision) {
        requireMember(member);
        if (work == null || revision == null || revision < 1) throw invalid();
        return work.toString();
    }

    private static void requireReviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw new ServiceException("无审核权限", 403);
    }
    private static ServiceException invalid() { return new ServiceException("请检查举报参数", 400); }
    private static ServiceException missing() { return new ServiceException("公开版本或举报不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("举报状态已变化，请刷新", 409); }
}
