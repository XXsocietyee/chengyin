package com.chengyinhub.business.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.service.ITeamAreaShareService;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

/**
 * 队内大致位置。存储全在 Redis,每个 key 都带真实过期,且与同场路线的 team_trail:* 完全分开:
 * <ul>
 *   <li>{@code team_area:consent:{activityId}:{memberId}} 本人表态。同意 = 到期毫秒数,TTL 30 分钟(只有再次同意才重开);
 *       拒绝 = "0",只用于 decided,不算分享。</li>
 *   <li>{@code team_area:cell:{activityId}:{memberId}} 本人最近的 500 米格心 + 时间,TTL 不超过本人同意剩余时间。</li>
 *   <li>{@code team_area:salt:{activityId}} 本场随机盐,给队友 key 做 HMAC,key 推不出会员 id。</li>
 * </ul>
 * 队伍关系每次调用都按当前数据库事实重算,不缓存;日志、异常里不写坐标、格子、昵称、队友 id。
 */
@Service
public class TeamAreaShareServiceImpl implements ITeamAreaShareService {

    static final String CONSENT = "team_area:consent:";
    static final String CELL = "team_area:cell:";
    static final String SALT = "team_area:salt:";
    static final long CONSENT_MS = 30L * 60L * 1000L;
    /** 拒绝表态最多记 6 小时(或到场次结束),只决定要不要再问。 */
    static final long DECLINE_MS = 6L * 3600L * 1000L;
    static final long SALT_MAX_MS = 2L * 24L * 3600L * 1000L;
    /** 与 iPhone 端 CoarseArea(Core/LocationPrivacyControl.swift)同一套格子:500 米边长,每度纬度 111320 米。 */
    static final double CELL_METERS = 500d;
    static final double METERS_PER_DEGREE = 111_320d;
    static final String DECLINED = "0";

    @Autowired
    private RedisCache redisCache;
    @Autowired
    private CmsActivityMapper activityMapper;
    @Autowired
    private CmsTopicMapper topicMapper;
    @Autowired
    private PlayTeamMapper playTeamMapper;

    /** 总开关,默认关。关着时三个接口只回 available=false,不读不写 Redis。 */
    @Value("${chengyin.team-area.enabled:false}")
    private boolean enabled = false;

    LongSupplier clock = System::currentTimeMillis;

    @Override
    public Map<String, Object> state(Long memberId, Long activityId) {
        long now = clock.getAsLong();
        Context c = context(memberId, activityId, now);
        if (c == null) return unavailable();
        return reply(c, Collections.emptyList(), false);
    }

    @Override
    public Map<String, Object> consent(Long memberId, Long activityId, boolean share) {
        long now = clock.getAsLong();
        if (!enabled && !share) clearLeftovers(memberId, activityId);
        Context c = context(memberId, activityId, now);
        if (c == null) return unavailable();
        String key = consentKey(activityId, memberId);
        try {
            if (share) {
                long until = now + Math.min(CONSENT_MS, c.left);
                redisCache.setCacheObject(key, String.valueOf(until), (int) (until - now), TimeUnit.MILLISECONDS);
                c.myUntil = until;
            } else {
                redisCache.setCacheObject(key, DECLINED, (int) Math.min(DECLINE_MS, c.left), TimeUnit.MILLISECONDS);
                redisCache.deleteObject(cellKey(activityId, memberId));
                c.myUntil = null;
            }
        } catch (RuntimeException e) {
            throw new ServiceException("位置共享设置未保存，请重试");
        }
        c.decided = true;
        return reply(c, Collections.emptyList(), false);
    }

    @Override
    public Map<String, Object> sync(Long memberId, Long activityId, List<List<Double>> points, boolean finished) {
        long now = clock.getAsLong();
        if (!enabled && finished) clearLeftovers(memberId, activityId);
        Context c = context(memberId, activityId, now);
        if (c == null) return unavailable();
        String cell = cellKey(activityId, memberId);
        if (finished) {
            stop(activityId, memberId);
            c.myUntil = null;
            c.decided = false;
            return reply(c, Collections.emptyList(), true);
        }
        if (c.myUntil == null) {
            redisCache.deleteObject(cell);
            return reply(c, Collections.emptyList(), true);
        }
        if (c.mutual) {
            long ttl = Math.min(c.myUntil - now, c.left);
            double[] centre = latestCentre(points);
            if (centre != null) {
                JSONObject row = new JSONObject();
                row.put("lat", centre[0]);
                row.put("lng", centre[1]);
                row.put("t", now);
                redisCache.setCacheObject(cell, row.toJSONString(), (int) ttl, TimeUnit.MILLISECONDS);
                if (!keptAfterWrite(memberId, activityId, cell)) {
                    c.myUntil = null;
                    return reply(c, Collections.emptyList(), true);
                }
            } else {
                // 原地不动时客户端发空 pts:保留已存区域;本人续期后区域跟到新的同意到期(不超过它)。
                redisCache.expire(cell, ttl, TimeUnit.MILLISECONDS);
            }
        }
        return reply(c, teammates(c, now), true);
    }

    /**
     * 写完区域后再按当前事实核一次:写入前后本人已停止(表态没了或过期)、退队或本场不再可用,就把刚写的区域删掉。
     * 停止是先删表态再删区域,所以写后再读表态,与停止怎么交错都不会留下区域。核对出错也删;删不掉就报错,绝不回在分享。
     */
    private boolean keptAfterWrite(Long memberId, Long activityId, String cell) {
        boolean keep;
        try {
            long now = clock.getAsLong();
            keep = activeUntil(redisCache.getCacheObject(consentKey(activityId, memberId)), now) != null
                    && TeamEventEligibility.remainingMs(activityMapper, topicMapper, playTeamMapper, memberId, activityId,
                    0L, now, null) > 0
                    && teamOf(activityId, memberId) != null;
        } catch (RuntimeException e) {
            keep = false;
        }
        if (keep) return true;
        try {
            redisCache.deleteObject(cell);
        } catch (RuntimeException e) {
            throw new ServiceException("位置共享暂不可用，请重试");
        }
        return false;
    }

    /** 本人停止:表态与区域都删。可重复;Redis 出错时抛错,绝不回成功。 */
    private void stop(Long activityId, Long memberId) {
        try {
            redisCache.deleteObject(consentKey(activityId, memberId));
            redisCache.deleteObject(cellKey(activityId, memberId));
            if (Boolean.TRUE.equals(redisCache.hasKey(consentKey(activityId, memberId)))
                    || Boolean.TRUE.equals(redisCache.hasKey(cellKey(activityId, memberId)))) {
                throw new IllegalStateException();
            }
        } catch (RuntimeException e) {
            throw new ServiceException("位置共享未能停止，请重试");
        }
    }

    /** 开关关着时的停止请求:不写任何东西,只把开关打开期间可能留下的本人数据删掉(删失败照样报错)。 */
    private void clearLeftovers(Long memberId, Long activityId) {
        if (memberId == null || memberId <= 0L || activityId == null || activityId <= 0L) return;
        stop(activityId, memberId);
    }

    /** 不能用返回 null;能用时按当前事实算出本人表态、本队、正在分享的队友。 */
    private Context context(Long memberId, Long activityId, long now) {
        if (!enabled) return null;
        long left = TeamEventEligibility.remainingMs(activityMapper, topicMapper, playTeamMapper, memberId, activityId,
                0L, now, null);
        if (left <= 0) {
            // 不再有资格(退款、场次结束、作者关掉):本人表态与区域当场删,不等过期。
            if (memberId != null && memberId > 0L && activityId != null && activityId > 0L) {
                redisCache.deleteObject(cellKey(activityId, memberId));
                redisCache.deleteObject(consentKey(activityId, memberId));
            }
            return null;
        }
        Context c = new Context(activityId, left);
        Object raw = redisCache.getCacheObject(consentKey(activityId, memberId));
        c.decided = raw != null;
        c.myUntil = activeUntil(raw, now);
        Long team = teamOf(activityId, memberId);
        if (team == null) {
            redisCache.deleteObject(cellKey(activityId, memberId));
            return c;
        }
        for (Map<String, Object> mate : currentTeammates(activityId, memberId, team)) {
            Long id = toLong(mate.get("memberId"));
            Long until = activeUntil(redisCache.getCacheObject(consentKey(activityId, id)), now);
            if (until == null) continue;
            c.mutual = true;
            c.sharingMates.add(mate);
        }
        return c;
    }

    /** 本人在这一场所在的队伍(play_team owner_type=2、owner_id=场次、status 0/1/2、成员在队),没有为 null。 */
    private Long teamOf(Long activityId, Long memberId) {
        List<Map<String, Object>> rows = playTeamMapper.selectTrailParticipants(activityId, Collections.singletonList(memberId));
        if (rows == null) return null;
        for (Map<String, Object> r : rows) {
            if (memberId.equals(toLong(r.get("memberId")))) return toLong(r.get("teamId"));
        }
        return null;
    }

    /** 同队在册、这一场仍已付费、且本场所属队伍就是这一队的其他人;不含本人。 */
    private List<Map<String, Object>> currentTeammates(Long activityId, Long memberId, Long teamId) {
        List<PlayTeamMember> members = playTeamMapper.selectActiveMembers(teamId);
        if (members == null || members.isEmpty()) return Collections.emptyList();
        List<Long> ids = new ArrayList<>();
        for (PlayTeamMember m : members) {
            if (m == null || m.getMemberId() == null || m.getMemberId().equals(memberId)) continue;
            if (!Objects.equals(m.getTeamId(), teamId) || !Objects.equals(m.getStatus(), 1)) continue;
            if (!ids.contains(m.getMemberId())) ids.add(m.getMemberId());
        }
        if (ids.isEmpty()) return Collections.emptyList();
        List<Map<String, Object>> rows = playTeamMapper.selectTrailParticipants(activityId, ids);
        if (rows == null) return Collections.emptyList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Long id = toLong(r.get("memberId"));
            if (id == null || id.equals(memberId) || !ids.contains(id)) continue;
            if (!teamId.equals(toLong(r.get("teamId")))) continue;
            out.add(r);
        }
        return out;
    }

    /** 正在分享、且有已存区域的当前队友。本人不在分享时为空。 */
    private List<Map<String, Object>> teammates(Context c, long now) {
        if (c.myUntil == null || c.sharingMates.isEmpty()) return Collections.emptyList();
        List<Map<String, Object>> out = new ArrayList<>();
        byte[] salt = null;
        for (Map<String, Object> mate : c.sharingMates) {
            Long id = toLong(mate.get("memberId"));
            JSONObject row = parse(redisCache.getCacheObject(cellKey(c.activityId, id)));
            if (row == null || !row.containsKey("lat") || !row.containsKey("lng")) continue;
            if (salt == null) salt = salt(c.activityId, c.left);
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("key", opaque(salt, c.activityId, id));
            t.put("name", mate.get("nickname") == null ? "" : String.valueOf(mate.get("nickname")));
            t.put("avatar", mate.get("avatar") == null ? "" : String.valueOf(mate.get("avatar")));
            t.put("done", TeamTrailServiceImpl.serverDone(mate.get("done")));
            List<List<Double>> pts = new ArrayList<>();
            List<Double> p = new ArrayList<>(2);
            p.add(row.getDoubleValue("lat"));
            p.add(row.getDoubleValue("lng"));
            pts.add(p);
            t.put("pts", pts);
            t.put("ago", Math.max(0L, (now - row.getLongValue("t")) / 1000L));
            out.add(t);
        }
        out.sort((a, b) -> String.valueOf(a.get("key")).compareTo(String.valueOf(b.get("key"))));
        return out;
    }

    private Map<String, Object> reply(Context c, List<Map<String, Object>> teams, boolean withTeams) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", true);
        out.put("share", c.myUntil != null);
        out.put("decided", c.decided);
        out.put("mutual", c.mutual);
        out.put("expiresAt", c.myUntil);
        if (withTeams) out.put("teams", c.myUntil == null ? Collections.emptyList() : teams);
        return out;
    }

    /** 请求里最新(最后)一个可用点吸附后的格心;没有可用点返回 null。 */
    static double[] latestCentre(List<List<Double>> points) {
        if (points == null) return null;
        for (int i = points.size() - 1; i >= 0; i--) {
            List<Double> p = points.get(i);
            if (p == null || p.size() < 2 || p.get(0) == null || p.get(1) == null) continue;
            double lat = p.get(0), lng = p.get(1);
            if (lat == 0d && lng == 0d) continue;
            double[] c = snap(lat, lng);
            if (c != null) return c;
        }
        return null;
    }

    /**
     * 吸附到 500 米格心。与 iPhone 端 CoarseArea 同一算式:纬度步长 500/111320 度;经度步长按该行中心纬度固定,
     * cos 下限 0.05;纬度只收 ±85、经度 ±180。格心再吸附仍是它自己。
     */
    static double[] snap(double lat, double lng) {
        if (!Double.isFinite(lat) || !Double.isFinite(lng) || lat < -85d || lat > 85d || lng < -180d || lng > 180d) return null;
        double latStep = CELL_METERS / METERS_PER_DEGREE;
        long row = (long) Math.floor(lat / latStep);
        double rowCentre = (row + 0.5d) * latStep;
        double lngStep = latStep / Math.max(Math.cos(rowCentre * Math.PI / 180d), 0.05d);
        long column = (long) Math.floor(lng / lngStep);
        return new double[]{rowCentre, (column + 0.5d) * lngStep};
    }

    /** 本场随机盐;没有就生成一个,存到场次结束(没有结束时间最多 2 天)。 */
    private byte[] salt(Long activityId, long left) {
        String key = SALT + activityId;
        Object raw = redisCache.getCacheObject(key);
        if (raw == null) {
            byte[] b = new byte[32];
            new SecureRandom().nextBytes(b);
            long ttlSec = Math.max(60L, Math.min(left, SALT_MAX_MS) / 1000L);
            redisCache.setIfAbsent(key, HexFormat.of().formatHex(b), (int) ttlSec, TimeUnit.SECONDS);
            raw = redisCache.getCacheObject(key);
            if (raw == null) throw new ServiceException("位置共享暂不可用，请重试");
        }
        return String.valueOf(raw).getBytes(StandardCharsets.UTF_8);
    }

    static String opaque(byte[] salt, Long activityId, Long memberId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(salt, "HmacSHA256"));
            byte[] h = mac.doFinal(("team-area|" + activityId + "|" + memberId).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(h).substring(0, 16);
        } catch (java.security.GeneralSecurityException e) {
            throw new ServiceException("位置共享暂不可用，请重试");
        }
    }

    static String consentKey(Long activityId, Long memberId) {
        return CONSENT + activityId + ":" + memberId;
    }

    static String cellKey(Long activityId, Long memberId) {
        return CELL + activityId + ":" + memberId;
    }

    /** 表态值是将来的到期毫秒数才算正在分享;"0"、过期、坏值都不算。 */
    private static Long activeUntil(Object raw, long now) {
        Long until = raw == null ? null : toLong(raw);
        return until != null && until > now ? until : null;
    }

    private static JSONObject parse(Object raw) {
        if (raw == null) return null;
        try { return JSON.parseObject(String.valueOf(raw)); } catch (Exception e) { return null; }
    }

    private static Long toLong(Object raw) {
        if (raw == null) return null;
        if (raw instanceof Number) return ((Number) raw).longValue();
        try { return Long.valueOf(String.valueOf(raw).trim()); } catch (NumberFormatException e) { return null; }
    }

    private static Map<String, Object> unavailable() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", false);
        return out;
    }

    private static final class Context {
        final Long activityId;
        final long left;
        Long myUntil;
        boolean decided;
        boolean mutual;
        final List<Map<String, Object>> sharingMates = new ArrayList<>();

        Context(Long activityId, long left) {
            this.activityId = activityId;
            this.left = left;
        }
    }
}
