package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.IAuditTaskService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.ITeamSignalService;
import com.chengyinhub.business.service.support.ActivityTeamScope;
import com.chengyinhub.business.service.support.TeamPhrases;
import com.chengyinhub.business.service.support.TeamSignalLog;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;
import java.util.function.Predicate;

/**
 * r17 L34。存储只有 Redis 一个键 {@code team_signal:{teamId}}(一支队只属于一场,所以按队即按局),
 * 每次写重设 24 小时过期,compareAndSet 乐观并发,不建表。规则全在 {@link TeamSignalLog}。
 * 席位:{@code seats} 数组下标 + 1,只追加不复用 —— 有人退队再有人加入,旧席位号也不会指到新人身上。
 */
@Service
public class TeamSignalServiceImpl implements ITeamSignalService {

    static final String KEY = "team_signal:";
    static final int TTL_HOURS = 24;
    static final Set<String> REASONS = Set.of("SPAM", "HARASSMENT", "INAPPROPRIATE");
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final SecureRandom RANDOM = new SecureRandom();

    @Autowired(required = false)
    private RedisCache redisCache;
    @Autowired
    private PlayTeamMapper playTeamMapper;
    @Autowired
    private IImService imService;
    @Autowired
    private IAuditTaskService auditTaskService;

    LongSupplier clock = System::currentTimeMillis;

    @Override
    public Map<String, Object> state(Long memberId, Long activityId) {
        Ctx ctx = ctx(memberId, activityId);
        if (ctx == null || ctx.members.size() < 2) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("available", false);
            return out;
        }
        return view(ctx, change(ctx, room -> false));
    }

    @Override
    public Map<String, Object> send(Long memberId, Long activityId, Integer toSlot, String kind, UUID requestId) {
        if (toSlot == null || requestId == null) throw new ServiceException("互动格式错误", 400);
        Ctx ctx = require(memberId, activityId, 2);
        String signalId = newId();
        ObjectNode room = change(ctx, r -> {
            requirePeer(ctx, r, toSlot);
            return TeamSignalLog.send(r, seat(r, memberId), toSlot, kind, requestId.toString(), signalId,
                    ctx.ended, clock.getAsLong());
        });
        return view(ctx, room);
    }

    @Override
    public Map<String, Object> mute(Long memberId, Long activityId, Integer slot, Boolean muted,
                                    Integer expectedRevision, UUID requestId) {
        if (slot == null || muted == null || expectedRevision == null || requestId == null) {
            throw new ServiceException("免打扰参数无效", 400);
        }
        Ctx ctx = require(memberId, activityId, 2);
        ObjectNode room = change(ctx, r -> {
            requirePeer(ctx, r, slot);
            return TeamSignalLog.mute(r, seat(r, memberId), slot, muted, expectedRevision, requestId.toString());
        });
        return view(ctx, room);
    }

    @Override
    public Map<String, Object> report(Long memberId, Long activityId, String signalId, String reason, UUID requestId) {
        if (signalId == null || !signalId.matches("[1-9][0-9]{0,17}") || requestId == null
                || reason == null || !REASONS.contains(reason)) {
            throw new ServiceException("举报参数无效", 400);
        }
        // 发送人退队后已送达的仍可举报,所以这里只要求本人还在队里。
        Ctx ctx = require(memberId, activityId, 1);
        ObjectNode room = change(ctx, r -> false);
        int me = seat(room, memberId);
        TeamSignalLog.Entry entry = TeamSignalLog.received(room, me, signalId);
        if (entry == null) throw new ServiceException("这条互动不可举报", 404);
        if (!reported(room, signalId, reason, requestId)) {
            Map<String, Object> evidence = new LinkedHashMap<>();
            evidence.put("available", true);
            evidence.put("evidenceStatus", "CAPTURED");
            evidence.put("teamId", ctx.team.getId());
            evidence.put("activityId", activityId);
            evidence.put("senderMemberId", room.path("seats").path(entry.fromSlot() - 1).asLong());
            evidence.put("kind", entry.kind());
            evidence.put("sentAt", entry.at());
            auditTaskService.reportTeamSignal(Long.valueOf(signalId), memberId, reason, evidence);
            room = change(ctx, r -> {
                if (reported(r, signalId, reason, requestId)) return false;
                r.withObjectProperty("reports").putObject(signalId)
                        .put("reason", reason).put("request", requestId.toString()).put("by", me);
                return true;
            });
        }
        return view(ctx, room);
    }

    @Override
    public Map<String, Object> phrase(Long memberId, Long activityId, String phraseId, UUID requestId) {
        if (TeamPhrases.text(phraseId) == null || requestId == null) throw new ServiceException("短句无效", 400);
        Ctx ctx = require(memberId, activityId, 2);
        if (ctx.ended) throw new ServiceException("本局已结束，群聊不可用", 409);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("messageId", imService.sendTeamPhrase(memberId, ctx.team.getId(), phraseId, requestId));
        out.put("phraseId", phraseId);
        return out;
    }

    // ==================== 视图 ====================

    private Map<String, Object> view(Ctx ctx, ObjectNode room) {
        int me = seat(room, ctx.memberId);
        List<Map<String, Object>> peers = new ArrayList<>();
        List<Integer> mutedSlots = new ArrayList<>();
        for (PlayTeamMember m : ctx.members) {
            if (ctx.memberId.equals(m.getMemberId())) continue;
            int slot = seat(room, m.getMemberId());
            Map<String, Object> peer = new LinkedHashMap<>();
            peer.put("slot", slot);
            peer.put("name", m.getMemberName() == null || m.getMemberName().trim().isEmpty() ? "队友" : m.getMemberName().trim());
            peers.add(peer);
            if (TeamSignalLog.muted(room, me, slot)) mutedSlots.add(slot);
        }
        List<Map<String, Object>> signals = new ArrayList<>();
        for (TeamSignalLog.Entry e : TeamSignalLog.visible(room, me,
                slot -> peers.stream().anyMatch(p -> p.get("slot").equals(slot)))) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", e.id());
            row.put("fromSlot", e.fromSlot());
            row.put("toSlot", e.toSlot());
            row.put("kind", e.kind());
            row.put("at", e.at());
            row.put("reported", e.toSlot() == me && room.path("reports").has(e.id()));
            signals.add(row);
        }
        List<Map<String, Object>> phrases = new ArrayList<>();
        if (!ctx.ended) {
            for (Map.Entry<String, String> p : TeamPhrases.all().entrySet()) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", p.getKey());
                row.put("text", p.getValue());
                phrases.add(row);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", true);
        out.put("ended", ctx.ended);
        out.put("mySlot", me);
        out.put("peers", peers);
        out.put("signals", signals);
        out.put("remaining", TeamSignalLog.remaining(room, me));
        out.put("mutedSlots", mutedSlots);
        out.put("muteRevision", TeamSignalLog.muteRevision(room, me));
        out.put("phrases", phrases);
        return out;
    }

    /** 同一条互动已举报:同原因同请求(或同原因重点一次)算重放,换原因 409;一个请求号不能举报两条。 */
    private static boolean reported(ObjectNode room, String signalId, String reason, UUID requestId) {
        JsonNode reports = room.path("reports");
        JsonNode mine = reports.path(signalId);
        if (!mine.isMissingNode()) {
            if (!reason.equals(mine.path("reason").asText())) throw new ServiceException("这条互动已经举报过", 409);
            return true;
        }
        for (JsonNode other : reports) {
            if (requestId.toString().equals(other.path("request").asText())) throw TeamSignalLog.conflict();
        }
        return false;
    }

    // ==================== 席位与存取 ====================

    private static int seat(ObjectNode room, Long memberId) {
        JsonNode seats = room.path("seats");
        for (int i = 0; i < seats.size(); i++) if (seats.get(i).asLong() == memberId) return i + 1;
        return 0;
    }

    private static boolean seatAll(ObjectNode room, List<PlayTeamMember> members) {
        ArrayNode seats = room.withArrayProperty("seats");
        boolean added = false;
        for (PlayTeamMember m : members) {
            if (seat(room, m.getMemberId()) == 0) {
                seats.add(m.getMemberId());
                added = true;
            }
        }
        return added;
    }

    /** 目标席位必须是此刻在册的队友(不是自己、不是已退队的人)。 */
    private static void requirePeer(Ctx ctx, ObjectNode room, int slot) {
        for (PlayTeamMember m : ctx.members) {
            if (!ctx.memberId.equals(m.getMemberId()) && seat(room, m.getMemberId()) == slot) return;
        }
        throw new ServiceException("该队友已不在队里", 404);
    }

    /** 读-改-写。edit 返回 false 且席位没变就不写;CAS 失败重读重做,最多 5 次。 */
    private ObjectNode change(Ctx ctx, Predicate<ObjectNode> edit) {
        if (redisCache == null) throw new ServiceException("组队互动暂不可用", 503);
        String key = KEY + ctx.team.getId();
        for (int attempt = 0; attempt < 5; attempt++) {
            Object raw = redisCache.getCacheObject(key);
            ObjectNode room = parse(raw);
            boolean seated = seatAll(room, ctx.members);
            if (!edit.test(room) && !seated) return room;
            String next = room.toString();
            boolean written = raw == null
                    ? Boolean.TRUE.equals(redisCache.setIfAbsent(key, next, TTL_HOURS, TimeUnit.HOURS))
                    : redisCache.compareAndSet(key, raw, next, TTL_HOURS, TimeUnit.HOURS);
            if (written) return room;
        }
        throw new ServiceException("队伍互动正忙，请稍后重试", 409);
    }

    /** 坏数据不当空房间覆盖:那会清掉免打扰和次数。 */
    private static ObjectNode parse(Object raw) {
        if (raw == null) return JSON.createObjectNode();
        try {
            JsonNode node = JSON.readTree(String.valueOf(raw));
            if (node instanceof ObjectNode) return (ObjectNode) node;
        } catch (Exception broken) {
            // 走下面统一报错
        }
        throw new ServiceException("组队互动暂不可用", 503);
    }

    /** 正 53 位随机数:既是客户端看到的互动编号,也是审核单 biz_id。 */
    private static String newId() {
        return String.valueOf((RANDOM.nextLong() >>> 11) | 1L);
    }

    // ==================== 身份 ====================

    private static final class Ctx {
        final Long memberId;
        final PlayTeam team;
        final List<PlayTeamMember> members;
        final boolean ended;

        Ctx(Long memberId, PlayTeam team, List<PlayTeamMember> members, boolean ended) {
            this.memberId = memberId;
            this.team = team;
            this.members = members;
            this.ended = ended;
        }
    }

    private Ctx ctx(Long memberId, Long activityId) {
        if (memberId == null || memberId <= 0L || activityId == null || activityId <= 0L) return null;
        PlayTeam team = ActivityTeamScope.find(playTeamMapper, memberId, activityId).team;
        boolean ended = false;
        if (team == null) {
            team = ActivityTeamScope.findEnded(playTeamMapper, memberId, activityId,
                    clock.getAsLong() - TimeUnit.HOURS.toMillis(TTL_HOURS));
            ended = team != null;
        }
        if (team == null) return null;
        List<PlayTeamMember> members = playTeamMapper.selectActiveMembers(team.getId());
        if (members == null) members = Collections.emptyList();
        return ActivityTeamScope.indexOf(members, memberId) < 0 ? null : new Ctx(memberId, team, members, ended);
    }

    private Ctx require(Long memberId, Long activityId, int atLeast) {
        Ctx ctx = ctx(memberId, activityId);
        if (ctx == null || ctx.members.size() < atLeast) throw new ServiceException("组队游玩时才能使用", 403);
        return ctx;
    }
}
