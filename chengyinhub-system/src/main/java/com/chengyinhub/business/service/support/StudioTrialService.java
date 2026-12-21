package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioTrialMapper;
import com.chengyinhub.business.mapper.StudioTrialMapper.Entry;
import com.chengyinhub.business.mapper.StudioTrialMapper.Source;
import com.chengyinhub.business.service.support.StudioTrialRules.*;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.StreamReadConstraints;
import com.fasterxml.jackson.core.StreamReadFeature;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** One append-only protocol per immutable submission. Store commitments, never the player roster or survey answers. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioTrialService {
    public record Summary(UUID submissionId, String digest, String stage, Report assessment) {}
    public record Progress(Summary result, boolean organizer, boolean voted, int reviewCount,
                           boolean needsReconciliation, String registration) {}
    public record Slot(String slot, List<UUID> players) {}
    public record Protocol(String name, String protocolDigest, int minimumSample, BigDecimal minimum, BigDecimal maximum) {}
    public record Register(UUID submissionId, String digest, String appCommit, String serverCommit, String siteProof,
                           List<Slot> roster, List<Protocol> protocols) {}
    public record Ballot(UUID submissionId, String digest, String registration, boolean independent, Review review) {}
    public record Packet(UUID submissionId, String digest, String registration, List<Team> groups,
                         List<Instrument> instruments, String reconciliation, String attritionReview,
                         int blockers, boolean originalsChecked, String auditProof) {}
    private record Plan(String appCommit, String serverCommit, String siteProof, String rosterDigest,
                        List<Protocol> protocols) {}

    private static final JsonMapper JSON = JsonMapper.builder(JsonFactory.builder()
            .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(8).maxStringLength(256)
                    .maxNameLength(48).maxNumberLength(32).build())
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES,
                    DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT).build();
    private final StudioTrialMapper trials;
    private final StudioPublisherMapper accounts;

    public StudioTrialService(StudioTrialMapper trials, StudioPublisherMapper accounts) {
        this.trials = trials;
        this.accounts = accounts;
    }

    @Transactional(readOnly = true)
    public Summary result(long member, UUID submission) {
        if (member <= 0 || !Objects.equals(accounts.member(member, false), member)) throw denied();
        Source source = source(submission, member, false);
        return summary(source, trials.entries(source, false));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Progress status(long reviewer, UUID submission) {
        Source source = source(submission, null, false);
        independent(reviewer, source);
        return progress(source, reviewer, trials.entries(source, false));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Progress register(long reviewer, byte[] body) {
        Register input = parse(body, Register.class);
        Source source = writable(reviewer, input.submissionId(), input.digest());
        if (!commit(input.appCommit()) || !commit(input.serverCommit()) || !hash(input.siteProof())
                || input.protocols() == null || input.protocols().size() != 2) throw invalid();
        var names = new HashSet<String>();
        for (Protocol p : input.protocols()) {
            if (p == null || !names.add(p.name()) || p.minimumSample() > 36 ||
                    !StudioTrialRules.validInstrument(new Instrument(p.name(), p.protocolDigest(), p.minimumSample(),
                            p.minimumSample(), p.minimum(), p.maximum(), p.maximum(), input.siteProof()))) throw invalid();
        }
        Plan plan = new Plan(input.appCommit(), input.serverCommit(), input.siteProof(), roster(input.roster()), input.protocols());
        return append(source, reviewer, "PLAN", input, plan, trials.entries(source, true));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Progress review(long reviewer, byte[] body) {
        Ballot input = parse(body, Ballot.class);
        Source source = writable(reviewer, input.submissionId(), input.digest());
        List<Entry> entries = trials.entries(source, true);
        Plan plan = read(requirePlan(entries, input.registration()), Plan.class);
        if (!input.independent() || !StudioTrialRules.validReview(input.review())
                || plan.siteProof().equals(input.review().proof())) throw invalid();
        Entry first = entry(entries, "FIRST");
        boolean second = first != null && first.reviewer() != reviewer;
        if (second) {
            separate(first.reviewer(), reviewer, source);
            if (read(first, Review.class).proof().equals(input.review().proof())) throw invalid();
        }
        return append(source, reviewer, second ? "SECOND" : "FIRST", input, input.review(), entries);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Progress seal(long reviewer, byte[] body) {
        Packet input = parse(body, Packet.class);
        Source source = writable(reviewer, input.submissionId(), input.digest());
        List<Entry> entries = trials.entries(source, true);
        Entry registration = requirePlan(entries, input.registration());
        if (registration.reviewer() != reviewer) throw denied();
        if (!input.originalsChecked() || !hash(input.auditProof()) || input.groups() == null
                || input.groups().size() != 24 || input.instruments() == null || input.instruments().size() != 2) throw invalid();
        Entry first = entry(entries, "FIRST"), second = entry(entries, "SECOND");
        if (first == null || second == null) throw conflict();
        separate(first.reviewer(), second.reviewer(), source);
        Plan plan = read(registration, Plan.class);
        List<Review> scores = List.of(read(first, Review.class), read(second, Review.class));
        Set<String> proofs = new HashSet<>();
        proofs.add(plan.siteProof());
        if (!proofs.add(input.auditProof())) throw invalid();
        if (input.reconciliation() != null && !proofs.add(input.reconciliation())) throw invalid();
        if (input.attritionReview() != null && !proofs.add(input.attritionReview())) throw invalid();
        for (Review vote : scores) if (!proofs.add(vote.proof())) throw invalid();
        for (Team t : input.groups()) {
            if (!StudioTrialRules.validTeam(t) || !proofs.add(t.proof())) throw invalid();
        }
        if (!roster(input.groups().stream().map(t -> new Slot(t.slot(), t.players())).toList())
                .equals(plan.rosterDigest())) throw conflict();
        for (Instrument i : input.instruments()) {
            if (!StudioTrialRules.validInstrument(i) || i.actualSample() > 36 || !proofs.add(i.proof())
                    || plan.protocols().stream().noneMatch(p -> p.name().equals(i.name())
                    && p.protocolDigest().equals(i.protocolDigest()) && p.minimumSample() == i.minimumSample()
                    && p.minimum().compareTo(i.minimum()) == 0 && p.maximum().compareTo(i.maximum()) == 0)) throw invalid();
        }
        Report report = StudioTrialRules.assess(new Evidence(source.digest(), scores, input.groups(),
                input.instruments(), input.reconciliation(), input.attritionReview(), input.blockers()));
        if (!Set.of("PASS", "FAIL").contains(report.status())
                || report.reasons().stream().anyMatch(r -> !r.startsWith("FAILED_"))) throw invalid();
        return append(source, reviewer, "SEAL", input, report, entries);
    }

    private Progress append(Source source, long reviewer, String type, Object input, Object value, List<Entry> entries) {
        String fingerprint = CanonicalDigest.sha256Hex(json(input));
        Entry old = entry(entries, type);
        if (old != null) {
            if (old.reviewer() != reviewer || !old.inputDigest().equals(fingerprint)) throw conflict();
            return progress(source, reviewer, entries);
        }
        if (entry(entries, "SEAL") != null) throw conflict();
        Entry added = new Entry(type, reviewer, fingerprint, json(value));
        if (trials.append(source, added) != 1) throw conflict();
        var saved = trials.entries(source, true);
        if (!added.equals(entry(saved, type))) throw conflict();
        return progress(source, reviewer, saved);
    }

    private Progress progress(Source source, long reviewer, List<Entry> entries) {
        Entry plan = entry(entries, "PLAN");
        Entry first = entry(entries, "FIRST"), second = entry(entries, "SECOND");
        boolean organizer = plan != null && plan.reviewer() == reviewer;
        boolean voted = first != null && first.reviewer() == reviewer || second != null && second.reviewer() == reviewer;
        boolean reconcile = organizer && second != null && StudioTrialRules.assess(new Evidence(source.digest(),
                List.of(read(first, Review.class), read(second, Review.class)), List.of(), List.of(),
                null, null, 0)).reasons().contains("MISSING_RECONCILIATION");
        return new Progress(summary(source, entries), organizer, voted, second != null ? 2 : first != null ? 1 : 0,
                reconcile && entry(entries, "SEAL") == null, plan == null ? null : plan.inputDigest());
    }

    private Summary summary(Source source, List<Entry> entries) {
        Entry seal = entry(entries, "SEAL");
        return new Summary(UUID.fromString(source.submissionId()), source.digest(),
                seal != null ? "SEALED" : entries.isEmpty() ? "NONE" : "COLLECTING",
                seal == null ? null : read(seal, Report.class));
    }

    private Source writable(long reviewer, UUID submission, String digest) {
        Source source = source(submission, null, true);
        independent(reviewer, source);
        if (!source.digest().equals(digest)) throw conflict();
        return source;
    }

    private Source source(UUID submission, Long owner, boolean lock) {
        if (submission == null) throw invalid();
        Source source = trials.approved(submission.toString(), owner, lock);
        if (source == null || !submission.toString().equals(source.submissionId()) || source.owner() <= 0
                || (owner != null && source.owner() != owner) || source.document() == null
                || !CanonicalDigest.sha256Hex(source.document()).equals(source.digest())) throw denied();
        return source;
    }

    private void independent(long reviewer, Source source) {
        if (reviewer <= 0 || !Objects.equals(accounts.independent(source.owner(), reviewer), reviewer)) throw denied();
    }

    private void separate(long first, long second, Source source) {
        independent(first, source);
        independent(second, source);
        if (first == second || !trials.distinctReviewers(first, second)) throw denied();
    }

    private static String roster(List<Slot> roster) {
        if (roster == null || roster.size() != 24) throw invalid();
        var slots = new java.util.TreeMap<String, List<UUID>>();
        var players = new HashSet<UUID>();
        for (Slot s : roster) {
            if (s == null || s.slot() == null || !s.slot().matches("R[12]-G(0[1-9]|1[0-2])")
                    || s.players() == null || s.players().size() != (Integer.parseInt(s.slot().substring(4)) <= 6 ? 1 : 2)
                    || slots.containsKey(s.slot())) throw invalid();
            for (UUID player : s.players())
                if (player == null || player.version() != 4 || player.variant() != 2 || !players.add(player)) throw invalid();
            slots.put(s.slot(), s.players().stream().sorted().toList());
        }
        return CanonicalDigest.sha256Hex(json(slots));
    }

    private static Entry requirePlan(List<Entry> entries, String registration) {
        Entry plan = entry(entries, "PLAN");
        if (plan == null || !plan.inputDigest().equals(registration)) throw conflict();
        return plan;
    }

    private static Entry entry(List<Entry> entries, String type) {
        return entries.stream().filter(e -> type.equals(e.entryType())).findFirst().orElse(null);
    }

    private static boolean commit(String value) { return value != null && value.matches("[0-9a-f]{40}"); }
    private static boolean hash(String value) { return value != null && value.matches("[0-9a-f]{64}"); }
    private static String json(Object value) {
        try { return JSON.writeValueAsString(value); }
        catch (IOException e) { throw new IllegalStateException("无法保存试验记录", e); }
    }

    private static <T> T read(Entry row, Class<T> type) {
        try { return JSON.readValue(row.summary(), type); }
        catch (IOException e) { throw conflict(); }
    }

    private static <T> T parse(byte[] body, Class<T> type) {
        if (body == null || body.length == 0 || body.length > 65536) throw invalid();
        try {
            T value = JSON.readValue(body, type);
            if (value == null) throw invalid();
            return value;
        } catch (IOException e) { throw invalid(); }
    }

    private static ServiceException invalid() { return new ServiceException("试玩资料缺失或不符合预登记规则", 400); }
    private static ServiceException conflict() { return new ServiceException("版本、名单或评审记录已变化，请重新核对", 409); }
    private static ServiceException denied() { return new ServiceException("无权查看或签收此版本", 403); }
}
