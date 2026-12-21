package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioSeasonMapper;
import com.chengyinhub.business.mapper.StudioSeasonMapper.Entry;
import com.chengyinhub.business.mapper.StudioSeasonMapper.Row;
import com.chengyinhub.business.mapper.StudioSeasonMapper.Ticket;
import com.chengyinhub.common.exception.ServiceException;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.stream.LongStream;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** TEST-only virtual weekly first place. Never a visit, asset, point award or merchant claim. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
@Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
public class StudioSeasonService {
    public record Claim(Long teamId, UUID roomId, Integer revision, UUID sceneId, Integer bindingRevision,
                        Long seasonStart, UUID requestId) {}
    public record Lookup(UUID requestId) {}
    public record Page(UUID before) {}
    public record History(List<Receipt> items, boolean hasMore) {}
    public record Appeal(UUID claimId, String reason, UUID requestId) {}
    public record Decision(UUID claimId, String status, UUID requestId) {}
    public record Verdict(String claimId, String status) {}
    public record Receipt(String claimId, String requestId, String roomId, String sceneId, long seasonStart,
                          long expiresAt, long claimedAt, boolean won, String appealStatus, String reason) {}
    public record Candidate(int scene, String sceneId, int bindingRevision, String label, Receipt receipt) {}
    public record Status(long seasonStart, long expiresAt, List<Candidate> sites) {}
    public record Queue(List<Ticket> items, boolean hasMore) {}

    private static final long WEEK = 604800000L;
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private final StudioSeasonMapper seasons;
    private final StudioSeasonWitness witness;
    private final StudioPublisherMapper accounts;

    StudioSeasonService(StudioSeasonMapper seasons, StudioSeasonWitness witness, StudioPublisherMapper accounts) {
        this.seasons = seasons;
        this.witness = witness;
        this.accounts = accounts;
    }

    static long week(long now) {
        return Instant.ofEpochMilli(now).atZone(ZONE).toLocalDate()
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay(ZONE).toInstant().toEpochMilli();
    }

    public Status status(Long member, StudioMemoryService.Read input) {
        requireMember(member);
        var work = witness.edition(member, input, false);
        long start = week(seasons.nowMillis());
        var result = new ArrayList<Candidate>();
        var seen = new HashSet<Long>();
        for (var site : seasons.eligible(input.roomId().toString(), work.submissionId(), work.digest(),
                start, start + WEEK, null)) {
            String label = witness.label(work, site);
            if (label == null) continue;
            var old = seasons.atPlace(member, site.placeId(), start);
            if (old != null && (!old.roomId().equals(input.roomId().toString()) || !old.sceneId().equals(site.sceneId())))
                continue;
            if (seen.add(site.placeId())) result.add(new Candidate(site.scene(),site.sceneId(),site.bindingRevision(),
                    label,old == null ? null : receipt(old)));
        }
        if (week(seasons.nowMillis()) != start) throw conflict();
        return new Status(start,start + WEEK,List.copyOf(result));
    }

    public Receipt claim(Long member, Claim input) {
        requireMember(member);
        if (input == null || input.requestId() == null || input.sceneId() == null || input.bindingRevision() == null
                || input.bindingRevision() <= 0 || input.seasonStart() == null || input.teamId() == null
                || input.teamId() <= 0 || input.roomId() == null || input.revision() == null || input.revision() <= 0)
            throw invalid();
        String request = input.requestId().toString();
        String hash = CanonicalDigest.sha256Hex(input.teamId() + "|" + input.roomId() + "|" + input.revision()
                + "|" + input.sceneId() + "|" + input.bindingRevision() + "|" + input.seasonStart());
        var old = seasons.prior(member, request);
        if (old != null) return replay(old, hash);

        var work = witness.edition(member,
                new StudioMemoryService.Read(input.teamId(),input.roomId(),input.revision()),true);
        old = seasons.prior(member,request);
        if (old != null) return replay(old,hash);
        long start = week(seasons.nowMillis());
        if (input.seasonStart() != start) throw conflict();
        String room = input.roomId().toString();
        var matches = seasons.eligible(room,work.submissionId(),work.digest(),start,start+WEEK,input.sceneId().toString());
        if (matches.size() != 1) throw conflict();
        var site = matches.getFirst();
        if (!input.sceneId().toString().equals(site.sceneId()) || site.bindingRevision() != input.bindingRevision()
                || witness.label(work,site) == null) throw conflict();
        var entry = new Entry(UUID.randomUUID().toString(),member,request,hash,room,work.workId(),work.revision(),
                work.owner(),site.sceneId(),site.scene(),site.bindingRevision(),site.placeId(),start);
        try {
            seasons.reserve(entry);
            // The unique seat lock may have waited across a closure or the weekly boundary.
            long now = seasons.nowMillis();
            if (week(now) != start || now >= site.validUntil() || !witness.open(work,site)) throw conflict();
            if (seasons.recordClaim(entry, site.validUntil()) != 1) throw conflict();
        } catch (DuplicateKeyException duplicate) {
            throw conflict();
        }
        return replay(seasons.prior(member,request),hash);
    }

    public Receipt receipt(Long member, Lookup input) {
        requireMember(member);
        if (input == null || input.requestId() == null) throw invalid();
        return receipt(seasons.prior(member,input.requestId().toString()));
    }

    // Past receipts remain private to their claimant even after a room expires or a work is delisted.
    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public History history(Long member, Page input) {
        requireMember(member);
        if (input == null) throw invalid();
        Long before = null;
        if (input.before() != null) {
            before = seasons.cursor(member, input.before().toString());
            if (before == null || before <= 0) throw missing();
        }
        var rows = seasons.history(member, before);
        return new History(rows.stream().limit(20).map(StudioSeasonService::receipt).toList(), rows.size() > 20);
    }

    public Receipt appeal(Long member, Appeal input) {
        requireMember(member);
        if (input == null || input.claimId() == null || input.requestId() == null
                || !("ORDER".equals(input.reason()) || "ELIGIBILITY".equals(input.reason()))) throw invalid();
        String claim = input.claimId().toString(), request = input.requestId().toString();
        var prior = seasons.byId(claim,member,true);
        if (prior == null) throw missing();
        if (prior.appealStatus() != null) {
            if (!request.equals(prior.appealRequest()) || !input.reason().equals(prior.reason())) throw conflict();
            return receipt(prior);
        }
        try {
            if (seasons.appeal(member,claim,input.reason(),request) != 1) throw conflict();
        } catch (DuplicateKeyException duplicate) {
            throw conflict();
        }
        return receipt(seasons.byId(claim,member,false));
    }

    public Queue queue(Long reviewer, Long before) {
        requireReviewer(reviewer);
        if (before != null && before <= 0) throw invalid();
        var items = seasons.queue(reviewer,before);
        return new Queue(items.stream().limit(20).toList(),items.size()>20);
    }

    // A finding is an audit record only. It never changes the winner or the original claim time.
    public Verdict decide(Long reviewer, Decision input) {
        requireReviewer(reviewer);
        if (input == null || input.claimId() == null || input.requestId() == null
                || !("UPHELD".equals(input.status()) || "DISMISSED".equals(input.status()))) throw invalid();
        String claim = input.claimId().toString(), request = input.requestId().toString();
        var prior = seasons.byId(claim,null,false);
        if (prior == null || prior.appealStatus() == null) throw missing();
        for (long subject : LongStream.of(prior.owner(),prior.member(),prior.winner(),prior.winnerOwner())
                .distinct().sorted().toArray())
            if (!reviewer.equals(accounts.independent(subject,reviewer))) throw denied();
        var row = seasons.byId(claim,null,true);
        if (row == null) throw missing();
        if ("PENDING".equals(row.appealStatus())) {
            try {
                if (seasons.decide(reviewer,claim,input.status(),request) != 1) throw conflict();
            } catch (DuplicateKeyException duplicate) {
                throw conflict();
            }
        } else if (!reviewer.equals(row.reviewer()) || !request.equals(row.reviewRequest())
                || !input.status().equals(row.appealStatus())) throw conflict();
        return new Verdict(claim,input.status());
    }

    private static Receipt replay(Row row, String hash) {
        if (row == null || !hash.equals(row.requestHash())) throw conflict();
        return receipt(row);
    }

    private static Receipt receipt(Row row) {
        if (row == null) throw missing();
        return new Receipt(row.claimId(),row.requestId(),row.roomId(),row.sceneId(),row.seasonStart(),
                row.seasonStart()+WEEK,row.claimedAt(),row.won(),row.appealStatus(),row.reason());
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录",401);
    }
    private static void requireReviewer(Long reviewer) {
        if (reviewer == null || reviewer <= 0) throw denied();
    }
    private static ServiceException invalid() { return new ServiceException("请检查虚拟挑战参数",400); }
    private static ServiceException conflict() { return new ServiceException("赛季、场地或挑战状态已变化，请刷新",409); }
    private static ServiceException missing() { return new ServiceException("虚拟挑战记录不可用",404); }
    private static ServiceException denied() { return new ServiceException("请由独立审核员处理",403); }
}
