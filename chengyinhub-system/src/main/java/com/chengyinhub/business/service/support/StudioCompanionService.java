package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Private, opt-in pair within one TEST rehearsal. Never modifies friends, roles or scores. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioCompanionService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long WINDOW = 120_000;
    private static final int NONE = 0, MUTUAL = -1, CLOSED = -2; // positive = offering seat
    private final StudioChannelService rooms;
    private final StringRedisTemplate redis;
    private final Clock clock;

    @Autowired
    public StudioCompanionService(StudioChannelService rooms, StringRedisTemplate redis) {
        this(rooms, redis, Clock.systemUTC());
    }
    StudioCompanionService(StudioChannelService rooms, StringRedisTemplate redis, Clock clock) {
        this.rooms = rooms;
        this.redis = redis;
        this.clock = clock;
    }

    record Actor(String key, int mine, String peerRole, String scope, int lowMute, int highMute) {}
    public enum Feature { AGAIN, ROLE, AREA }
    public enum Action { OFFER, ACCEPT, DECLINE, WITHDRAW, MARK }
    public enum Status { NONE, SENT, RECEIVED, MUTUAL, CLOSED }
    public record Cell(Integer row, Integer column) {
        boolean valid() {
            if (row == null || column == null || row < -16000 || row >= 16000 || column < 0) return false;
            int count = (int) Math.floor(72000 * Math.cos(Math.toRadians((row + 0.5) / 200)));
            return column < count;
        }
    }
    public record Command(Long teamId, UUID roomId, Integer slot, String scope, Integer expectedRevision,
                          Feature feature, Action action, Cell cell) {}
    public record View(long teamId, UUID roomId, int mySlot, int slot, String scope, int revision,
                       Status again, Status role, Status area, String peerRole, int secondsLeft,
                       Cell myArea, Cell peerArea) {}

    private record Marks(Cell low, Cell high) {}
    private record Pair(int revision, int again, int role, int area, long until) {
        int status(Feature feature) {
            return switch (feature) { case AGAIN -> again; case ROLE -> role; case AREA -> area; };
        }
        Pair change(Feature feature, int value, long now) {
            return new Pair(revision + 1, feature == Feature.AGAIN ? value : again,
                    feature == Feature.ROLE ? value : role, feature == Feature.AREA ? value : area,
                    feature != Feature.AREA ? until : (value == MUTUAL || value > 0 ? now + WINDOW : 0));
        }
    }

    // Validate the live room, both mute revisions and the exact pair snapshot in the same Redis turn.
    // A point has its own TTL. A second marker cannot extend the shared deadline or the room TTL.
    private static final DefaultRedisScript<Long> COMMIT = new DefaultRedisScript<>("""
        local room = redis.call('GET', KEYS[1])
        local ttl = redis.call('PTTL', KEYS[1])
        if not room or ttl < 1000 then return -1 end
        local data = cjson.decode(room)
        if data.roomId ~= ARGV[1] then return -1 end
        local mutes = data.mutes or {}
        local a, b = mutes[ARGV[2]] or {}, mutes[ARGV[3]] or {}
        if (a.revision or 0) ~= tonumber(ARGV[4]) or (b.revision or 0) ~= tonumber(ARGV[5])
            or (a.slots or {})[ARGV[3]] or (b.slots or {})[ARGV[2]] then return -1 end
        if (redis.call('GET', KEYS[2]) or '') ~= ARGV[6]
            or (redis.call('GET', KEYS[3]) or '') ~= ARGV[7] then return 0 end
        if ARGV[8] ~= '' then
            if ARGV[9] == 'clear' then redis.call('DEL', KEYS[3])
            elseif ARGV[9] ~= '' then
                local t = redis.call('TIME')
                local remaining = tonumber(ARGV[10]) - t[1]*1000 - math.floor(t[2]/1000)
                if remaining < 1000 or remaining > 120000 then return 0 end
                redis.call('SET', KEYS[3], ARGV[9], 'PX', math.min(remaining, ttl))
            end
            redis.call('SET', KEYS[2], ARGV[8], 'PX', ttl)
        end
        return ttl
        """, Long.class);

    @Transactional(rollbackFor = Exception.class)
    public View state(Long member, Long teamId, UUID roomId, Integer slot) {
        return exchange(member, teamId, roomId, slot, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public View act(Long member, Command input) {
        if (input == null || input.action() == null || input.feature() == null
                || input.expectedRevision() == null || input.expectedRevision() < 0 || input.scope() == null
                || (input.action() == Action.MARK) != (input.cell() != null)
                || (input.cell() != null && (input.feature() != Feature.AREA || !input.cell().valid())))
            throw new ServiceException("搭档操作无效", 400);
        return exchange(member, input.teamId(), input.roomId(), input.slot(), input);
    }

    private View exchange(Long member, Long teamId, UUID roomId, Integer slot, Command command) {
        Actor actor = rooms.companionActor(member, teamId, roomId, slot);
        int mine = actor.mine(), low = Math.min(mine, slot), high = Math.max(mine, slot);
        String key = "studio:companion:v1:" + roomId + ":" + actor.scope();
        String prior = redis.opsForValue().get(key), rawMarks = redis.opsForValue().get(key + ":area");
        long now = clock.millis();
        Pair pair = prior == null ? new Pair(0, NONE, NONE, NONE, 0) : read(prior, Pair.class);
        if (pair.until() > 0 && pair.until() <= now)
            pair = new Pair(pair.revision(), pair.again(), pair.role(), NONE, 0);
        Marks marks = pair.area() == MUTUAL && rawMarks != null ? read(rawMarks, Marks.class) : new Marks(null, null);
        String edit = "";
        if (command != null) {
            if (!actor.scope().equals(command.scope()) || command.expectedRevision() != pair.revision()) throw conflict();
            Feature feature = command.feature();
            int current = pair.status(feature);
            int next = switch (command.action()) {
                case OFFER -> {
                    if (current != NONE) throw conflict();
                    yield mine;
                }
                case ACCEPT -> {
                    if (current != slot) throw conflict();
                    yield MUTUAL;
                }
                case DECLINE -> {
                    if (current != slot) throw conflict();
                    yield CLOSED;
                }
                case WITHDRAW -> {
                    if (current != MUTUAL && current != mine) throw conflict();
                    yield CLOSED;
                }
                case MARK -> {
                    if (current != MUTUAL || pair.until() - now < 1000) throw conflict();
                    if ((mine == low ? marks.low() : marks.high()) != null) throw conflict();
                    marks = mine == low ? new Marks(command.cell(), marks.high()) : new Marks(marks.low(), command.cell());
                    edit = write(marks);
                    yield MUTUAL;
                }
            };
            if (command.action() == Action.MARK) {
                pair = new Pair(pair.revision() + 1, pair.again(), pair.role(), pair.area(), pair.until());
            } else {
                pair = pair.change(feature, next, now);
                if (feature == Feature.AREA) {
                    edit = "clear";
                    marks = new Marks(null, null);
                }
            }
        }
        Long ttl = redis.execute(COMMIT, List.of(actor.key(), key, key + ":area"), roomId.toString(),
                String.valueOf(low), String.valueOf(high), String.valueOf(actor.lowMute()), String.valueOf(actor.highMute()),
                prior == null ? "" : prior, rawMarks == null ? "" : rawMarks, command == null ? "" : write(pair),
                edit, String.valueOf(pair.until()));
        if (ttl == null || ttl < 1000) throw conflict();
        int remaining = (int) Math.max(0, Math.min(ttl, pair.until() - clock.millis()) / 1000);
        if (remaining == 0 && (pair.area() > 0 || pair.area() == MUTUAL)) throw conflict();
        return new View(teamId, roomId, mine, slot, actor.scope(), pair.revision(), status(pair.again(), mine, slot),
                status(pair.role(), mine, slot), status(pair.area(), mine, slot),
                pair.role() == MUTUAL ? actor.peerRole() : null, remaining,
                mine == low ? marks.low() : marks.high(), mine == low ? marks.high() : marks.low());
    }

    private static Status status(int value, int mine, int peer) {
        if (value == mine) return Status.SENT;
        if (value == peer) return Status.RECEIVED;
        return switch (value) {
            case NONE -> Status.NONE;
            case MUTUAL -> Status.MUTUAL;
            case CLOSED -> Status.CLOSED;
            default -> throw conflict();
        };
    }
    private static <T> T read(String value, Class<T> type) {
        try { return JSON.readValue(value, type); }
        catch (JsonProcessingException ex) { throw conflict(); }
    }
    private static String write(Object value) {
        try { return JSON.writeValueAsString(value); }
        catch (JsonProcessingException ex) { throw conflict(); }
    }
    private static ServiceException conflict() { return new ServiceException("搭档状态已变化，请刷新", 409); }
}
