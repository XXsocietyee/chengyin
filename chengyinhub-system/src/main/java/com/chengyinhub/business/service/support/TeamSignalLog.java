package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.function.IntPredicate;

/**
 * 定向互动(求助 / 请提示 / 准备好 / 感谢星)的共用规则,只操作一份房间 JSON,不碰 Redis、身份和场次。
 * 字段名与工作室 StudioChannelService 的房间 JSON 一致({@code signals / mutes}),工作室分支合入后可直接改调这里;
 * 工作室自身的 studio-test 闸不因此改变。
 * <ul>
 *   <li>回执键 {@code 席位:requestId}:同内容重放返回原结果,换内容 409;回执随房间保留,不随展示条数滚掉。</li>
 *   <li>同一人对同一人同一种 4 秒一次;每席每局 48 次;只展示最近 24 条。</li>
 *   <li>免打扰按接收人记;发送人看不到自己被免打扰,被挡下的那条之后解除也不补发。</li>
 * </ul>
 * 感谢星没有价格、库存、排行和奖励。
 */
public final class TeamSignalLog {

    public static final Set<String> KINDS = Set.of("thanks", "help", "hint", "ready");
    public static final int PER_SEAT = 48;
    public static final int VISIBLE = 24;
    public static final long COOLDOWN_MS = 4000L;

    private TeamSignalLog() {}

    public record Entry(String id, int fromSlot, int toSlot, String kind, long at) {}

    /** @return true=新记一条;false=同一请求重放,房间没有变化 */
    public static boolean send(ObjectNode room, int from, int to, String kind, String requestId,
                               String signalId, boolean ended, long now) {
        if (kind == null || !KINDS.contains(kind) || requestId == null || to <= 0 || to == from) {
            throw new ServiceException("互动格式错误", 400);
        }
        ObjectNode log = room.withObjectProperty("signals");
        String receipt = from + ":" + requestId;
        JsonNode prior = log.path(receipt);
        if (!prior.isMissingNode()) {
            if (prior.path("to").asInt() != to || !kind.equals(prior.path("kind").asText())) throw conflict();
            return false;
        }
        if (ended && !"thanks".equals(kind)) throw new ServiceException("本局已结束，只能送感谢星", 409);
        int sent = 0;
        for (JsonNode event : log) {
            if (event.path("from").asInt() != from) continue;
            if (++sent >= PER_SEAT) throw new ServiceException("本局互动次数已用完", 429);
            if (event.path("to").asInt() == to && kind.equals(event.path("kind").asText())
                    && now - event.path("at").asLong() < COOLDOWN_MS) {
                throw new ServiceException("请稍后再发", 429);
            }
        }
        log.putObject(receipt).put("id", signalId).put("from", from).put("to", to).put("kind", kind)
                .put("suppressed", muted(room, to, from)).put("at", now);
        return true;
    }

    /** @return true=偏好变了;false=重放或本来就是这个状态 */
    public static boolean mute(ObjectNode room, int me, int slot, boolean muted, int expectedRevision, String requestId) {
        if (slot <= 0 || slot == me || expectedRevision < 0 || requestId == null) {
            throw new ServiceException("免打扰参数无效", 400);
        }
        ObjectNode pref = room.withObjectProperty("mutes").withObjectProperty(String.valueOf(me));
        if (requestId.equals(pref.path("request").asText())) {
            if (pref.path("slot").asInt() != slot || pref.path("value").asBoolean() != muted
                    || pref.path("expected").asInt() != expectedRevision) throw conflict();
            return false;
        }
        int revision = pref.path("revision").asInt();
        if (revision != expectedRevision) throw conflict();
        if (muted(room, me, slot) == muted) return false;
        pref.withObjectProperty("slots").put(String.valueOf(slot), muted);
        pref.put("revision", revision + 1).put("request", requestId).put("slot", slot)
                .put("value", muted).put("expected", expectedRevision);
        return true;
    }

    public static boolean muted(ObjectNode room, int receiver, int sender) {
        return room.path("mutes").path(String.valueOf(receiver)).path("slots").path(String.valueOf(sender)).asBoolean();
    }

    public static int muteRevision(ObjectNode room, int me) {
        return room.path("mutes").path(String.valueOf(me)).path("revision").asInt();
    }

    public static int remaining(ObjectNode room, int me) {
        int left = PER_SEAT;
        for (JsonNode event : room.path("signals")) if (event.path("from").asInt() == me) left--;
        return Math.max(0, left);
    }

    /** 只有收发双方看得到;对方不在册的不显示;接收人免打扰的不显示。 */
    public static List<Entry> visible(ObjectNode room, int me, IntPredicate activePeer) {
        List<Entry> out = new ArrayList<>();
        for (JsonNode event : room.path("signals")) {
            int from = event.path("from").asInt(), to = event.path("to").asInt();
            if (from != me && to != me) continue;
            if (to == me && (event.path("suppressed").asBoolean() || muted(room, me, from))) continue;
            if (!activePeer.test(from == me ? to : from)) continue;
            out.add(entry(event));
        }
        return List.copyOf(out.subList(Math.max(0, out.size() - VISIBLE), out.size()));
    }

    /** 举报取证:必须是真正送达本人的那条。发送人之后被免打扰或退队,已送达的仍可举报。 */
    public static Entry received(ObjectNode room, int me, String signalId) {
        for (JsonNode event : room.path("signals")) {
            if (Objects.equals(signalId, event.path("id").asText()) && event.path("to").asInt() == me
                    && event.path("from").asInt() != me && !event.path("suppressed").asBoolean()) return entry(event);
        }
        return null;
    }

    private static Entry entry(JsonNode event) {
        return new Entry(event.path("id").asText(), event.path("from").asInt(), event.path("to").asInt(),
                event.path("kind").asText(), event.path("at").asLong());
    }

    public static ServiceException conflict() {
        return new ServiceException("互动状态已变化，请刷新", 409);
    }
}
