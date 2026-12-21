package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** One opt-in private summary, never a room action, a location proof or an entitlement. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioMemoryService {
    public record Read(Long teamId, UUID roomId, Integer revision) {}
    public record Save(Long teamId, UUID roomId, Integer revision, UUID expectedVersion, Boolean consent) {}
    public record Clear(UUID expectedVersion) {}
    public record State(UUID version, Long expiresAt, List<String> facts, List<String> available, List<String> effects) {}

    private record Snapshot(UUID version, Long expiresAt, String origin, List<String> facts) {}
    private record Context(String origin, List<String> available, String current) {}
    private static final List<String> KINDS = List.of("COOP", "FORK", "ARCHIVE");
    private static final ObjectMapper JSON = new ObjectMapper();

    // A missing/cleared entry gets a random, empty version. A delayed write can never
    // recreate an expired key. Neither a read nor a stale retry extends the deadline.
    private static final DefaultRedisScript<String> SNAPSHOT = new DefaultRedisScript<>("""
        local old = redis.call('GET', KEYS[1])
        local ttl = 86400000
        if old then
            local remaining = redis.call('PTTL', KEYS[1])
            if remaining <= 0 or remaining > ttl then old = nil end
        end
        if ARGV[1] == '' then
            if old then return old end
        elseif not old or cjson.decode(old).version ~= ARGV[1] then
            return ''
        end
        local next = cjson.decode(ARGV[2])
        if next.origin then
            local t = redis.call('TIME')
            next.expiresAt = t[1] * 1000 + math.floor(t[2] / 1000) + ttl
        end
        local value = cjson.encode(next)
        redis.call('SET', KEYS[1], value, 'PX', ttl)
        return value
        """, String.class);

    private final PlayTeamMapper teams;
    private final StudioChannelService games;
    private final StudioReleaseRunMapper runs;
    private final StringRedisTemplate redis;

    public StudioMemoryService(PlayTeamMapper teams, StudioChannelService games,
                               StudioReleaseRunMapper runs, StringRedisTemplate redis) {
        this.teams = teams;
        this.games = games;
        this.runs = runs;
        this.redis = redis;
    }

    @Transactional(rollbackFor = Exception.class)
    public State read(Long member, Read input) {
        requireMember(member);
        if (input == null) throw invalid();
        Context context = input.teamId() == null && input.roomId() == null && input.revision() == null
                ? null : context(member, input);
        return snapshot(member, null, context);
    }

    @Transactional(rollbackFor = Exception.class)
    public State remember(Long member, Save input) {
        requireMember(member);
        if (input == null || input.expectedVersion() == null || !Boolean.TRUE.equals(input.consent())) throw invalid();
        var context = context(member, new Read(input.teamId(), input.roomId(), input.revision()));
        if (context.available().isEmpty()) throw conflict();
        return snapshot(member, input.expectedVersion(), context);
    }

    public State clear(Long member, Clear input) {
        requireMember(member);
        if (input == null || input.expectedVersion() == null) throw invalid();
        return snapshot(member, input.expectedVersion(), null);
    }

    private record Verified(StudioChannelService.View room, List<StudioReleaseRunMapper.MemoryStage> passed) {}

    // Called within the caller's team transaction. Verifies a contribution without reading or saving memory.
    StudioChannelService.View requireContribution(long member, Read input) {
        requireMember(member);
        var verified = verify(member, input);
        var room = verified.room();
        var recap = room.recap();
        if (!room.finished() || recap == null || recap.stages() < 1 || recap.stages() != verified.passed().size()
                || recap.partners().size() != verified.passed().stream().filter(s -> "partners".equals(s.game())).count()
                || recap.decisions().size() != verified.passed().stream().filter(s -> "fork".equals(s.game())).count())
            throw new ServiceException("仅已核对本人参与的公开完局可使用", 409);
        return room;
    }

    private Verified verify(long member, Read input) {
        if (input == null || input.teamId() == null || input.teamId() <= 0 || input.roomId() == null
                || input.revision() == null || input.revision() < 0) throw invalid();
        if (teams.selectPlayTeamByIdForUpdate(input.teamId()) == null) throw new ServiceException("试局不可用", 404);
        // state rechecks channel access, immutable seats and signing, and repairs a pending run journal.
        var room = games.state(member, input.teamId());
        var ref = room.publication();
        if (ref == null || room.releaseId() == null || room.stationPack() == null
                || !input.roomId().toString().equals(room.roomId()) || input.revision() != room.revision()) throw conflict();
        String release = runs.publishedRelease(room.roomId(), ref.workId(), ref.revision(), room.releaseId());
        if (release == null) throw conflict();

        if (!room.finished()) return new Verified(room, List.of());
        // lastAnswerRequestId is populated only by an accepted answer from this member.
        // It proves participation, not that this player made any particular team choice.
        String answer = room.lastAnswerRequestId();
        if (answer == null || !answer.matches("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"))
            return new Verified(room, List.of());
        return new Verified(room, runs.completedStages(release, room.roomId()));
    }

    private Context context(long member, Read input) {
        var verified = verify(member, input);
        var room = verified.room();
        String origin = CanonicalDigest.sha256Hex(member + ":" + room.publication().workId());
        if (!room.finished()) return new Context(origin, List.of(), kind(room.game(), room.field()));
        var passed = verified.passed();
        var available = KINDS.stream().filter(k -> passed.stream()
                .anyMatch(stage -> k.equals(kind(stage.game(), stage.field())))).toList();
        return new Context(origin, available, null);
    }

    private static String kind(String game, String field) {
        if ("partners".equals(game)) return "COOP";
        if ("fork".equals(game)) return "FORK";
        return "field".equals(game) && "site".equals(field) ? "ARCHIVE" : null;
    }

    static String key(long member) {
        return "studio:memory:v1:" + CanonicalDigest.sha256Hex(Long.toString(member));
    }

    private State snapshot(long member, UUID expected, Context context) {
        var next = JSON.createObjectNode().put("version", UUID.randomUUID().toString());
        if (expected != null && context != null) {
            next.put("origin", context.origin());
            next.set("facts", JSON.valueToTree(context.available()));
        }
        String value = redis.execute(SNAPSHOT, List.of(key(member)), expected == null ? "" : expected.toString(), next.toString());
        if ("".equals(value)) throw conflict();
        if (value == null) throw unavailable();
        Snapshot stored;
        try {
            stored = JSON.readValue(value, Snapshot.class);
        } catch (JsonProcessingException invalid) {
            throw unavailable();
        }
        if (stored == null || stored.version() == null) throw unavailable();
        var facts = stored.facts() == null ? List.<String>of() : stored.facts();
        if (facts.isEmpty() != (stored.expiresAt() == null) || facts.isEmpty() != (stored.origin() == null)
                || (stored.origin() != null && !stored.origin().matches("[0-9a-f]{64}"))
                || !facts.equals(KINDS.stream().filter(facts::contains).toList())) throw unavailable();
        var effects = context != null && context.current() != null && !context.origin().equals(stored.origin())
                && facts.contains(context.current()) ? List.of(context.current()) : List.<String>of();
        return new State(stored.version(), stored.expiresAt(), facts,
                context == null ? List.of() : context.available(), effects);
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException invalid() { return new ServiceException("请核对城市记忆操作", 400); }
    private static ServiceException conflict() { return new ServiceException("试局或记忆已变化，请刷新", 409); }
    private static ServiceException unavailable() { return new ServiceException("暂时无法读取城市记忆", 503); }
}
