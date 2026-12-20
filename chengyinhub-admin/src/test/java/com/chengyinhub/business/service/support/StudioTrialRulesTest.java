package com.chengyinhub.business.service.support;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static com.chengyinhub.business.service.support.StudioTrialRules.*;
import static org.junit.jupiter.api.Assertions.*;

class StudioTrialRulesTest {
    private static final String H = "ab".repeat(32);
    private final List<Team> groups = new ArrayList<>();
    private final List<Review> reviews = new ArrayList<>();
    private final List<Instrument> instruments = new ArrayList<>();
    private String digest = H, reconciliation, attrition;
    private int blockers;

    private static Review review(int a, int b, int c, int last) {
        return new Review(List.of(a, b, c, 10, 10, 10, 10, 10, 10, last).stream().map(BigDecimal::valueOf).toList(), H);
    }

    private static Team team(int round, int g, Boolean done, Boolean place,
                             Boolean partner, Boolean day, Boolean lost) {
        String slot = "R" + round + "-G" + (g < 10 ? "0" : "") + g;
        List<UUID> players = g <= 6 ? List.of(UUID.randomUUID())
                : List.of(UUID.randomUUID(), UUID.randomUUID());
        return new Team(slot, players, done, place, partner, day, lost, H);
    }

    private static Instrument instrument(String name, String min, String max, String result) {
        return new Instrument(name, H, 10, 10, new BigDecimal(min), new BigDecimal(max),
                new BigDecimal(result), H);
    }

    private Evidence evidence() {
        return new Evidence(digest, reviews, groups, instruments, reconciliation, attrition, blockers);
    }

    private Report expect(String status) {
        Report report = assess(evidence());
        assertEquals(status, report.status(), report.reasons().toString());
        return report;
    }

    @BeforeEach
    void setup() {
        reviews.add(review(10, 10, 10, 10));
        reviews.add(review(10, 10, 10, 10));
        for (int r = 1; r <= 2; r++)
            for (int g = 1; g <= 12; g++)
                groups.add(team(r, g, true, true, g <= 6 ? null : Boolean.TRUE, true, false));
        instruments.add(instrument("GUESS-18", "1", "7", "7"));
        instruments.add(instrument("PXI", "0", "100", "95"));
    }

    @Test
    void passesExactThresholdAndPreservesInstrumentOrder() {
        reviews.set(0, review(8, 10, 9, 10));
        Report r = expect("PASS");
        assertTrue(r.reasons().isEmpty());
        assertEquals(List.of(new BigDecimal("95.00"), new BigDecimal("100.00")), r.reviews());
        assertEquals(List.of(new BigDecimal("95.00"), new BigDecimal("100.00")), r.surveys());
        assertThrows(UnsupportedOperationException.class, () -> r.surveys().clear());
        assertThrows(UnsupportedOperationException.class, () -> r.reasons().add(H));
    }

    @Test
    void independentReviewScoresAndKeyDimensions() {
        reviews.set(0, review(8, 9, 10, 10));
        assertTrue(validReview(reviews.get(0)));
        assertEquals(new BigDecimal("94.50"), expect("FAIL").reviews().get(0));
        reviews.set(0, review(10, 7, 10, 10));
        reconciliation = H;
        Report r = expect("FAIL");
        assertEquals(new BigDecimal("95.50"), r.reviews().get(0));
        assertTrue(r.reasons().contains("FAILED_KEY_DIMENSION"));
        reviews.set(0, review(7, 10, 10, 10));
        expect("FAIL");
    }

    @Test
    void exactDecimalScoresDoNotRoundUpOrMaskAKeyDimension() {
        var scores = new ArrayList<>(review(8, 10, 10, 8).dimensions());
        scores.set(9, new BigDecimal("7.99"));
        reviews.set(0, new Review(scores, H));
        assertEquals(new BigDecimal("94.99"), expect("FAIL").reviews().get(0));
        scores.set(9, new BigDecimal("8.00"));
        assertEquals(new BigDecimal("95.00"), expect("PASS").reviews().get(0));
        scores.set(9, new BigDecimal("9.75"));
        assertEquals(new BigDecimal("95.87"), expect("PASS").reviews().get(0));
        scores.set(0, new BigDecimal("7.99"));
        assertTrue(expect("FAIL").reasons().contains("FAILED_KEY_DIMENSION"));
        scores.set(0, new BigDecimal("8.001"));
        expect("INVALID");
    }

    @Test
    void reconciliationUsesEachDimensionIncludingLast() {
        reviews.set(1, review(10, 10, 8, 10));
        expect("PASS");
        reviews.set(1, review(10, 10, 7, 10));
        expect("PENDING");
        reconciliation = H;
        expect("PASS");
        reviews.set(1, review(10, 10, 10, 7));
        reconciliation = "";
        expect("PENDING");
        reconciliation = H.toUpperCase();
        expect("INVALID");
    }

    @Test
    void reviewShapeAndMissingValues() {
        assertFalse(validReview(null));
        reviews.set(0, new Review(List.of(10, 10).stream().map(BigDecimal::valueOf).toList(), H));
        expect("PENDING");
        reviews.set(0, new Review(Arrays.asList(10, 10, null, 10, 10, 10, 10, 10, 10, 10).stream()
                .map(v -> v == null ? null : BigDecimal.valueOf(v)).toList(), H));
        assertFalse(validReview(reviews.get(0)));
        expect("PENDING");
        reviews.set(0, review(10, 10, 11, 10));
        expect("INVALID");
        reviews.set(0, review(10, 10, -1, 10));
        expect("INVALID");
        reviews.set(0, new Review(List.of(10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10).stream().map(BigDecimal::valueOf).toList(), H));
        expect("INVALID");
    }

    @Test
    void everyRoundMustMeetAllFourThresholds() {
        for (int g = 1; g <= 12; g++)
            groups.set(11 + g, team(2, g, g > 2, g > 3, g <= 6 ? null : g > 7, g > 4, false));
        expect("PASS");
        groups.set(19, team(2, 8, false, true, true, true, false));
        expect("FAIL");
        groups.set(19, team(2, 8, true, false, true, true, false));
        expect("FAIL");
        groups.set(19, team(2, 8, true, true, false, true, false));
        expect("FAIL");
        groups.set(19, team(2, 8, true, true, true, false, false));
        expect("FAIL");
    }

    @Test
    void rejectsPlayerReuseAcrossRoundsAndWithinTeams() {
        Team original = groups.get(12);
        UUID id = groups.get(0).players().get(0);
        groups.set(12, new Team("R2-G01", List.of(id), true, true, null, true, false, H));
        expect("INVALID");
        groups.set(12, original);
        Team duplicate = new Team("R1-G07", List.of(id, id), true, true, true, true, false, H);
        assertFalse(validTeam(duplicate));
        groups.set(6, duplicate);
        expect("INVALID");
    }

    @Test
    void rejectsDuplicateSlotsAndMalformedTeams() {
        assertFalse(validTeam(null));
        groups.set(0, team(1, 2, true, true, null, true, false));
        expect("INVALID");
        groups.set(0, team(1, 13, true, true, true, true, false));
        expect("INVALID");
        groups.set(0, team(1, 1, true, true, false, true, false));
        expect("INVALID");
        groups.set(0, new Team("R1-G01", List.of(new UUID(0, 1)), true, true, null, true, false, H));
        expect("INVALID");
        groups.set(0, new Team("R1-G01", groups.get(6).players(), true, true, null, true, false, H));
        expect("INVALID");
    }

    @Test
    void missingTeamDataCannotPass() {
        groups.set(6, team(1, 7, true, true, null, true, false));
        expect("PENDING");
        groups.set(6, team(1, 7, null, true, true, true, false));
        expect("PENDING");
        groups.set(6, team(1, 7, true, null, true, null, null));
        expect("PENDING");
        groups.remove(6);
        expect("PENDING");
    }

    @Test
    void attritionRequiresEvidenceAndCannotClaimRecall() {
        groups.set(0, team(1, 1, true, true, null, false, true));
        assertTrue(validTeam(groups.get(0)));
        expect("PENDING");
        attrition = H;
        assertTrue(expect("PENDING").reasons().contains("MISSING_FOLLOW_UP"));
        groups.set(0, team(1, 1, true, true, null, true, true));
        assertFalse(validTeam(groups.get(0)));
        expect("INVALID");
    }

    @Test
    void surveysAreIndependentAndNeverRoundUpToPass() {
        instruments.set(1, instrument("PXI", "0", "100", "94.9999"));
        Report r = expect("FAIL");
        assertEquals(List.of(new BigDecimal("94.99"), new BigDecimal("100.00")), r.surveys());
        instruments.set(1, instrument("PXI", "-2", "2", "1.8"));
        instruments.set(0, instrument("GUESS-18", "1", "7", "6.7"));
        assertEquals(List.of(new BigDecimal("95.00"), new BigDecimal("95.00")),
                expect("PASS").surveys());
        instruments.set(0, instrument("GUESS-18", "1", "7", "6.699999999999999999"));
        assertEquals(new BigDecimal("94.99"), expect("FAIL").surveys().get(1));
    }

    @Test
    void rejectsInvalidRangesNamesAndExtremeDecimals() {
        assertFalse(validInstrument(null));
        for (Instrument i : List.of(
                instrument("PXI", "1", "1", "1"),
                instrument("PXI", "2", "1", "1"),
                instrument("PXI", "0", "1", "-0.1"),
                instrument("PXI", "0", "1", "1.1"),
                instrument("PXI", "0", "1E+1000000", "1"),
                instrument("PXI", "0", "1", "1E-1000000"),
                instrument("PXI", "0", "1", "0." + "9".repeat(65)),
                instrument("GUESS", "0", "1", "1"))) {
            assertFalse(validInstrument(i));
            instruments.set(1, i);
            expect("INVALID");
        }
        instruments.set(1, instruments.get(0));
        expect("INVALID");
    }

    @Test
    void sampleAndProtocolAreRequired() {
        instruments.set(1, new Instrument("PXI", H, 10, 9, BigDecimal.ZERO,
                BigDecimal.ONE, BigDecimal.ONE, H));
        assertFalse(validInstrument(instruments.get(1)));
        expect("PENDING");
        instruments.set(1, new Instrument("PXI", H, 0, 10, BigDecimal.ZERO,
                BigDecimal.ONE, BigDecimal.ONE, H));
        expect("INVALID");
        instruments.set(1, new Instrument("PXI", H, 10, -1, BigDecimal.ZERO,
                BigDecimal.ONE, BigDecimal.ONE, H));
        expect("INVALID");
        instruments.set(1, new Instrument("PXI", null, 10, 10, BigDecimal.ZERO,
                BigDecimal.ONE, null, H));
        assertNull(expect("PENDING").surveys().get(0));
        instruments.remove(1);
        expect("PENDING");
    }

    @Test
    void missingEvidenceMalformedProofAndPriority() {
        assertEquals("PENDING", assess(null).status());
        assertEquals("PENDING", assess(new Evidence(null, null, null, null, null, null, 0)).status());
        digest = " ";
        expect("PENDING");
        blockers = 1;
        expect("FAIL");
        digest = H.toUpperCase();
        expect("INVALID");
        digest = H;
        blockers = -1;
        expect("INVALID");
        blockers = 0;
        reviews.set(0, new Review(reviews.get(0).dimensions(), null));
        expect("PENDING");
        reviews.set(0, new Review(reviews.get(0).dimensions(), "bad"));
        Report r = expect("INVALID");
        assertFalse(r.toString().contains(H));
        assertFalse(r.toString().contains(groups.get(0).players().get(0).toString()));
        assertTrue(r.reasons().stream().allMatch(s -> s.matches("[A-Z_]+")));
    }

    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void wrongElementTypesAreInvalid() {
        List dimensions = new ArrayList<>(reviews.get(0).dimensions());
        dimensions.set(0, "10");
        reviews.set(0, new Review(dimensions, H));
        expect("INVALID");
        reviews.set(0, review(10, 10, 10, 10));
        List rawGroups = groups;
        rawGroups.set(0, "R1-G01");
        expect("INVALID");
    }
}
