package com.chengyinhub.business.service.support;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.regex.Pattern;

public final class StudioTrialRules {
    private StudioTrialRules() {}

    public record Review(List<BigDecimal> dimensions, String proof) {}
    public record Team(String slot, List<UUID> players, Boolean completed, Boolean explainsPlace, Boolean explainsPartner, Boolean nextDay, Boolean lost, String proof) {}
    public record Instrument(String name, String protocolDigest, int minimumSample, int actualSample, BigDecimal minimum, BigDecimal maximum, BigDecimal result, String proof) {}
    public record Evidence(String digest, List<Review> reviews, List<Team> groups, List<Instrument> instruments, String reconciliation, String attritionReview, int blockers) {}
    public record Report(String status, List<String> reasons, List<BigDecimal> reviews, List<BigDecimal> surveys) {}

    private static final Pattern DIGEST = Pattern.compile("[0-9a-f]{64}");
    private static final Pattern SLOT = Pattern.compile("R[12]-G(0[1-9]|1[0-2])");
    private static final int[] WEIGHTS = {20, 15, 10, 10, 10, 10, 10, 5, 5, 5};
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal TARGET = BigDecimal.valueOf(95);
    // 限制输入精度与正负 scale，所有运算均在检查后进行。
    private static final int DECIMAL_LIMIT = 64;

    public static Report assess(Evidence input) {
        Audit a = new Audit();
        if (input == null) {
            a.missing("EVIDENCE");
            return a.report();
        }
        a.digest(input.digest(), "DIGEST", true);
        if (input.blockers() < 0) a.invalid("BLOCKERS");
        if (input.blockers() > 0) a.fail("BLOCKERS");
        a.read(input.reviews(), 2, Review.class, "REVIEWS", a::review);
        a.read(input.groups(), 24, Team.class, "GROUPS", (n, t) -> a.team(t));
        a.read(input.instruments(), 2, Instrument.class, "INSTRUMENTS",
                (n, i) -> a.instrument(i));
        a.digest(input.reconciliation(), "RECONCILIATION", a.reconciliation);
        a.digest(input.attritionReview(), "ATTRITION_REVIEW", a.attrition);
        // A review of missing follow-up explains the gap. It cannot supply a player's response.
        if (a.attrition) a.missing("FOLLOW_UP");
        a.rounds();
        return a.report();
    }

    // 单条校验检查资料完整性与合法性，业务分数门槛由 assess 判定。
    public static boolean validReview(Review r) {
        if (r == null) return false;
        Audit a = new Audit();
        a.review(0, r);
        return a.complete();
    }

    public static boolean validTeam(Team t) {
        if (t == null) return false;
        Audit a = new Audit();
        a.team(t);
        return a.complete();
    }

    public static boolean validInstrument(Instrument i) {
        if (i == null) return false;
        Audit a = new Audit();
        a.instrument(i);
        return a.complete();
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static final class Audit {
        private final Set<String> reasons = new LinkedHashSet<>();
        private final Set<String> slots = new HashSet<>();
        private final Set<UUID> players = new HashSet<>();
        private final Set<String> instruments = new HashSet<>();
        private final BigDecimal[] first = new BigDecimal[10];
        private final BigDecimal[] reviews = new BigDecimal[2];
        private final BigDecimal[] surveys = new BigDecimal[2];
        private final int[][] misses = new int[2][4];
        private boolean invalid, failed, pending, reconciliation, attrition;

        private void missing(String code) {
            pending = true;
            reasons.add("MISSING_" + code);
        }

        private void invalid(String code) {
            invalid = true;
            reasons.add("INVALID_" + code);
        }

        private void fail(String code) {
            failed = true;
            reasons.add("FAILED_" + code);
        }

        private boolean complete() {
            return !invalid && !pending;
        }

        private void digest(String value, String code, boolean required) {
            if (blank(value)) {
                if (required) missing(code);
            } else if (!DIGEST.matcher(value).matches()) {
                invalid(code);
            }
        }

        private <T> void read(List<?> values, int expected, Class<T> type,
                              String code, BiConsumer<Integer, T> accept) {
            if (values == null) {
                missing(code);
                return;
            }
            int size = values.size();
            if (size < expected) missing(code);
            if (size > expected) invalid(code);
            for (int n = 0; n < Math.min(size, expected); n++) {
                Object value = values.get(n);
                if (value == null) missing(code);
                else if (!type.isInstance(value)) invalid(code);
                else accept.accept(n, type.cast(value));
            }
        }

        private void review(int index, Review r) {
            digest(r.proof(), "REVIEW_PROOF", true);
            BigDecimal[] values = new BigDecimal[10];
            read(r.dimensions(), 10, BigDecimal.class, "DIMENSIONS", (n, value) -> {
                if (value.scale() < 0 || value.scale() > 2 || value.signum() < 0 || value.compareTo(BigDecimal.TEN) > 0) {
                    invalid("DIMENSIONS");
                    return;
                }
                values[n] = value;
                if (n < 2 && value.compareTo(BigDecimal.valueOf(8)) < 0) fail("KEY_DIMENSION");
                if (index == 0) first[n] = value;
                else if (first[n] != null && first[n].subtract(value).abs().compareTo(BigDecimal.valueOf(3)) >= 0)
                    reconciliation = true;
            });
            if (r.dimensions() == null || r.dimensions().size() != 10) return;
            BigDecimal total = BigDecimal.ZERO;
            for (int n = 0; n < values.length; n++) {
                if (values[n] == null) return;
                total = total.add(values[n].multiply(BigDecimal.valueOf(WEIGHTS[n], 1)));
            }
            reviews[index] = total.setScale(2, RoundingMode.DOWN);
            if (total.compareTo(TARGET) < 0) fail("REVIEW_SCORE");
        }

        private void team(Team t) {
            digest(t.proof(), "TEAM_PROOF", true);
            if (t.completed() == null || t.explainsPlace() == null
                    || t.nextDay() == null || t.lost() == null) missing("TEAM_FIELDS");
            if (Boolean.TRUE.equals(t.lost())) {
                attrition = true;
                if (Boolean.TRUE.equals(t.nextDay())) invalid("LOST_NEXT_DAY");
            }

            String slot = t.slot();
            boolean known = !blank(slot) && SLOT.matcher(slot).matches();
            if (blank(slot)) missing("SLOT");
            else if (!known) invalid("SLOT");
            boolean solo = known && Integer.parseInt(slot.substring(4)) <= 6;
            int count = known ? (solo ? 1 : 2)
                    : t.players() != null && t.players().size() == 2 ? 2 : 1;
            read(t.players(), count, UUID.class, "PLAYERS", (n, id) -> {
                if (id.version() != 4 || id.variant() != 2) invalid("PLAYER_UUID");
                if (!players.add(id)) invalid("DUPLICATE_PLAYER");
            });
            if (!known) return;
            if (solo && t.explainsPartner() != null) invalid("SOLO_PARTNER");
            if (!solo && t.explainsPartner() == null) missing("PARTNER");
            if (!slots.add(slot)) {
                invalid("DUPLICATE_SLOT");
                return;
            }
            int[] m = misses[slot.charAt(1) - '1'];
            if (Boolean.FALSE.equals(t.completed())) m[0]++;
            if (Boolean.FALSE.equals(t.explainsPlace())) m[1]++;
            if (!solo && Boolean.FALSE.equals(t.explainsPartner())) m[2]++;
            if (Boolean.FALSE.equals(t.nextDay())) m[3]++;
        }

        private void rounds() {
            // 仅统计明确失败项。缺失项不计作成功，也不计作失败。
            for (int[] m : misses) {
                if (m[0] > 2) fail("COMPLETION");
                if (m[1] > 3) fail("PLACE");
                if (m[2] > 1) fail("PARTNER");
                if (m[3] > 4) fail("NEXT_DAY");
            }
        }

        private boolean decimal(BigDecimal value) {
            if (value == null) {
                missing("INSTRUMENT_VALUE");
                return false;
            }
            if (value.scale() < -DECIMAL_LIMIT || value.scale() > DECIMAL_LIMIT
                    || value.precision() > DECIMAL_LIMIT) {
                invalid("DECIMAL");
                return false;
            }
            return true;
        }

        private void instrument(Instrument i) {
            digest(i.proof(), "INSTRUMENT_PROOF", true);
            digest(i.protocolDigest(), "PROTOCOL_DIGEST", true);
            int index = "PXI".equals(i.name()) ? 0 : "GUESS-18".equals(i.name()) ? 1 : -1;
            if (blank(i.name())) missing("INSTRUMENT_NAME");
            else if (index < 0) invalid("INSTRUMENT_NAME");
            else if (!instruments.add(i.name())) {
                invalid("DUPLICATE_INSTRUMENT");
                index = -1;
            }
            if (i.minimumSample() <= 0 || i.actualSample() < 0) invalid("SAMPLE");
            else if (i.actualSample() < i.minimumSample()) {
                pending = true;
                reasons.add("INSUFFICIENT_SAMPLE");
            }

            BigDecimal min = i.minimum(), max = i.maximum(), result = i.result();
            boolean lo = decimal(min), hi = decimal(max), has = decimal(result);
            if ((lo && hi && min.compareTo(max) >= 0)
                    || (lo && has && result.compareTo(min) < 0)
                    || (hi && has && result.compareTo(max) > 0)) {
                invalid("INSTRUMENT_RANGE");
                return;
            }
            if (!lo || !hi || !has || index < 0) return;
            BigDecimal numerator = result.subtract(min).multiply(HUNDRED);
            BigDecimal range = max.subtract(min);
            if (numerator.compareTo(range.multiply(TARGET)) < 0)
                fail("INSTRUMENT_SCORE");
            surveys[index] = numerator.divide(range, 2, RoundingMode.DOWN);
        }

        // 保留原始评委顺序及 PXI、GUESS-18 固定位置，缺值用 null，绝不插补。
        private static List<BigDecimal> scores(BigDecimal[] values) {
            if (values[0] == null && values[1] == null) return List.of();
            return Collections.unmodifiableList(Arrays.asList(values.clone()));
        }

        private Report report() {
            String status = invalid ? "INVALID" : attrition ? "PENDING" : failed ? "FAIL" : pending ? "PENDING" : "PASS";
            return new Report(status, List.copyOf(reasons), scores(reviews), scores(surveys));
        }
    }
}
