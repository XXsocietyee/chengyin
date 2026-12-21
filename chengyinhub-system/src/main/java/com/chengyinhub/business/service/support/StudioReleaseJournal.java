package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper.Measure;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * TEST-only. Redis owns the live board. SQL owns anonymous counts. A single CAS records the
 * board and its latest cumulative accounting facts, so a rolled-back SQL commit is repairable
 * even after this team replaces the room. No story, answer, team, user or signal in the journal.
 */
final class StudioReleaseJournal {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int REPAIR_BATCH = 4;
    private static final int QUEUE_LIMIT = 64; // hard bound enforced by WRITE before HSET
    private static final DefaultRedisScript<Long> WRITE = new DefaultRedisScript<>("""
        local current = redis.call('GET', KEYS[1])
        if (not current and ARGV[1] ~= '') or (current and current ~= ARGV[1]) then return 0 end
        local opening = ARGV[5] == '1'
        local ttl = 7200000
        if opening then
            if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
        else
            ttl = redis.call('PTTL', KEYS[1])
            if ttl <= 0 then return 0 end
        end
        if redis.call('HLEN', KEYS[2]) >= 64 and redis.call('HEXISTS', KEYS[2], ARGV[3]) == 0 then return -1 end
        redis.call('HSET', KEYS[2], ARGV[3], ARGV[4])
        redis.call('EXPIRE', KEYS[2], 604800)
        if opening then redis.call('SET', KEYS[3], '1', 'EX', 86400) end
        redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
        return 1
        """, Long.class);
    private static final DefaultRedisScript<Long> ACK = new DefaultRedisScript<>("""
        if redis.call('HGET', KEYS[1], ARGV[1]) ~= ARGV[2] then return 0 end
        return redis.call('HDEL', KEYS[1], ARGV[1])
        """, Long.class);

    private final StringRedisTemplate redis;
    private final StudioReleaseRunMapper runs;

    StudioReleaseJournal(StringRedisTemplate redis, StudioReleaseRunMapper runs) {
        this.redis = redis;
        this.runs = runs;
    }

    static String launchKey(String board, String request) {
        return "studio:launch:v1:" + CanonicalDigest.sha256Hex(board + ":" + request);
    }

    private static String key(String release) { return "studio:pending:v1:" + release; }

    record Proof(String release, String room, String digest, long opened, long completed,
                 List<Integer> passed, int current, List<Measure> measures) {
        Proof(String release, String room, String digest, long opened, long completed,
              List<Integer> passed, int current) {
            this(release, room, digest, opened, completed, passed, current, List.of());
        }
    }

    // Replay only committed choices. This does not read or advance the accounting clock.
    static List<Integer> passed(JsonNode room) {
        var scenes = room.path("story").path("scenes");
        int index = room.path("index").asInt();
        var passed = new ArrayList<Integer>();
        // Legacy boards store a single choice. New boards retain one choice per completed fork.
        var history = room.path("forkChoices");
        boolean legacy = history.isMissingNode();
        if (!legacy && (!history.isArray() || history.size() > 4)) throw conflict();
        int cursor = 0;
        String selected = legacy ? room.path("route").asText("both") : "both";
        for (int i = 0; i < index; i++) {
            var scene = scenes.path(i);
            String route = scene.path("route").asText();
            if ("both".equals(route) || route.equals(selected)) passed.add(i + 1);
            if ("fork".equals(scene.path("game").asText())) {
                if (legacy && cursor != 0) throw conflict();
                if (!legacy) selected = history.path(cursor).asText();
                if (!"first".equals(selected) && !"second".equals(selected)) throw conflict();
                cursor++;
            }
        }
        if (!legacy && (cursor != history.size() || !selected.equals(room.path("route").asText()))) throw conflict();
        return List.copyOf(passed);
    }

    static Proof proof(ObjectNode room) {
        var passed = passed(room);
        int index = room.path("index").asInt();
        long now = System.currentTimeMillis();
        boolean finished = index == room.path("story").path("scenes").size();
        return new Proof(room.path("release").asText(), room.path("roomId").asText(), room.path("digest").asText(),
                room.path("openedAt").asLong(now), finished ? now : 0, passed, finished ? 0 : index + 1,
                StudioJourneyFacts.facts(room, passed, finished ? 0 : index + 1));
    }

    void write(String board, String old, ObjectNode room, boolean opening) {
        if (opening) StudioJourneyFacts.begin(room);
        persist(board, old, room, opening, false);
    }

    void rejected(String board, String old, ObjectNode original, String request, String digest, String answer) {
        // The caller must still throw 422. This Redis CAS survives the SQL rollback and is
        // intentionally NOT acknowledged until a subsequent state, answer or owner read repairs it.
        if (StudioJourneyFacts.wrong(original, request, digest, answer))
            persist(board, old, original, false, true);
    }

    private void persist(String board, String old, ObjectNode room, boolean opening, boolean rejected) {
        Proof p = proof(room);
        if (!StudioJourneyFacts.valid(p.measures(), p.passed(), p.current())) throw conflict();
        if (!rejected && !p.measures().isEmpty()) {
            // Only the newly passed and newly entered stages can change on the normal path.
            int first = Math.max(0, p.passed().size() - 1);
            runs.measures(p.room(), p.measures().subList(first, p.measures().size()));
        }
        String facts = JSON.valueToTree(p).toString();
        String marker = launchKey(board, room.path("start").asText());
        Long result = redis.execute(WRITE, List.of(board, key(p.release()), marker), old == null ? "" : old,
                room.toString(), p.room(), facts, opening ? "1" : "0");
        if (Long.valueOf(-1).equals(result)) throw new ServiceException("该版本待核对记录已满，请稍后重试", 503);
        if (!Long.valueOf(1).equals(result)) throw conflict();
        if (!rejected) acknowledge(p, facts);
    }

    void recoverRoom(ObjectNode room) {
        String release = room.path("release").asText(), id = room.path("roomId").asText();
        String facts = redis.<String, String>opsForHash().get(key(release), id);
        if (facts != null) restore(release, id, facts);
        else if (!room.has("openedAt")) {
            // A pre-journal room can still heal a missing SQL commit while its original board
            // is live. Existing DB times are preserved. A missing run uses the recovery time.
            restore(release, id, JSON.valueToTree(proof(room)).toString());
        }
    }

    // Called only after an owner-scoped version lookup. Hash size is bounded at write time.
    boolean recoverVersion(String release) {
        Map<String, String> pending = pending(release);
        int count = 0;
        for (var entry : pending.entrySet()) {
            if (count == REPAIR_BATCH) break;
            restore(release, entry.getKey(), entry.getValue());
            count++;
        }
        return count > 0;
    }

    // Unlike the ordinary owner read (four repairs), sealing must account for every outstanding
    // proof in the version's bounded hash. Deterministic order avoids competing lock orders.
    void settleForSeal(String release) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) throw unsettled();
        Map<String, String> start = pending(release);
        start.forEach((room, facts) -> restore(release, room, facts));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void beforeCommit(boolean readOnly) {
                // A concurrent ACK may remove an old proof. New or changed facts require a fresh
                // transaction, rolling back both the sealed payload and this transaction's repairs.
                if (readOnly || !start.entrySet().containsAll(pending(release).entrySet())) throw unsettled();
            }
        });
    }

    private Map<String, String> pending(String release) {
        var rows = redis.<String, String>opsForHash().entries(key(release));
        if (rows.size() > QUEUE_LIMIT) throw unsettled();
        return new java.util.TreeMap<>(rows);
    }

    private static ServiceException unsettled() {
        return new ServiceException("该版本仍在核对场次，请刷新周报", 409);
    }

    private void restore(String release, String room, String facts) {
        Proof p;
        try {
            p = JSON.readValue(facts, Proof.class);
        } catch (IOException invalid) {
            throw conflict();
        }
        if (p == null || !release.equals(p.release()) || !room.equals(p.room()) || p.digest() == null
                || !p.digest().matches("[a-f0-9]{64}") || p.opened() <= 0 || p.current() < 0 || p.current() > 128
                || p.passed() == null || p.passed().size() > 128
                || (p.current() == 0 ? p.completed() < p.opened() || p.passed().isEmpty() : p.completed() != 0))
            throw conflict();
        int previous = 0;
        for (Integer scene : p.passed()) {
            if (scene == null || scene <= previous || scene > 128 || (p.current() > 0 && scene >= p.current()))
                throw conflict();
            previous = scene;
        }
        if (!StudioJourneyFacts.valid(p.measures(), p.passed(), p.current())) throw conflict();
        // Only this internal Redis receipt can restore a run after delisting. A normal
        // launch always requires a locked, currently listed and digest-checked version.
        runs.restore(release, room, p.digest(), p.opened());
        bind(release, room, p.digest());
        if (!p.passed().isEmpty()) runs.passed(room, p.passed());
        if (p.current() > 0) runs.stage(room, p.current(), false);
        else runs.completeAt(release, room, p.completed());
        if (p.measures() != null && !p.measures().isEmpty()) runs.measures(room, p.measures());
        acknowledge(p, facts);
    }

    void bind(String release, String room, String digest) {
        if (!release.equals(runs.lockedRelease(room, digest))) throw conflict();
    }

    private void acknowledge(Proof p, String facts) {
        // Completion may race the next Redis revision. Never acknowledge a newer receipt.
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                try {
                    redis.execute(ACK, List.of(key(p.release())), p.room(), facts);
                } catch (DataAccessException unavailable) {
                    // SQL is already committed. A subsequent request can safely apply the same facts.
                }
            }
        });
    }

    private static ServiceException conflict() { return new ServiceException("试局记录已变化，请刷新", 409); }
}
