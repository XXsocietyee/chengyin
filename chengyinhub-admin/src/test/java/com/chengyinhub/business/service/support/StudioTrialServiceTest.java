package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioTrialMapper;
import com.chengyinhub.business.mapper.StudioTrialMapper.Entry;
import com.chengyinhub.business.mapper.StudioTrialMapper.Source;
import com.chengyinhub.business.service.support.StudioTrialRules.*;
import com.chengyinhub.business.service.support.StudioTrialService.*;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StudioTrialServiceTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final long OWNER = 1, ORG = 2, A = 3, B = 4, ALIAS = 5;
    private static final UUID ID = uuid(999);
    private static final String DOC = "{\"version\":1}", DIGEST = CanonicalDigest.sha256Hex(DOC);
    private static final Source SOURCE = new Source(ID.toString(), OWNER, DIGEST, DOC);
    private static final Protocol PXI = new Protocol("PXI", h(10), 30, d("0"), d("100"));
    private static final Protocol GUESS = new Protocol("GUESS-18", h(11), 30, d("1"), d("7"));
    private static final Review EDGE = review(1, 8, 10, 8), FULL = review(2, 10, 10, 10);
    private final StudioTrialMapper trials = mock(StudioTrialMapper.class);
    private final StudioPublisherMapper accounts = mock(StudioPublisherMapper.class);
    private final Map<String, Entry> rows = new LinkedHashMap<>();
    private final List<Team> groups = new ArrayList<>();
    private final List<Instrument> instruments = new ArrayList<>(List.of(
            measure(GUESS, 36, "6.88"), measure(PXI, 30, "98.9999")));
    private String registration, reconciliation, attrition;
    private int blockers;

    private static UUID uuid(int n) { return new UUID(0x4000L, Long.MIN_VALUE + n); }
    private static String h(int n) { return CanonicalDigest.sha256Hex("evidence-" + n); }
    private static BigDecimal d(String n) { return new BigDecimal(n); }
    private static long identity(long id) { return id == ALIAS ? A : id; }
    private static String json(Object v) {
        try { return JSON.writeValueAsString(v); }
        catch (JsonProcessingException e) { throw new AssertionError(e); }
    }
    private static byte[] body(Object v) { return (v instanceof String s ? s : json(v)).getBytes(UTF_8); }
    private static Review review(int proof, int x, int y, int z) {
        return new Review(List.of(x, y, 10, 10, 10, 10, 10, 10, 10, z).stream().map(BigDecimal::valueOf).toList(), h(proof));
    }
    private static Instrument measure(Protocol p, int n, String value) {
        return new Instrument(p.name(), p.protocolDigest(), p.minimumSample(), n, p.minimum(),
                p.maximum(), d(value), h("PXI".equals(p.name()) ? 20 : 21));
    }
    private static Team team(int i, List<UUID> players, boolean lost) {
        int n = i % 12 + 1;
        String slot = "R" + (i / 12 + 1) + "-G" + (n < 10 ? "0" : "") + n;
        return new Team(slot, players, n <= 10, n <= 9, n <= 6 ? null : n <= 11,
                n <= 8 && !lost, lost, h(100 + i));
    }

    @BeforeEach void setup() {
        for (int i = 0; i < 24; i++) {
            UUID p = uuid(2 * i);
            groups.add(team(i, i % 12 < 6 ? List.of(p) : List.of(p, uuid(2 * i + 1)), false));
        }
        when(accounts.member(anyLong(), eq(false))).thenAnswer(a -> a.<Long>getArgument(0));
        when(accounts.independent(eq(OWNER), anyLong())).thenAnswer(a -> {
            long r = a.getArgument(1);
            return r >= ORG && r <= ALIAS ? r : null;
        });
        when(trials.approved(eq(ID.toString()), nullable(Long.class), anyBoolean())).thenAnswer(a -> {
            Long owner = a.getArgument(1);
            return owner == null || owner == OWNER ? SOURCE : null;
        });
        when(trials.distinctReviewers(anyLong(), anyLong())).thenAnswer(a ->
                identity(a.getArgument(0)) != identity(a.getArgument(1)));
        when(trials.entries(eq(SOURCE), anyBoolean())).thenAnswer(a -> List.copyOf(rows.values()));
        when(trials.append(eq(SOURCE), any(Entry.class))).thenAnswer(a -> {
            Entry e = a.getArgument(1);
            return rows.putIfAbsent(e.entryType(), e) == null ? 1 : 0;
        });
    }

    private StudioTrialService service() { return new StudioTrialService(trials, accounts); }
    private Register plan() {
        return new Register(ID, DIGEST, "a".repeat(40), "b".repeat(40), h(30),
                groups.stream().map(t -> new Slot(t.slot(), t.players())).toList(), List.of(PXI, GUESS));
    }
    private Ballot ballot(Review r) { return new Ballot(ID, DIGEST, registration, true, r); }
    private Packet packet() {
        return new Packet(ID, DIGEST, registration, groups, instruments, reconciliation, attrition,
                blockers, true, h(31));
    }
    private Progress register() {
        Progress p = service().register(ORG, body(plan()));
        registration = p.registration();
        return p;
    }
    private Progress vote(long who, Review r) { return service().review(who, body(ballot(r))); }
    private Progress seal() { return service().seal(ORG, body(packet())); }
    private Summary owner() { return service().result(OWNER, ID); }
    private void ready(Review first) { register(); vote(A, first); vote(B, FULL); }
    private void reject(int code, Executable action) {
        var before = Map.copyOf(rows);
        assertEquals(code, assertThrows(ServiceException.class, action).getCode().intValue());
        assertEquals(before, rows);
    }
    private Report assess(Review first) {
        return StudioTrialRules.assess(new Evidence(DIGEST, List.of(first, FULL), groups,
                instruments, reconciliation, attrition, blockers));
    }
    private Report sealed(String expected) {
        Progress p = seal();
        assertEquals(p, service().status(ORG, ID));
        Summary saved = owner();
        assertEquals(p.result(), saved);
        assertEquals("SEALED", saved.stage());
        assertEquals(expected, saved.assessment().status());
        return saved.assessment();
    }

    @Test void exactThresholdsAndIndependentReadbackWithoutPrivateData() throws Exception {
        assertEquals(new Summary(ID, DIGEST, "NONE", null), owner());
        Progress start = register();
        assertEquals(CanonicalDigest.sha256Hex(json(plan())), registration);
        Summary hidden = new Summary(ID, DIGEST, "COLLECTING", null);
        assertEquals(new Progress(hidden, true, false, 0, false, registration), start);
        assertEquals(hidden, owner());
        assertEquals(new Progress(hidden, false, true, 1, false, registration), vote(A, EDGE));
        assertFalse(service().status(B, ID).voted());
        reject(409, this::seal);
        assertEquals(2, vote(B, FULL).reviewCount());
        assertEquals(hidden, owner());
        assertFalse(service().status(ORG, ID).needsReconciliation());
        Report r = sealed("PASS");
        assertTrue(r.reasons().isEmpty());
        assertEquals(List.of(95, 100), r.reviews().stream().map(BigDecimal::intValueExact).toList());
        assertEquals(List.of(d("98.99"), d("98.00")), r.surveys());
        assertEquals(List.of("PLAN", "FIRST", "SECOND", "SEAL"), List.copyOf(rows.keySet()));
        var roster = new TreeMap<String, List<UUID>>();
        groups.forEach(t -> roster.put(t.slot(), t.players().stream().sorted().toList()));
        Register p = plan();
        var expected = Map.of("appCommit", p.appCommit(), "serverCommit", p.serverCommit(),
                "siteProof", p.siteProof(), "rosterDigest", CanonicalDigest.sha256Hex(json(roster)),
                "protocols", p.protocols());
        assertEquals(JSON.readTree(json(expected)), JSON.readTree(rows.get("PLAN").summary()));
        assertEquals(json(EDGE), rows.get("FIRST").summary());
        assertEquals(json(FULL), rows.get("SECOND").summary());
        assertEquals(json(r), rows.get("SEAL").summary());
        String stored = rows.toString();
        groups.forEach(t -> {
            assertFalse(stored.contains(t.proof()));
            t.players().forEach(id -> assertFalse(stored.contains(id.toString())));
        });
        instruments.forEach(i -> assertFalse(stored.contains(i.proof())));
        assertFalse(stored.contains("98.9999"));
        assertFalse(stored.contains(h(31)));
    }

    @Test void replayIsIdempotentButChangesAndIdentityCollisionsAreRejected() {
        reject(409, () -> vote(A, EDGE));
        assertEquals(register(), register());
        reject(409, () -> service().register(B, body(plan())));
        reject(409, () -> service().register(ORG, body(json(plan()).replace(h(30), h(32)))));
        reject(409, () -> service().review(A, body(new Ballot(ID, DIGEST, h(33), true, EDGE))));
        reject(400, () -> service().review(A, body(new Ballot(ID, DIGEST, registration, false, EDGE))));
        assertEquals(vote(A, EDGE), vote(A, EDGE));
        reject(409, () -> vote(A, FULL));
        reject(400, () -> vote(B, EDGE));
        reject(403, () -> vote(ALIAS, FULL));
        assertEquals(vote(B, FULL), vote(B, FULL));
        reject(409, () -> vote(B, review(3, 10, 10, 9)));
        reject(409, () -> vote(ORG, review(4, 10, 10, 9)));
        assertEquals(seal(), seal());
        blockers = 1;
        reject(409, this::seal);
        assertEquals("PASS", owner().assessment().status());
        verify(trials, times(4)).append(eq(SOURCE), any(Entry.class));
    }

    @Test void ownerCannotReviewAndOnlyOrganizerCanSealWithStillIndependentReviewers() {
        reject(403, () -> service().result(A, ID));
        reject(403, () -> service().status(OWNER, ID));
        reject(403, () -> service().register(OWNER, body(plan())));
        reject(409, () -> service().register(ORG, body(json(plan()).replace(DIGEST, h(40)))));
        register();
        reject(403, () -> vote(OWNER, EDGE));
        vote(A, EDGE); vote(B, FULL);
        reject(403, () -> service().seal(OWNER, body(packet())));
        reject(403, () -> service().seal(A, body(packet())));
        when(trials.distinctReviewers(A, B)).thenReturn(false);
        reject(403, this::seal);
        assertNull(owner().assessment());
    }

    @Test void rosterRejectsCrossRoundReuseAndSubstitution() {
        Team original = groups.get(12);
        groups.set(12, team(12, groups.get(0).players(), false));
        reject(400, this::register);
        groups.set(12, original);
        ready(EDGE);
        groups.set(12, team(12, groups.get(0).players(), false));
        reject(400, this::seal);
        groups.set(12, team(12, List.of(uuid(500)), false));
        reject(409, this::seal);
        groups.set(12, original);
        groups.set(11, team(11, groups.get(11).players(), true));
        assertEquals("PENDING", assess(EDGE).status());
        reject(400, this::seal);
        attrition = h(41);
        assertEquals("PENDING", assess(EDGE).status());
        reject(400, this::seal);
        groups.set(11, team(11, groups.get(11).players(), false));
        sealed("PASS");
    }

    @Test void protocolBoundsDigestAndSampleCannotBeSwappedOrImputed() {
        ready(EDGE);
        for (Protocol p : List.of(new Protocol("PXI", h(42), 30, d("0"), d("100")),
                new Protocol("PXI", h(10), 29, d("0"), d("100")),
                new Protocol("PXI", h(10), 30, d("1"), d("100")),
                new Protocol("PXI", h(10), 30, d("0"), d("101")))) {
            instruments.set(1, measure(p, 30, "98"));
            reject(400, this::seal);
        }
        instruments.set(1, measure(PXI, 37, "98"));
        reject(400, this::seal);
        instruments.set(1, measure(PXI, 29, "98"));
        assertEquals("PENDING", assess(EDGE).status());
        reject(400, this::seal);
        instruments.set(1, measure(PXI, 30, "94.9999"));
        assertEquals(List.of(d("94.99"), d("98.00")), sealed("FAIL").surveys());
    }

    @Test void threePointGapRequiresEvidenceVisibleOnlyToOrganizer() {
        Review gap = review(3, 10, 10, 7);
        ready(gap);
        assertTrue(service().status(ORG, ID).needsReconciliation());
        assertFalse(service().status(A, ID).needsReconciliation());
        assertEquals("PENDING", assess(gap).status());
        reject(400, this::seal);
        reconciliation = gap.proof();
        reject(400, this::seal);
        reconciliation = h(43);
        attrition = reconciliation;
        reject(400, this::seal);
        attrition = groups.getFirst().proof();
        reject(400, this::seal);
        attrition = null;
        sealed("PASS");
        assertFalse(service().status(ORG, ID).needsReconciliation());
    }

    @Test void firstTwoDimensionsHaveIndependentFloorsEvenAbove95() {
        ready(review(3, 10, 7, 10));
        reconciliation = h(44);
        assertEquals(0, d("95.5").compareTo(sealed("FAIL").reviews().getFirst()));
    }

    @Test void twoDecimalBallotsAreCountedWithoutRoundingUp() {
        var dimensions = new ArrayList<>(EDGE.dimensions());
        dimensions.set(9, d("7.99"));
        ready(new Review(dimensions, h(3)));
        assertEquals(0, d("94.99").compareTo(sealed("FAIL").reviews().getFirst()));
    }

    @Test void highSecondScoreCannotOffsetFirstReview() {
        ready(review(3, 8, 9, 10));
        assertEquals(0, d("94.5").compareTo(sealed("FAIL").reviews().getFirst()));
    }

    @Test void secondRoundNextDayShortfallFailsDespiteAttritionEvidence() {
        ready(EDGE);
        groups.set(12, team(12, groups.get(12).players(), true));
        attrition = h(45);
        assertEquals("PENDING", assess(EDGE).status());
        reject(400, this::seal);
        Team lost = groups.get(12);
        groups.set(12, new Team(lost.slot(), lost.players(), lost.completed(), lost.explainsPlace(),
                lost.explainsPartner(), false, false, lost.proof()));
        sealed("FAIL");
    }

    @Test void invalidOverridesFailureAndFailureOverridesMissingEvidence() {
        ready(EDGE);
        blockers = 1;
        instruments.set(1, measure(PXI, 29, "98"));
        assertEquals("FAIL", assess(EDGE).status());
        reject(400, this::seal);
        instruments.set(1, measure(PXI, 30, "101"));
        assertEquals("INVALID", assess(EDGE).status());
        reject(400, this::seal);
        instruments.set(1, measure(PXI, 30, "95"));
        sealed("FAIL");
    }

    @Test void registeredSiteEvidenceCannotStandInForIndependentResults() {
        register();
        reject(400, () -> vote(A, review(30, 10, 10, 10)));
        assertEquals(0, service().status(ORG, ID).reviewCount());
        vote(A, EDGE);
        vote(B, FULL);
        String site = plan().siteProof();
        for (String proof : List.of(packet().auditProof(), groups.getFirst().proof(), instruments.getFirst().proof()))
            reject(400, () -> service().seal(ORG, body(json(packet()).replace(proof, site))));
        assertNull(owner().assessment());
        sealed("PASS");
    }

    @Test void malformedAmbiguousAndOversizedJsonCannotWrite() {
        register();
        String s = json(ballot(EDGE));
        String flag = "\"independent\":true";
        reject(400, () -> service().review(A, null));
        for (String bad : List.of("", "null", "{", s + "{}", s + " ".repeat(65537),
                s.replace(flag, flag + "," + flag), s.replace(flag + ",", ""),
                s.replace("true", "\"true\""), s.replace("true", "null"),
                s.replace("[8,", "[8.001,"), s.replace("[8,", "[\"8\","),
                s.replace("[8,", "[123456789012345678901234567890123,"),
                s.replace(h(1), "a".repeat(257)), s.replace(h(1), "INVALID"),
                s.replace("[8,", "[".repeat(12) + "8" + "]".repeat(11) + ","))) {
            reject(400, () -> service().review(A, body(bad)));
        }
        vote(A, EDGE); vote(B, FULL);
        String p = json(packet());
        reject(400, () -> service().seal(ORG, body(p.replace(h(31), h(1)))));
        reject(400, () -> service().seal(ORG, body(p.replace(h(101), h(100)))));
        reject(400, () -> service().seal(ORG, body(p.replace("98.9999", "1e999999"))));
        reject(400, () -> service().seal(ORG, body(p.replace("\"originalsChecked\":true",
                "\"originalsChecked\":false"))));
        assertNull(owner().assessment());
    }

    @Test void successfulInsertCountWithoutPersistedReadbackIsConflict() {
        doReturn(1).when(trials).append(eq(SOURCE), any(Entry.class));
        reject(409, this::register);
        assertEquals("NONE", owner().stage());
        verify(trials, times(2)).entries(SOURCE, true);
    }
}
