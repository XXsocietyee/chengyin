package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper.Rehearsal;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** An immutable story per team rehearsal. No live scores, location proofs or entitlements. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioChannelService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Duration TTL = Duration.ofHours(2);
    private static final Set<String> KINDS = Set.of("thanks", "help", "hint", "ready");
    private static final int SIGNALS_PER_PLAYER = 48;
    private static final int VISIBLE_SIGNALS = 24;
    private static final Pattern UNSAFE_RECAP_TEXT = Pattern.compile(
            "[\\p{Cc}\\x{061c}\\x{200e}\\x{200f}\\x{2028}-\\x{202e}\\x{2066}-\\x{2069}]");
    // Starts share a 24h request namespace with signed releases. Only a new room gets a fresh lease.
    private static final DefaultRedisScript<Long> OPEN_TRIAL = new DefaultRedisScript<>("""
        local current = redis.call('GET', KEYS[1])
        if (not current and ARGV[1] ~= '') or (current and current ~= ARGV[1]) then return 0 end
        if current and redis.call('PTTL', KEYS[1]) <= 0 then return 0 end
        if not redis.call('SET', KEYS[2], '1', 'NX', 'EX', 86400) then return 0 end
        redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
        return 1
        """, Long.class);
    private static final DefaultRedisScript<Long> CHANGE = new DefaultRedisScript<>("""
        local current = redis.call('GET', KEYS[1])
        if not current or current ~= ARGV[1] then return 0 end
        local ttl = redis.call('PTTL', KEYS[1])
        if ttl <= 0 then return 0 end
        redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
        return 1
        """, Long.class);
    private final StudioPreviewService previews;
    private final PlayTeamMapper teams;
    private final IImService channels;
    private final StringRedisTemplate redis;
    private final StudioReleaseRunMapper runs;
    private final StudioReleaseJournal journal;
    private final StudioSiteBindingService sites;
    private StudioStationCompiler compiler;

    @org.springframework.beans.factory.annotation.Value("${chengyin.studio.signing-key-file:}")
    void configureSigner(String file) {
        if (!file.isBlank()) compiler = StudioStationCompiler.load(file);
    }

    public StudioChannelService(StudioPreviewService previews, PlayTeamMapper teams,
                                IImService channels, StringRedisTemplate redis, StudioReleaseRunMapper runs,
                                StudioSiteBindingService sites) {
        this.sites = sites;
        this.runs = runs;
        this.journal = new StudioReleaseJournal(redis, runs);
        this.previews = previews;
        this.teams = teams;
        this.channels = channels;
        this.redis = redis;
    }

    public record Answer(Long teamId, UUID roomId, Integer revision, UUID requestId, String answer) {}
    public record Signal(Long teamId, UUID roomId, Integer revision, UUID requestId, Integer toSlot, String kind,
                         @JsonInclude(JsonInclude.Include.NON_NULL)
                         @JsonDeserialize(using = OptionNumber.class) Integer option) {
        public Signal(Long teamId, UUID roomId, Integer revision, UUID requestId, Integer toSlot, String kind) {
            this(teamId, roomId, revision, requestId, toSlot, kind, null);
        }
    }

    // Do not let default scalar coercion turn a string, empty input or a fractional number into a vote.
    public static final class OptionNumber extends JsonDeserializer<Integer> {
        @Override public Integer deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) throw JsonMappingException.from(parser, "互动选项须为整数");
            return parser.getIntValue();
        }
    }
    public record Mute(Long teamId, UUID roomId, Integer slot, Boolean muted, Integer expectedRevision, UUID requestId) {}
    record SignalEvidence(long sender, String kind, int scene, long sentAt) {}
    public record Peer(int slot, String role) {}
    public record Interaction(String id, int fromSlot, int toSlot, String kind, int scene,
                              @JsonInclude(JsonInclude.Include.NON_NULL) Integer option) {}
    record PublicEdition(String workId, int revision, String editionId, long topicId, long activityId, List<Long> nodes) {}
    public record Reference(String workId, int revision, long topicId, long activityId, Long nodeId) {}
    public record Decision(int scene, String route, String text) {}
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Recap(int stages, List<Integer> partners, List<Decision> decisions) {}
    public record View(String roomId, int revision, int scene, String game, String prompt, List<String> options,
                       String clue, boolean waiting, boolean finished, String feedback, String field,
                       String directorA, String directorB, int mySlot, List<Peer> peers,
                       List<Interaction> signals, int remainingSignals, String releaseId,
                       StudioStationCompiler.Pack stationPack, List<Integer> mutedSlots, int muteRevision,
                       StudioSiteBindingService.PublicVisit visit, String lastAnswerRequestId,
                       StudioKitRules.Board kit, Reference publication, String style, String hint, String lastRoute,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Recap recap,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Boolean discussionEnabled,
                       // chein.studio/3 only. Absent for every scene without display fields, so /1, /2 and plain /3 views are unchanged.
                       @JsonInclude(JsonInclude.Include.NON_NULL) JsonNode display,
                       @JsonInclude(JsonInclude.Include.NON_NULL) JsonNode feedbackDisplay) {}

    private static ServiceException unavailable() { return new ServiceException("频道试局不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("试局状态已变化，请刷新", 409); }
    private static String key(long team) { return "studio:trial:v1:" + team; }

    private PlayTeam requireAccess(Long member, Long teamId, boolean lock) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        if (teamId == null || teamId <= 0) throw unavailable();
        PlayTeam team = lock ? teams.selectPlayTeamByIdForUpdate(teamId) : teams.selectPlayTeamById(teamId);
        if (team == null || !teamId.equals(team.getId()) || team.getLeaderMemberId() == null
                || (StudioCrewService.isCrew(team) && !StudioCrewService.live(team))
                || team.getStatus() == null || team.getStatus() < PlayTeam.STATUS_RECRUITING
                || team.getStatus() > PlayTeam.STATUS_STARTED
                || !Boolean.TRUE.equals(channels.readTeamChannel(member, teamId).get("exists"))) throw unavailable();
        return team;
    }

    @Transactional(rollbackFor = Exception.class)
    public View start(Long member, Long teamId, UUID requestId, byte[] bytes) {
        return startRelease(member, teamId, requestId, bytes, null, null);
    }

    boolean signingEnabled() { return compiler != null; }

    String signingProof() { return compiler == null ? "unsigned" : compiler.signingProof; }

    // A public edition must never give the reader the private submission/invite identifier.
    static String playerRelease(JsonNode room) {
        return room.has("publicEdition") ? room.at("/publicEdition/editionId").textValue() : room.path("release").textValue();
    }

    static Reference reference(JsonNode room) {
        if (!room.has("publicEdition")) return null;
        var p = room.path("publicEdition");
        int index = room.path("index").asInt();
        var nodes = p.path("nodes");
        if (nodes.size() != room.at("/story/scenes").size() || index < 0 || index > nodes.size()) throw conflict();
        return new Reference(p.path("workId").asText(), p.path("revision").asInt(), p.path("topicId").asLong(),
                p.path("activityId").asLong(), index == nodes.size() ? null : nodes.path(index).longValue());
    }

    View resumePublic(Long member, Long teamId, UUID request, UUID workId, int revision) {
        PlayTeam team = requireAccess(member, teamId, false);
        if (!member.equals(team.getLeaderMemberId())) throw unavailable();
        String raw = redis.opsForValue().get(key(teamId));
        if (raw == null) return null;
        ObjectNode room = read(raw);
        if (!request.toString().equals(room.path("start").asText())) return null;
        var ref = reference(room);
        if (ref == null || !workId.toString().equals(ref.workId()) || revision != ref.revision()) throw conflict();
        verifyRoster(member, room, team);
        if (canOpenReplacement(room, team, activePlayers(teamId))) throw unavailable();
        journal.recoverRoom(room);
        return project(room, member);
    }

    View startPublic(Long member, Long teamId, UUID requestId, byte[] bytes, UUID release, PublicEdition edition) {
        if (release == null || edition == null || compiler == null) throw unavailable();
        return open(member, teamId, requestId, bytes, release, null, edition);
    }

    // The release path is called from StudioReleaseService under the locked publication row.
    View startRelease(Long member, Long teamId, UUID requestId, byte[] bytes, UUID release, UUID invite) {
        return open(member, teamId, requestId, bytes, release, invite, null);
    }

    private View open(Long member, Long teamId, UUID requestId, byte[] bytes, UUID release, UUID invite,
                      PublicEdition edition) {
        String source = release == null ? "" : release.toString();
        if (requestId == null || !previews.inspect(bytes).playable()) throw new ServiceException("请先检查剧本", 400);
        PlayTeam team = requireAccess(member, teamId, true);
        if (!member.equals(team.getLeaderMemberId())) throw unavailable();
        List<Long> players = activePlayers(teamId);
        if (!players.contains(member)) throw unavailable();
        String key = key(teamId);
        JsonNode story = parse(bytes).path("story");
        String old = redis.opsForValue().get(key);
        ObjectNode room = JSON.createObjectNode();
        ObjectNode starts = room.putObject("starts");
        if (old != null) {
            ObjectNode last = read(old);
            boolean replace = canOpenReplacement(last, team, players);
            if (!replace) verifyRoster(member, last, team);
            boolean replay = requestId.toString().equals(last.path("start").asText());
            if (replay) {
                if (replace || (edition != null) != last.has("publicEdition")
                        || (invite != null && !last.has("invite"))
                        || (edition != null && !edition.equals(JSON.convertValue(last.path("publicEdition"), PublicEdition.class)))) throw conflict();
                // A default invite may have moved. Replay the original board, never the new target.
                if (invite != null && last.has("invite")) {
                    if (!invite.toString().equals(last.path("invite").asText())) throw conflict();
                } else if (!story.equals(last.get("story")) || !source.equals(last.path("release").asText("")))
                    throw conflict();
                if (last.has("release")) journal.recoverRoom(last);
                return project(last, member);
            }
            if ((!replace && !finished(last)) || last.path("starts").has(requestId.toString())) throw conflict();
            starts.setAll((ObjectNode)last.path("starts"));
        }
        for (JsonNode stage : story.path("scenes")) {
            if (!"partners".equals(stage.path("game").asText())) continue;
            // A hidden conversation can leave a joined team row but no usable second seat.
            if (!hasChannelPartner(players, member, teamId))
                throw new ServiceException("合作剧本需要一名可进入频道的队友", 409);
            break;
        }
        starts.put(requestId.toString(), true);
        room.put("start", requestId.toString()).put("leader", member).put("team", teamId)
                .put("roomId", UUID.randomUUID().toString()).put("index", 0).put("revision", 0).put("route", "both");
        if (release != null) {
            room.put("release", source);
            if (edition != null) room.set("publicEdition", JSON.valueToTree(edition));
            room.put("openedAt", System.currentTimeMillis());
            if (invite != null) room.put("invite", invite.toString());
            room.put("digest", CanonicalDigest.sha256Hex(new String(bytes, java.nio.charset.StandardCharsets.UTF_8)));
            if (compiler != null) {
                Long approved = runs.approvedId(source, room.path("digest").asText());
                if (approved == null || approved <= 0) throw unavailable();
                room.put("approvedId", approved);
            }
            runs.opened(source, room.path("roomId").asText());
            journal.bind(source, room.path("roomId").asText(), room.path("digest").asText());
            runs.stage(room.path("roomId").asText(), 1, false);
        }
        room.set("story", story);
        room.set("players", JSON.valueToTree(players));
        room.putObject("receipts");
        prepareBoard(room);
        View view = project(room, member);
        if (release != null) {
            journal.write(key, old, room, true);
        } else {
            String marker = StudioReleaseJournal.launchKey(key, requestId.toString());
            Long opened = redis.execute(OPEN_TRIAL, List.of(key, marker),
                    old == null ? "" : old, room.toString(), Long.toString(TTL.toMillis()));
            if (!Long.valueOf(1).equals(opened)) throw conflict();
        }
        return view;
    }

    // A delisted code cannot open a room. A lost response can still be retrieved by
    // the existing captain with this exact request, roster, room and invitation.
    View resumeRelease(Long member, Long teamId, UUID request, UUID release, UUID invite) {
        PlayTeam team = requireAccess(member, teamId, true);
        if (!member.equals(team.getLeaderMemberId())) throw unavailable();
        ObjectNode room = read(redis.opsForValue().get(key(teamId)));
        verifyRoster(member, room, team);
        if (room.has("publicEdition") || !room.has("release") || !request.toString().equals(room.path("start").asText())
                || (invite != null ? !invite.toString().equals(room.path("invite").asText())
                        : release == null || !release.toString().equals(room.path("release").asText()))) throw unavailable();
        List<Long> players = activePlayers(teamId);
        if (!players.contains(member) || canOpenReplacement(room, team, players)) throw unavailable();
        journal.recoverRoom(room);
        return project(room, member);
    }

    boolean recoverVersion(String release) { return journal.recoverVersion(release); }
    void settleForSeal(String release) { journal.settleForSeal(release); }

    @Transactional(rollbackFor = Exception.class)
    public View state(Long member, Long teamId) {
        PlayTeam team = requireAccess(member, teamId, false);
        ObjectNode room = read(redis.opsForValue().get(key(teamId)));
        verifyRoster(member, room, team);
        // The existing client offers the captain a fresh, explicit start on "no accessible room".
        // This read never mutates the old room. A returning original partner can still resume it.
        if (member.equals(team.getLeaderMemberId()) && "partners".equals(stage(room).path("game").asText())
                && canOpenReplacement(room, team, activePlayers(teamId))) throw unavailable();
        if (room.has("release")) journal.recoverRoom(room);
        return project(room, member);
    }

    @Transactional(rollbackFor = Exception.class)
    public View answer(Long member, Answer input) {
        if (input == null || input.roomId() == null || input.requestId() == null || input.revision() == null
                || input.answer() == null || input.answer().length() > 8192) throw new ServiceException("操作格式错误", 400);
        PlayTeam team = requireAccess(member, input.teamId(), true);
        String key = key(input.teamId());
        String old = redis.opsForValue().get(key);
        ObjectNode room = read(old);
        verifyRoster(member, room, team);
        if (!input.roomId().toString().equals(room.path("roomId").asText())) throw conflict();
        String id = member + ":" + input.requestId();
        String digest = CanonicalDigest.sha256Hex(input.revision() + ":" + input.answer());
        ObjectNode receipts = (ObjectNode)room.path("receipts");
        if (receipts.has(id)) {
            if (!digest.equals(receipts.path(id).asText())) throw conflict();
            if (room.has("release")) journal.recoverRoom(room);
            return project(room, member);
        }
        if (input.revision() != room.path("revision").asInt() || finished(room)) throw conflict();
        JsonNode stage = stage(room);
        String pending = room.path("partner").asText("");
        if (!pending.isEmpty()) {
            if (pending.equals(member.toString())) throw conflict();
            // A departed teammate's partial action cannot complete a cooperative scene.
            if (!Boolean.TRUE.equals(channels.readTeamChannel(Long.valueOf(pending), input.teamId()).get("exists")))
                room.remove("partner");
        }
        int index = room.path("index").asInt();
        if (room.has("release")) journal.recoverRoom(room);
        StudioJourneyFacts.checkRetry(room, id, digest);
        try {
            apply(room, stage, member, input.answer());
        } catch (ServiceException wrong) {
            if (room.has("release") && Integer.valueOf(422).equals(wrong.getCode()))
                journal.rejected(key, old, read(old), id, digest, input.answer());
            throw wrong;
        }
        receipts.put(id, digest);
        room.withObject("/lastAnswers").put(member.toString(), input.requestId().toString());
        room.put("revision", input.revision() + 1);
        View view = project(room, member);
        if (room.has("release") && room.path("index").asInt() != index) {
            String idRoom = input.roomId().toString();
            StudioJourneyFacts.advanced(room, index, System.currentTimeMillis());
            journal.bind(room.path("release").asText(), idRoom, room.path("digest").asText());
            runs.stage(idRoom, index + 1, true);
            if (finished(room)) runs.finish(idRoom);
            else runs.stage(idRoom, room.path("index").asInt() + 1, false);
            journal.write(key, old, room, false);
        } else {
            save(key, old, room);
        }
        return view;
    }

    // A signal stays inside this rehearsal. Never publish it to the group IM history,
    // advance the puzzle revision, or create a reward/asset record.
    @Transactional(rollbackFor = Exception.class)
    public View signal(Long member, Signal input) {
        if (input == null || input.roomId() == null || input.revision() == null || input.revision() < 0
                || input.requestId() == null || input.toSlot() == null || input.toSlot() <= 0
                || input.kind() == null || !KINDS.contains(input.kind()))
            throw new ServiceException("互动格式错误", 400);
        PlayTeam team = requireAccess(member, input.teamId(), true);
        String key = key(input.teamId());
        String old = redis.opsForValue().get(key);
        ObjectNode room = read(old);
        verifyRoster(member, room, team);
        if (!input.roomId().toString().equals(room.path("roomId").asText())) throw conflict();
        Roster roster = roster(room, member);
        Peer target = roster.peers().stream().filter(peer -> peer.slot() == input.toSlot())
                .findFirst().orElseThrow(StudioChannelService::unavailable);

        // Keep receipts for the entire fixed lifetime, even after entries scroll out of view.
        ObjectNode log = room.has("signals") ? (ObjectNode)room.get("signals") : room.putObject("signals");
        String receipt = roster.mySlot() + ":" + input.requestId();
        JsonNode prior = log.path(receipt);
        if (!prior.isMissingNode()) {
            if (prior.path("revision").asInt() != input.revision() || prior.path("to").asInt() != input.toSlot()
                    || !input.kind().equals(prior.path("kind").asText())
                    || !Objects.equals(input.option(), prior.hasNonNull("option") ? prior.path("option").intValue() : null))
                throw conflict();
            return project(room, member, roster);
        }
        if (input.option() != null) {
            if (input.option() < 1 || input.option() > 8 || "thanks".equals(input.kind()))
                throw new ServiceException("互动选项无效", 400);
            if (target.role().equals(roleA(room, member) ? "A" : "B")) throw unavailable();
            if (input.option() > partnerBoardSize(room)) throw conflict();
        }
        if (input.revision() != room.path("revision").asInt() || (finished(room) && !"thanks".equals(input.kind())))
            throw conflict();
        int sent = 0;
        long now = System.currentTimeMillis();
        for (JsonNode event : log) {
            if (event.path("from").asInt() != roster.mySlot()) continue;
            if (++sent >= SIGNALS_PER_PLAYER)
                throw new ServiceException("本局互动次数已用完", 429);
            if (event.path("to").asInt() == input.toSlot() && input.kind().equals(event.path("kind").asText())
                    && now - event.path("at").asLong() < 4000)
                throw new ServiceException("请稍后再发", 429);
        }
        var event = log.putObject(receipt).put("id", UUID.randomUUID().toString()).put("from", roster.mySlot())
                .put("to", input.toSlot()).put("kind", input.kind()).put("revision", input.revision())
                .put("suppressed", muted(room, input.toSlot(), roster.mySlot()))
                .put("scene", finished(room) ? 0 : room.path("index").asInt() + 1).put("at", now);
        if (input.option() != null) event.put("option", input.option());
        save(key, old, room);
        return project(room, member, roster);
    }

    private static boolean muted(ObjectNode room, int receiver, int sender) {
        return room.path("mutes").path(String.valueOf(receiver)).path("slots").path(String.valueOf(sender)).asBoolean();
    }

    // A private room preference is independent of both game progress and IM blocks.
    @Transactional(rollbackFor = Exception.class)
    public View mute(Long member, Mute input) {
        if (input == null || input.roomId() == null || input.slot() == null || input.slot() < 1
                || input.muted() == null || input.expectedRevision() == null || input.expectedRevision() < 0
                || input.requestId() == null) throw new ServiceException("免打扰参数无效", 400);
        PlayTeam team = requireAccess(member, input.teamId(), true);
        String key = key(input.teamId());
        String old = redis.opsForValue().get(key);
        ObjectNode room = read(old);
        verifyRoster(member, room, team);
        if (!input.roomId().toString().equals(room.path("roomId").asText())) throw conflict();
        Roster roster = roster(room, member);
        if (roster.peers().stream().noneMatch(peer -> peer.slot() == input.slot())) throw unavailable();
        ObjectNode pref = room.with("mutes").with(String.valueOf(roster.mySlot()));
        int revision = pref.path("revision").asInt();
        if (input.requestId().toString().equals(pref.path("request").asText())) {
            if (pref.path("slot").asInt() != input.slot() || pref.path("value").asBoolean() != input.muted()
                    || pref.path("expected").asInt() != input.expectedRevision()) throw conflict();
            return project(room, member, roster);
        }
        if (revision != input.expectedRevision()) throw conflict();
        if (muted(room, roster.mySlot(), input.slot()) == input.muted()) return project(room, member, roster);
        pref.with("slots").put(input.slot().toString(), input.muted());
        pref.put("revision", revision + 1).put("request", input.requestId().toString())
                .put("slot", input.slot()).put("value", input.muted()).put("expected", revision);
        save(key, old, room);
        return project(room, member, roster);
    }

    record ClipStage(Reference publication, String edition, String submission, String digest, int scene, JsonNode source) {}

    ClipStage clipStage(long member, Long teamId, UUID roomId, int revision, int scene) {
        if (roomId == null || revision < 0 || scene < 1 || scene > 128) throw unavailable();
        PlayTeam team = requireAccess(member, teamId, false);
        ObjectNode room = read(redis.opsForValue().get(key(teamId)));
        verifyRoster(member, room, team);
        Reference ref = reference(room);
        var source = stage(room);
        if (ref == null || ref.nodeId() == null || !roomId.toString().equals(room.path("roomId").textValue())
                || !room.path("revision").isInt() || revision != room.path("revision").intValue()
                || scene != room.path("index").asInt(-1) + 1 || !StudioPreviewService.isClip(source))
            throw unavailable();
        String edition = playerRelease(room);
        String submission = runs.publishedRelease(roomId.toString(), ref.workId(), ref.revision(), edition);
        if (submission == null || !submission.equals(room.path("release").textValue())) throw unavailable();
        return new ClipStage(ref, edition, submission, room.path("digest").asText(), scene, source);
    }

    // Evidence comes from the authenticated recipient's current roster and server log only.
    // A previously delivered event stays reportable after its sender is muted or departs.
    SignalEvidence receivedSignal(Long member, Long teamId, UUID roomId, UUID signalId, boolean lock) {
        if (roomId == null || signalId == null) throw new ServiceException("互动编号无效", 400);
        PlayTeam team = requireAccess(member, teamId, lock);
        ObjectNode room = read(redis.opsForValue().get(key(teamId)));
        verifyRoster(member, room, team);
        if (!roomId.toString().equals(room.path("roomId").asText())) throw conflict();
        JsonNode players = room.path("players");
        for (JsonNode event : room.path("signals")) {
            if (!signalId.toString().equals(event.path("id").asText()) || event.path("suppressed").asBoolean()) continue;
            long sender = players.path(event.path("from").asInt() - 1).asLong();
            long recipient = players.path(event.path("to").asInt() - 1).asLong();
            if (recipient != member || sender <= 0 || sender == member) throw unavailable();
            return new SignalEvidence(sender, event.path("kind").asText(), event.path("scene").asInt(),
                    event.path("at").asLong());
        }
        throw unavailable();
    }

    private void save(String key, String old, ObjectNode room) {
        if (!Long.valueOf(1).equals(redis.execute(CHANGE, List.of(key), old, room.toString()))) throw conflict();
    }

    private static ObjectNode read(String raw) {
        if (raw == null) throw unavailable();
        return parse(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
    private static ObjectNode parse(byte[] raw) {
        try {
            if (JSON.readTree(raw) instanceof ObjectNode object) return object;
        } catch (IOException ignored) {
            throw unavailable();
        }
        throw unavailable();
    }

    private List<Long> activePlayers(Long teamId) {
        return teams.selectActiveMembers(teamId).stream().map(PlayTeamMember::getMemberId)
                .distinct().sorted().toList();
    }

    // Never assign a private role in place. Only an actual leadership handover after departure,
    // or a cooperative scene with no remaining original partner, can release a blocked start.
    private boolean canOpenReplacement(ObjectNode room, PlayTeam team, List<Long> players) {
        long oldLeader = room.path("leader").asLong();
        long leader = team.getLeaderMemberId();
        if (team.getId() != room.path("team").asLong() || oldLeader <= 0 || !players.contains(leader)
                || players.size() < 2 || !room.path("players").isArray()) return false;
        if (oldLeader != leader) {
            if (players.contains(oldLeader)) return false;
        } else {
            if (!"partners".equals(stage(room).path("game").asText())) return false;
            for (JsonNode player : room.path("players")) {
                if (player.asLong() != leader && players.contains(player.asLong())) return false;
            }
        }
        return hasChannelPartner(players, leader, team.getId());
    }

    private boolean hasChannelPartner(List<Long> players, long leader, long teamId) {
        return players.stream().anyMatch(id -> id != leader
                && Boolean.TRUE.equals(channels.readTeamChannel(id, teamId).get("exists")));
    }

    private static void verifyRoster(Long member, ObjectNode room, PlayTeam team) {
        if (team.getId() != room.path("team").asLong() || team.getLeaderMemberId() != room.path("leader").asLong())
            throw unavailable();
        for (JsonNode player : room.path("players")) if (player.asLong() == member) return;
        throw unavailable();
    }
    private static JsonNode stage(ObjectNode room) { return room.path("story").path("scenes").path(room.path("index").asInt()); }
    private static boolean finished(ObjectNode room) { return stage(room).isMissingNode(); }
    private static List<String> choices(JsonNode stage) {
        return StudioPreviewService.lines(stage.path("items").asText());
    }

    // Only the resolved text enters a view or a signed station. The latest fork can be unrelated.
    static String feedback(JsonNode room, JsonNode stage) {
        String payoff = stage.path("payoff").asText();
        if (!stage.has("echo")) return payoff;
        var scenes = room.path("story").path("scenes");
        int index = room.path("index").asInt(-1);
        int source = StudioPreviewService.echoSource(scenes, index);
        var history = room.path("forkChoices");
        if (source < 0 || !history.isArray()) throw conflict();
        int ordinal = 0;
        for (int i = 0; i < source; i++)
            if ("fork".equals(scenes.get(i).path("game").asText())) ordinal++;
        String choice = history.path(ordinal).textValue();
        if (!"first".equals(choice) && !"second".equals(choice)) throw conflict();
        String line = stage.path("echo").path(choice).textValue();
        if (line == null || line.isBlank()) throw conflict();
        return payoff + "\n" + line;
    }

    // Check puzzle results against the same public question the phone received.
    // A valid answer cannot establish a physical visit, playback or a particular sensor.
    private static boolean acceptsField(JsonNode stage, String answer) {
        String key = stage.path("items").asText();
        String prefix = "field:" + key;
        if (Set.of("director", "walk", "sound", "clip").contains(key)) return prefix.equals(answer);
        if (!answer.startsWith(prefix + ":")) return false;
        String value = answer.substring(prefix.length() + 1);
        if ("dial".equals(key)) {
            if (!value.matches("[012]{1,24}")) return false;
            int[] angles = {0, 1, 2};
            for (int i = 0; i < value.length(); i++) {
                int left = value.charAt(i) - '0';
                int right = (left + 1) % 3;
                angles[left] = (angles[left] + 1) % 3;
                angles[right] = (angles[right] + 1) % 3;
                if (angles[0] + angles[1] + angles[2] == 0) return i == value.length() - 1;
            }
            return false;
        }
        if ("filter".equals(key)) {
            if (!value.matches("[0-9]{4}")) return false;
            int hundredths = Integer.parseInt(value);
            return hundredths >= 4500 && hundredths <= 5500;
        }
        String seed = CanonicalDigest.sha256Hex(StudioPreviewService.publicPrompt(stage));
        int first = Integer.parseInt(seed, 0, 2, 16);
        return switch (key) {
            case "tape" -> value.equals(List.of("2", "0", "1").get(first % 3));
            case "beacon" -> value.equals(List.of("012", "021", "120", "102", "210", "201").get(first % 6));
            case "duet" -> value.equals(Integer.toString(30 + first % 30) + (60 + Integer.parseInt(seed, 2, 4, 16) % 30));
            default -> false;
        };
    }

    private static void apply(ObjectNode room, JsonNode stage, Long member, String answer) {
        answer = Normalizer.normalize(answer, Normalizer.Form.NFC);
        String game = stage.path("game").asText();
        List<String> options = choices(stage);
        String feedback = feedback(room, stage);
        boolean valid = switch (game) {
            case "kit" -> {
                String consequence = solveKit(room, stage, answer);
                if (!consequence.isEmpty()) feedback += "\n" + consequence;
                yield true;
            }
            case "quiz", "find", "partners" -> options.get(0).equals(answer);
            case "order" -> String.join("\n", options).equals(answer);
            case "fork" -> options.contains(answer);
            case "field" -> "site".equals(stage.path("items").asText())
                    ? acceptsSite(stage, answer) : acceptsField(stage, answer);
            case "scratch" -> "reveal:scratch".equals(answer);
            case "shake" -> "continue".equals(answer);
            default -> false;
        };
        if (!valid) throw new ServiceException("再核对一下线索", 422);
        if ("partners".equals(game)) {
            if (!room.has("partner")) {
                room.put("partner", member.toString());
                return;
            }
            if (roleA(room, member) == roleA(room, Long.valueOf(room.path("partner").asText()))) throw conflict();
            room.remove("partner");
        }
        String choice = "fork".equals(game) ? (options.indexOf(answer) == 0 ? "first" : "second") : null;
        advance(room, choice, feedback);
    }

    private static void advance(ObjectNode room, String choice, String feedback) {
        if (choice != null) {
            var history = room.withArray("forkChoices");
            if (history.isEmpty() && !"both".equals(room.path("route").asText("both")))
                history.add(room.path("route").asText());
            if (history.size() >= 4) throw conflict();
            history.add(choice);
            room.put("route", choice);
        }
        room.put("feedback", feedback);
        do {
            room.put("index", room.path("index").asInt() + 1);
        } while (!finished(room) && !"both".equals(stage(room).path("route").asText())
                && !room.path("route").asText().equals(stage(room).path("route").asText()));
        prepareBoard(room);
    }

    // The authoring validator enumerates routes independently of the live cursor. Exercise that cursor,
    // board creation and final recap in memory only. No player, answer, reward or session is created.
    static Rehearsal rehearse(String document, StudioPreviewService.Report report, int revision) {
        if (report == null || !report.playable() || report.complexity() == null) throw conflict();
        var story = read(document).path("story");
        int scenes = story.path("scenes").size();
        int forks = report.complexity().interactions().getOrDefault("fork", 0);
        if (scenes != report.complexity().scenes() || forks > 4 || report.paths().size() != (1 << forks))
            throw conflict();
        int visits = 0, cooperative = 0, boards = 0;
        var coverage = new java.util.BitSet(scenes);
        for (int mask = 0; mask < report.paths().size(); mask++) {
            var path = report.paths().get(mask);
            var room = JSON.createObjectNode().put("index", 0).put("route", "both");
            room.set("story", story);
            room.putArray("forkChoices");
            var partners = new ArrayList<Integer>();
            var choices = new ArrayList<String>();
            prepareBoard(room);
            for (int number : path.scenes()) {
                if (finished(room) || room.path("index").asInt() + 1 != number) throw conflict();
                coverage.set(number - 1);
                var current = stage(room);
                String choice = null;
                switch (current.path("game").asText()) {
                    case "partners" -> partners.add(number);
                    case "fork" -> {
                        int bit = forks - choices.size() - 1;
                        if (bit < 0) throw conflict();
                        choice = (mask & (1 << bit)) == 0 ? "first" : "second";
                        choices.add(choice);
                    }
                    case "kit" -> {
                        var board = kitBoard(room);
                        if (!board.kind().equals(current.path("items").asText())
                                || !StudioKitRules.compatible(board, current.path("clueA").asText(),
                                        current.path("clueB").asText())) throw conflict();
                        boards++;
                    }
                    case "quiz", "find", "order", "field", "scratch", "shake" -> { }
                    default -> throw conflict();
                }
                advance(room, choice, feedback(room, current));
            }
            room.put("revision", path.scenes().size() + partners.size());
            String expected = choices.isEmpty() ? "both" : String.join("/", choices);
            if (!finished(room) || choices.size() != forks || !expected.equals(path.route())
                    || !StudioReleaseJournal.passed(room).equals(path.scenes())) throw conflict();
            var end = recap(room);
            if (end == null || !end.partners().equals(partners) || end.stages() != path.scenes().size()
                    || !end.decisions().stream().map(Decision::route).toList().equals(choices)) throw conflict();
            visits += end.stages();
            cooperative += partners.size();
        }
        if (coverage.cardinality() != scenes) throw conflict();
        return new Rehearsal(revision, scenes, report.paths().size(), visits, visits + cooperative, cooperative, boards);
    }

    private static StudioKitRules.Board kitBoard(ObjectNode room) {
        if (!room.hasNonNull("kit")) throw conflict();
        try {
            return JSON.treeToValue(room.get("kit"), StudioKitRules.Board.class);
        } catch (IOException malformed) {
            throw conflict();
        }
    }

    // The client supplies only its choices and a nonce. Never reconstruct a board from the answer.
    private static String solveKit(ObjectNode room, JsonNode stage, String answer) {
        if (!answer.startsWith("kit1:")) throw new ServiceException("互动格式错误", 400);
        var board = kitBoard(room);
        JsonNode payload;
        try {
            payload = JSON.reader().with(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .with(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                    .readTree(answer.substring(5));
        } catch (IOException malformed) {
            throw new ServiceException("互动格式错误", 400);
        }
        if (payload == null || !payload.isObject() || payload.size() != 2 || !payload.path("challengeId").isTextual()
                || !payload.path("values").isArray() || payload.path("values").isEmpty()
                || payload.path("values").size() > 16)
            throw new ServiceException("互动格式错误", 400);
        if (!board.challengeId().toString().equalsIgnoreCase(payload.path("challengeId").textValue())
                || !board.kind().equals(stage.path("items").asText())) throw conflict();
        List<String> values = new ArrayList<>();
        for (var value : payload.path("values")) {
            if (!value.isTextual() || value.textValue().isBlank() || value.textValue().codePoints().count() > 80
                    || value.textValue().codePoints().anyMatch(c -> Character.isISOControl(c)
                    || Character.getType(c) == Character.SURROGATE)) throw new ServiceException("互动格式错误", 400);
            values.add(value.textValue());
        }
        String b = stage.path("clueB").asText();
        if (!StudioKitRules.accepts(board, stage.path("clueA").asText(), b, values, Instant.now()))
            throw new ServiceException("再核对一下线索", 422);
        return StudioKitRules.consequence(board, b, values);
    }

    // Shuffle once per scene. Both roles, retries and refreshes see the same card positions.
    private static void prepareBoard(ObjectNode room) {
        room.remove("board");
        room.remove("kit");
        JsonNode scene = stage(room);
        String game = scene.path("game").asText();
        if ("kit".equals(game)) {
            room.set("kit", JSON.valueToTree(StudioKitRules.open(scene.path("items").asText(),
                    scene.path("clueA").asText(), scene.path("clueB").asText(), scene.path("prompt").asText(),
                    UUID.randomUUID(), Instant.now())));
            return;
        }
        if (!List.of("quiz", "find", "order", "partners", "fork").contains(game)) return;
        List<String> values = choices(scene);
        List<String> board = new ArrayList<>(values);
        if ("find".equals(game)) {
            // Keep exactly one unpaired card even when the author uses all eight options.
            board.clear();
            board.add(values.getFirst());
            for (int i = 0; i < Math.max(4, values.size() - 1); i++) {
                String item = values.get(1 + i % (values.size() - 1));
                board.add(item);
                board.add(item);
            }
        }
        if (!"fork".equals(game)) Collections.shuffle(board);
        if ("order".equals(game) && board.equals(values)) Collections.rotate(board, -1);
        room.set("board", JSON.valueToTree(board));
    }

    private static boolean acceptsSite(JsonNode stage, String answer) {
        String last = StudioPreviewService.lines(stage.path("clueB").asText()).getLast();
        String normalized = Normalizer.normalize(answer.strip(), Normalizer.Form.NFKC);
        for (String alias : last.split("[:：]", 2)[1].split("[|｜]")) {
            if (normalized.equalsIgnoreCase(Normalizer.normalize(alias.strip(), Normalizer.Form.NFKC))) return true;
        }
        return false;
    }

    private static boolean roleA(ObjectNode room, Long member) { return room.path("leader").asLong() == member; }
    // Slots are positions in the immutable initial roster. A departure leaves a hole;
    // neither late joiners nor members of another room inherit anyone's private history.
    private record Roster(int mySlot, List<Peer> peers, boolean waiting) {}

    private Roster roster(ObjectNode room, Long member) {
        int mine = 0, slot = 0;
        long pending = room.path("partner").asLong();
        boolean waiting = false;
        List<Peer> peers = new ArrayList<>();
        for (JsonNode player : room.path("players")) {
            slot++;
            long id = player.asLong();
            if (id == member) mine = slot;
            else {
                if (!Boolean.TRUE.equals(channels.readTeamChannel(id, room.path("team").asLong()).get("exists")))
                    continue;
                if (!channels.isBlockedBetween(member, id)) peers.add(new Peer(slot, roleA(room, id) ? "A" : "B"));
            }
            // A block hides a contact, not a valid contribution. A departed contributor
            // no longer locks the role; answer() rechecks membership under the team lock.
            if (id == pending && roleA(room, member) == roleA(room, id)) waiting = true;
        }
        if (mine == 0) throw unavailable();
        return new Roster(mine, List.copyOf(peers), waiting);
    }

    // Reuse this room’s immutable seats without projecting its story, player IDs or private answers.
    StudioCompanionService.Actor companionActor(Long member, Long teamId, UUID roomId, Integer slot) {
        PlayTeam team = requireAccess(member, teamId, true);
        ObjectNode room = read(redis.opsForValue().get(key(teamId)));
        verifyRoster(member, room, team);
        if (roomId == null || !roomId.toString().equals(room.path("roomId").asText())) throw conflict();
        JsonNode players = room.path("players");
        if (slot == null || slot < 1 || slot > players.size()) throw unavailable();
        long other = players.path(slot - 1).asLong();
        int mine = 0;
        for (int i = 0; i < players.size(); i++) if (players.path(i).asLong() == member) mine = i + 1;
        if (mine == 0 || other <= 0 || other == member || muted(room, mine, slot) || muted(room, slot, mine)
                || !Boolean.TRUE.equals(channels.readTeamChannel(other, teamId).get("exists"))
                || channels.isBlockedBetween(member, other)) throw unavailable();

        // A reactivated membership uses the same row id, but a new update_time.
        int low = Math.min(mine, slot), high = Math.max(mine, slot);
        String left = null, right = null;
        for (PlayTeamMember active : teams.selectActiveMembers(teamId)) {
            if (!teamId.equals(active.getTeamId()) || !Integer.valueOf(PlayTeamMember.STATUS_JOINED).equals(active.getStatus())
                    || active.getMemberId() == null || active.getId() == null || active.getUpdateTime() == null) continue;
            String version = active.getId() + ":" + active.getUpdateTime().getTime();
            if (active.getMemberId() == players.path(low - 1).asLong()) left = version;
            if (active.getMemberId() == players.path(high - 1).asLong()) right = version;
        }
        if (left == null || right == null) throw unavailable();
        int a = room.path("mutes").path(String.valueOf(low)).path("revision").asInt();
        int b = room.path("mutes").path(String.valueOf(high)).path("revision").asInt();
        String scope = CanonicalDigest.sha256Hex(roomId + ":" + low + ":" + high + ":" + left + ":" + right + ":" + a + ":" + b);
        return new StudioCompanionService.Actor(key(teamId), mine, roleA(room, other) ? "A" : "B", scope, a, b);
    }

    private static int remainingSignals(ObjectNode room, int slot) {
        int remaining = SIGNALS_PER_PLAYER;
        for (JsonNode event : room.path("signals")) {
            if (event.path("from").asInt() == slot) remaining--;
        }
        return Math.max(0, remaining);
    }

    // Only a persisted permutation of this scene's public choices has stable positions.
    // Older rooms can render a temporary board, but cannot use it to send option signals.
    private static int partnerBoardSize(ObjectNode room) {
        JsonNode scene = stage(room), board = room.path("board");
        if (!"partners".equals(scene.path("game").asText()) || !board.isArray()
                || board.size() < 2 || board.size() > 8) return 0;
        var remaining = new ArrayList<>(choices(scene));
        if (remaining.size() != board.size()) return 0;
        for (JsonNode item : board) if (!item.isTextual() || !remaining.remove(item.textValue())) return 0;
        return board.size();
    }

    private static List<Interaction> visibleSignals(ObjectNode room, Roster roster, int boardSize) {
        List<Interaction> visible = new ArrayList<>();
        for (JsonNode event : room.path("signals")) {
            int from = event.path("from").asInt(), to = event.path("to").asInt();
            if (from != roster.mySlot() && to != roster.mySlot()) continue;
            if (to == roster.mySlot() && (event.path("suppressed").asBoolean() || muted(room, to, from))) continue;
            int other = from == roster.mySlot() ? to : from;
            if (roster.peers().stream().noneMatch(peer -> peer.slot() == other)) continue;
            // The first answer increments the revision without changing the board. Once the
            // scene changes, retain the receipt for retries and reports, never for player display.
            Integer option = null;
            if (event.hasNonNull("option")) {
                JsonNode number = event.path("option");
                if (event.path("scene").asInt() != room.path("index").asInt() + 1
                        || !number.isInt() || number.intValue() < 1 || number.intValue() > boardSize) continue;
                option = number.intValue();
            }
            visible.add(new Interaction(event.path("id").asText(), from, to,
                    event.path("kind").asText(), event.path("scene").asInt(), option));
        }
        return List.copyOf(visible.subList(Math.max(0, visible.size() - VISIBLE_SIGNALS), visible.size()));
    }

    private View project(ObjectNode room, Long member) {
        return project(room, member, roster(room, member));
    }

    static String lastRoute(JsonNode room) {
        String route = room.path("route").asText("");
        return "first".equals(route) || "second".equals(route) ? route : null;
    }

    static String siteClue(JsonNode scene, String landmark) {
        var lines = StudioPreviewService.lines(scene.path("clueB").asText());
        if (lines.size() < 2) throw unavailable();
        return landmark + "\n" + String.join("\n", lines.subList(0, lines.size() - 1));
    }

    // Project the current author's public hint only, never a fallback from the solution,
    // another scene, or a role. Withhold obvious copied keys even on unreviewed rehearsals.
    static String publicHint(JsonNode scene) {
        String hint = scene.path("hint").asText("");
        if (!scene.path("hint").isTextual() || hint.isBlank() || hint.codePointCount(0, hint.length()) > 4096
                || StudioPreviewService.unsafe(hint)) return "";
        String text = compact(hint);
        if (text.contains("答案:") || text.contains("答案是") || text.contains("答案为")) return "";
        String game = scene.path("game").asText(), items = scene.path("items").asText();
        var keys = new ArrayList<String>();
        switch (game) {
            case "partners" -> {
                keys.addAll(StudioPreviewService.lines(scene.path("clueA").asText()));
                keys.addAll(StudioPreviewService.lines(scene.path("clueB").asText()));
                choices(scene).stream().findFirst().ifPresent(keys::add);
            }
            case "quiz", "find" -> choices(scene).stream().findFirst().ifPresent(keys::add);
            case "order", "scratch" -> keys.add(items);
            case "field" -> {
                if ("site".equals(items)) {
                    var lines = StudioPreviewService.lines(scene.path("clueB").asText());
                    if (lines.isEmpty()) return "";
                    String[] key = lines.getLast().split("[:：]", 2);
                    if (key.length != 2) return "";
                    Collections.addAll(keys, key[1].split("[|｜]"));
                }
            }
            case "kit" -> {
                String secret = scene.path("clueB").asText();
                if ("scan".equals(items)) keys.add(secret.split("[|｜]", 2)[0]);
                else if (Set.of("qa", "typeIn", "hangman", "predict", "blindTaste", "musicCorner",
                        "trueFalse", "imageGuess", "hiddenObject", "mixer", "compare", "pricePair", "barter")
                        .contains(items)) keys.add(secret);
                if (Set.of("sort", "silentOrder", "scratchCard").contains(items))
                    keys.add(scene.path("clueA").asText());
            }
            default -> { }
        }
        return keys.stream().map(StudioChannelService::compact).filter(s -> !s.isEmpty())
                .anyMatch(text::contains) ? "" : hint;
    }

    private static String compact(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFKC).replaceAll("(?U)\\s+", "")
                .toLowerCase(java.util.Locale.ROOT);
    }

    // Derived only at the end; never persist a second history or expose the answer receipts.
    static Recap recap(JsonNode room) {
        JsonNode scenes = room.path("story").path("scenes");
        if (!scenes.isArray() || scenes.isEmpty() || scenes.size() > 128 || room.has("partner")
                || !room.path("index").isInt() || room.path("index").asInt() != scenes.size()) return null;
        JsonNode history = room.path("forkChoices");
        int forks = 0;
        for (var scene : scenes) {
            String route = scene.path("route").asText();
            if (!scene.path("game").isTextual()) return null;
            if ("fork".equals(scene.path("game").asText())) {
                if (!"both".equals(route) || forks == 4) return null;
                forks++;
            } else if (!"both".equals(route) && (forks == 0 || !("first".equals(route) || "second".equals(route)))) {
                return null;
            }
        }
        // Legacy rooms can replay a single fork from route, but not multiple independent decisions.
        if (history.isMissingNode() && (forks > 1 || (forks == 1 && lastRoute(room) == null))) return null;
        if (forks == 0 && lastRoute(room) != null) return null;
        var passed = StudioReleaseJournal.passed(room);
        var partners = new ArrayList<Integer>();
        var decisions = new ArrayList<Decision>();
        for (int number : passed) {
            var scene = scenes.get(number - 1);
            switch (scene.path("game").asText()) {
                // Only a second, distinct role's accepted answer advances this stage.
                case "partners" -> partners.add(number);
                case "fork" -> {
                    var options = choices(scene);
                    if (options.size() != 2 || options.getFirst().equals(options.getLast())) return null;
                    String selected = history.isMissingNode() ? lastRoute(room) : history.get(decisions.size()).asText();
                    String text = "first".equals(selected) ? options.getFirst() : options.getLast();
                    if (UNSAFE_RECAP_TEXT.matcher(text).find()) return null;
                    decisions.add(new Decision(number, selected, text));
                }
            }
        }
        if (room.path("revision").asInt(-1) < passed.size() + partners.size()) return null;
        return new Recap(passed.size(), List.copyOf(partners), List.copyOf(decisions));
    }

    private View project(ObjectNode room, Long member, Roster roster) {
        if (room.has("publicEdition") && compiler == null) throw unavailable();
        JsonNode s = stage(room);
        String game = s.path("game").asText();
        List<String> options = new ArrayList<>();
        int boardSize = partnerBoardSize(room);
        // Rooms that predate board persistence remain playable until their existing TTL expires.
        // Never save a temporary display order when the first partner answers.
        ObjectNode display = room;
        if (!room.has("board") && !"kit".equals(game)) {
            if ("partners".equals(game)) display = room.deepCopy();
            prepareBoard(display);
        }
        for (JsonNode item : display.path("board")) options.add(item.asText());
        String field = "field".equals(game) ? s.path("items").asText() : "";
        boolean director = "director".equals(field);
        String clue = "partners".equals(game) ? s.path(roleA(room, member) ? "clueA" : "clueB").asText() : "";
        StudioSiteBindingService.PublicVisit visit = null;
        if ("site".equals(field)) {
            String place = StudioPreviewService.lines(s.path("clueA").asText()).getFirst();
            if (room.has("release")) {
                // Re-check on each projection. An expired binding may never send a player to the old landmark.
                visit = compiler == null ? null : sites.visitInstructions(room.path("release").asText(), s.path("id").asText(),
                        room.path("digest").asText());
                place = visit == null ? "仅查档" : visit.landmark();
            }
            clue = siteClue(s, place);
        }
        if ("fork".equals(game) && "studio.directed.v1".equals(s.path("clueA").asText())
                && s.path("clueB").asText().isEmpty()) clue = "studio.directed.v1";
        if ("scratch".equals(game)) clue = s.path("items").asText();
        return new View(room.path("roomId").asText(), room.path("revision").asInt(),
                finished(room) ? 0 : room.path("index").asInt() + 1, game, StudioPreviewService.publicPrompt(s),
                options, clue, roster.waiting(), finished(room), room.path("feedback").asText(),
                field, director ? s.path("clueA").asText() : "", director ? s.path("clueB").asText() : "",
                roster.mySlot(), roster.peers(), visibleSignals(room, roster, boardSize), remainingSignals(room, roster.mySlot()),
                playerRelease(room), compiler == null || !room.has("release") ? null : compiler.issue(room, visit),
                roster.peers().stream().map(Peer::slot).filter(slot -> muted(room, roster.mySlot(), slot)).toList(),
                room.path("mutes").path(String.valueOf(roster.mySlot())).path("revision").asInt(), visit,
                room.path("lastAnswers").path(member.toString()).textValue(), "kit".equals(game) ? kitBoard(room) : null,
                reference(room), room.path("story").path("style").asText(), publicHint(s), lastRoute(room), recap(room),
                "partners".equals(game) ? boardSize > 0 : null, StudioDisplay.before(s), solvedDisplay(room));
    }

    // Payoff-side display entries leave only with the payoff of the scene that was just solved.
    static JsonNode solvedDisplay(JsonNode room) {
        if (room.path("feedback").asText("").isEmpty()) return null;
        boolean any = false;
        for (JsonNode scene : room.path("story").path("scenes")) any |= StudioDisplay.present(scene) > 0;
        if (!any) return null;
        var passed = StudioReleaseJournal.passed(room);
        if (passed.isEmpty()) return null;
        int number = passed.getLast();
        return StudioDisplay.after(room.path("story").path("scenes").path(number - 1), number);
    }
}
