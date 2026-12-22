package com.chengyinhub.business.service.impl;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.common.core.redis.RedisCache;
import com.chengyinhub.common.exception.ServiceException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 队内大致位置:只给本队、约 500 米、30 分钟、双方都同意才存才看。
 * Redis 用内存替身,过期按测试时钟真实生效;坐标全是编造的。
 */
class TeamAreaShareServiceImplTest {

    /** 内存 Redis:字符串与 hash 都带过期,时间取测试时钟。fail=true 时每个操作都抛错;keepOnDelete=true 时删除静默失效。 */
    static final class FakeRedis extends RedisCache {
        final Map<String, Object> values = new HashMap<>();
        final Map<String, Long> expireAt = new HashMap<>();
        final List<String> writes = new ArrayList<>();
        long[] clock;
        boolean fail;
        boolean keepOnDelete;
        /** 写 raceKey 之前 / 之后各跑一次(跑完即清),用来把别的请求塞进「核对之后、写入之前」或写入刚完成时。 */
        String raceKey;
        Runnable beforeWrite;
        Runnable afterWrite;
        /** true 时只有读失败(写、删照常)。 */
        boolean failReads;

        FakeRedis(long[] clock) { this.clock = clock; }

        private void check() { if (fail) throw new IllegalStateException("redis down"); }

        private Object live(String key) {
            Long at = expireAt.get(key);
            if (at != null && clock[0] >= at) { values.remove(key); expireAt.remove(key); }
            return values.get(key);
        }

        @Override public <T> void setCacheObject(String key, T value) {
            check(); values.put(key, value); expireAt.remove(key); writes.add(key + "=" + value);
        }

        @Override public <T> void setCacheObject(String key, T value, Integer timeout, TimeUnit unit) {
            check();
            assertTrue(timeout != null && timeout > 0, "every write here has a real expiry");
            if (beforeWrite != null && key.equals(raceKey)) { Runnable r = beforeWrite; beforeWrite = null; r.run(); check(); }
            values.put(key, value); expireAt.put(key, clock[0] + unit.toMillis(timeout)); writes.add(key + "=" + value);
            if (afterWrite != null && key.equals(raceKey)) { Runnable r = afterWrite; afterWrite = null; r.run(); }
        }

        @Override public Boolean setIfAbsent(String key, Object value, Integer timeout, TimeUnit unit) {
            check();
            if (live(key) != null) return false;
            setCacheObject(key, value, timeout, unit);
            return true;
        }

        @Override @SuppressWarnings("unchecked") public <T> T getCacheObject(String key) {
            check(); if (failReads) throw new IllegalStateException("redis down"); return (T) live(key);
        }

        @Override public boolean deleteObject(String key) {
            check();
            if (keepOnDelete) return false;
            expireAt.remove(key);
            return values.remove(key) != null;
        }

        @Override public Boolean hasKey(String key) { check(); return live(key) != null; }

        @Override public boolean expire(String key, long timeout, TimeUnit unit) {
            check();
            if (live(key) == null) return false;
            expireAt.put(key, clock[0] + unit.toMillis(timeout));
            return true;
        }

        @Override public long getExpire(String key) {
            check();
            Long at = expireAt.get(key);
            return live(key) == null ? -2L : at == null ? -1L : (at - clock[0]) / 1000L;
        }

        @SuppressWarnings("unchecked")
        private Map<String, Object> hash(String key, boolean create) {
            Object h = live(key);
            if (h == null && create) { h = new LinkedHashMap<String, Object>(); values.put(key, h); }
            return (Map<String, Object>) h;
        }

        @Override public <T> void setCacheMapValue(String key, String hKey, T value) {
            check(); hash(key, true).put(hKey, value); writes.add(key + "." + hKey + "=" + value);
        }

        @Override @SuppressWarnings("unchecked") public <T> T getCacheMapValue(String key, String hKey) {
            check(); Map<String, Object> h = hash(key, false); return h == null ? null : (T) h.get(hKey);
        }

        @Override @SuppressWarnings("unchecked") public <T> Map<String, T> getCacheMap(String key) {
            check(); Map<String, Object> h = hash(key, false); return h == null ? new HashMap<>() : (Map<String, T>) new LinkedHashMap<>(h);
        }

        @Override public boolean deleteCacheMapValue(String key, String hKey) {
            check(); Map<String, Object> h = hash(key, false); return h != null && h.remove(hKey) != null;
        }
    }

    private static final long MIN = 60_000L;
    private final long[] now = {System.currentTimeMillis()};
    private final long t0 = now[0];
    private FakeRedis redis;
    private final Map<Long, Set<Long>> paid = new HashMap<>();
    /** memberId → 本场队伍 id */
    private final Map<Long, Long> teamOf = new HashMap<>();
    private final Map<Long, Long> serverDone = new HashMap<>();
    private TeamAreaShareServiceImpl service;
    private TeamTrailServiceImpl trail;
    private CmsActivity activity;
    private CmsTopic topic;
    private final ListAppender<ILoggingEvent> logs = new ListAppender<>();
    private Logger root;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        redis = new FakeRedis(now);
        activity = new CmsActivity();
        activity.setId(10L); activity.setTopicId(7L); activity.setDelFlag(0);
        activity.setStartDate(new Date(t0 - MIN));
        activity.setEndDate(new Date(t0 + 3L * 3600_000L));
        topic = new CmsTopic();
        topic.setId(7L);
        CmsActivityMapper activities = mock(CmsActivityMapper.class);
        when(activities.selectCmsActivityById(10L)).thenAnswer(inv -> activity);
        CmsTopicMapper topics = mock(CmsTopicMapper.class);
        when(topics.selectCmsTopicById(7L)).thenAnswer(inv -> topic);

        PlayTeamMapper teams = mock(PlayTeamMapper.class);
        when(teams.hasPaidRegistration(any(), eq(2), any())).thenAnswer(inv ->
                paid.getOrDefault(inv.<Long>getArgument(2), new HashSet<>()).contains(inv.<Long>getArgument(0)) ? 1 : 0);
        when(teams.selectTrailParticipants(any(), any())).thenAnswer(inv -> {
            Long aid = inv.getArgument(0);
            List<Map<String, Object>> rows = new ArrayList<>();
            for (Long id : (Collection<Long>) inv.getArgument(1)) {
                if (!paid.getOrDefault(aid, new HashSet<>()).contains(id)) continue;
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("memberId", id);
                row.put("nickname", "玩家" + id);
                row.put("avatar", "https://img.example/" + id + ".png");
                row.put("teamId", teamOf.get(id));
                row.put("teamTitle", teamOf.get(id) == null ? null : "队" + teamOf.get(id));
                row.put("done", serverDone.getOrDefault(id, 0L));
                rows.add(row);
            }
            return rows;
        });
        when(teams.selectActiveMembers(anyLong())).thenAnswer(inv -> {
            Long tid = inv.getArgument(0);
            List<PlayTeamMember> out = new ArrayList<>();
            for (Map.Entry<Long, Long> e : teamOf.entrySet()) {
                if (!tid.equals(e.getValue())) continue;
                PlayTeamMember m = new PlayTeamMember();
                m.setTeamId(tid); m.setMemberId(e.getKey()); m.setStatus(1);
                out.add(m);
            }
            return out;
        });

        service = new TeamAreaShareServiceImpl();
        ReflectionTestUtils.setField(service, "redisCache", redis);
        ReflectionTestUtils.setField(service, "activityMapper", activities);
        ReflectionTestUtils.setField(service, "topicMapper", topics);
        ReflectionTestUtils.setField(service, "playTeamMapper", teams);
        ReflectionTestUtils.setField(service, "enabled", true);
        service.clock = () -> now[0];

        trail = new TeamTrailServiceImpl();
        ReflectionTestUtils.setField(trail, "redisCache", redis);
        ReflectionTestUtils.setField(trail, "activityMapper", activities);
        ReflectionTestUtils.setField(trail, "topicMapper", topics);
        ReflectionTestUtils.setField(trail, "playTeamMapper", teams);

        // 1、2、3 同队 100;4 是别队 200;5 已付费没组队;6 没付费。
        paid.put(10L, new HashSet<>(Arrays.asList(1L, 2L, 3L, 4L, 5L)));
        teamOf.put(1L, 100L); teamOf.put(2L, 100L); teamOf.put(3L, 100L); teamOf.put(4L, 200L);
        serverDone.put(2L, 3L);

        root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
        logs.start();
        root.addAppender(logs);
        root.setLevel(Level.TRACE);
    }

    @AfterEach
    void tearDown() {
        root.detachAppender(logs);
        root.setLevel(Level.INFO);
    }

    private static List<List<Double>> at(double lat, double lng) {
        List<List<Double>> pts = new ArrayList<>();
        pts.add(Arrays.asList(lat, lng));
        return pts;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> teams(Map<String, Object> out) {
        Object t = out.get("teams");
        return t == null ? null : (List<Map<String, Object>>) t;
    }

    private Object cell(long member) { return redis.getCacheObject(TeamAreaShareServiceImpl.cellKey(10L, member)); }

    private boolean anyAreaKey() {
        for (String k : new ArrayList<>(redis.values.keySet())) {
            boolean data = k.startsWith(TeamAreaShareServiceImpl.CONSENT) || k.startsWith(TeamAreaShareServiceImpl.CELL);
            if (data && redis.getCacheObject(k) != null) return true;
        }
        return false;
    }

    private void bothShareAndUpload() {
        service.consent(1L, 10L, true);
        service.consent(2L, 10L, true);
        service.sync(2L, 10L, at(31.2025, 121.4030), false);
        service.sync(1L, 10L, at(31.2310, 121.4700), false);
    }

    // ---------- switch and defaults ----------

    @Test
    void featureOffAnswersUnavailableAndStoresNothing() throws Exception {
        ReflectionTestUtils.setField(service, "enabled", false);
        assertEquals(Map.of("available", false), service.state(1L, 10L));
        assertEquals(Map.of("available", false), service.consent(1L, 10L, true));
        assertEquals(Map.of("available", false), service.consent(2L, 10L, true));
        assertEquals(Map.of("available", false), service.sync(1L, 10L, at(31.2, 121.4), false));
        assertTrue(redis.writes.isEmpty(), "nothing written while off: " + redis.writes);
        assertEquals(false, ReflectionTestUtils.getField(new TeamAreaShareServiceImpl(), "enabled"), "off without Spring too");
        String placeholder = TeamAreaShareServiceImpl.class.getDeclaredField("enabled")
                .getAnnotation(org.springframework.beans.factory.annotation.Value.class).value();
        assertEquals("${chengyin.team-area.enabled:false}", placeholder);
    }

    @Test
    void featureOffStopStillClearsLeftoversFromWhenItWasOn() {
        bothShareAndUpload();
        ReflectionTestUtils.setField(service, "enabled", false);
        assertEquals(false, service.sync(1L, 10L, null, true).get("available"));
        assertNull(cell(1L));
        assertNull(redis.getCacheObject(TeamAreaShareServiceImpl.consentKey(10L, 1L)));
    }

    @Test
    void nobodyHasAnsweredMeansNotSharing() {
        Map<String, Object> s = service.state(1L, 10L);
        assertEquals(true, s.get("available"));
        assertEquals(false, s.get("share"));
        assertEquals(false, s.get("decided"));
        assertEquals(false, s.get("mutual"));
        assertNull(s.get("expiresAt"));
        Map<String, Object> out = service.sync(1L, 10L, at(31.2, 121.4), false);
        assertEquals(false, out.get("share"));
        assertTrue(teams(out).isEmpty());
        assertFalse(anyAreaKey(), "no answer → nothing stored");
    }

    @Test
    void onlyIAgreeStoresNothingAndShowsNothing() {
        Map<String, Object> c = service.consent(1L, 10L, true);
        assertEquals(true, c.get("share"));
        assertEquals(true, c.get("decided"));
        assertEquals(false, c.get("mutual"));
        assertEquals(t0 + 30 * MIN, c.get("expiresAt"));
        Map<String, Object> out = service.sync(1L, 10L, at(31.2, 121.4), false);
        assertEquals(true, out.get("share"));
        assertEquals(false, out.get("mutual"));
        assertTrue(teams(out).isEmpty());
        assertNull(cell(1L), "not mutual → the point is dropped");
    }

    @Test
    void bothAgreeSeeEachOthersCellCentreOnly() {
        bothShareAndUpload();
        Map<String, Object> out = service.sync(1L, 10L, Collections.emptyList(), false);
        assertEquals(true, out.get("mutual"));
        List<Map<String, Object>> rows = teams(out);
        assertEquals(1, rows.size(), "only member 2 (3 never agreed, 4 is another team)");
        Map<String, Object> mate = rows.get(0);
        assertEquals(Arrays.asList("key", "name", "avatar", "done", "pts", "ago"), new ArrayList<>(mate.keySet()));
        assertEquals("玩家2", mate.get("name"));
        assertEquals(3, mate.get("done"), "progress comes from the server");
        double[] c = TeamAreaShareServiceImpl.snap(31.2025, 121.4030);
        assertEquals(Collections.singletonList(Arrays.asList(c[0], c[1])), mate.get("pts"));
        assertEquals(0L, mate.get("ago"));
        String key = String.valueOf(mate.get("key"));
        assertTrue(key.matches("[0-9a-f]{16}"), key);
        assertNotEquals(org.springframework.util.DigestUtils.md5DigestAsHex("team-area|10|2".getBytes()).substring(0, 16), key);
        now[0] += 15_000L;
        Map<String, Object> again = teams(service.sync(1L, 10L, Collections.emptyList(), false)).get(0);
        assertEquals(key, again.get("key"), "stable within the event");
        assertEquals(15L, again.get("ago"));
        List<Map<String, Object>> back = teams(service.sync(2L, 10L, Collections.emptyList(), false));
        assertEquals(1, back.size());
        assertEquals("玩家1", back.get(0).get("name"));
        assertNotEquals(key, back.get(0).get("key"));
    }

    @Test
    void stateAndConsentNeverCarryTeams() {
        bothShareAndUpload();
        assertFalse(service.state(1L, 10L).containsKey("teams"));
        assertFalse(service.consent(1L, 10L, true).containsKey("teams"));
        assertEquals(true, service.state(1L, 10L).get("mutual"));
    }

    @Test
    void teammateWithdrawsAndDisappears() {
        bothShareAndUpload();
        Object mine = cell(1L);
        Map<String, Object> w = service.consent(2L, 10L, false);
        assertEquals(false, w.get("share"));
        assertEquals(true, w.get("decided"));
        assertNull(cell(2L), "withdrawing deletes the teammate's area");
        Map<String, Object> out = service.sync(1L, 10L, at(31.3, 121.5), false);
        assertEquals(false, out.get("mutual"));
        assertTrue(teams(out).isEmpty());
        assertEquals(mine, cell(1L), "my new point is dropped while not mutual");
    }

    // ---------- other team ----------

    @Test
    void otherTeamAgreeingDoesNotMakeMutualAndSeesNothing() {
        service.consent(1L, 10L, true);
        service.consent(4L, 10L, true);
        Map<String, Object> me = service.sync(1L, 10L, at(31.2, 121.4), false);
        assertEquals(false, me.get("mutual"), "member 4 is another team");
        assertNull(cell(1L));
        Map<String, Object> other = service.sync(4L, 10L, at(31.25, 121.45), false);
        assertEquals(false, other.get("mutual"));
        assertTrue(teams(other).isEmpty());
        assertNull(cell(4L));

        service.consent(2L, 10L, true);
        service.sync(2L, 10L, at(31.2025, 121.4030), false);
        service.sync(1L, 10L, at(31.2, 121.4), false);
        assertNotNull(cell(1L));
        Map<String, Object> outsider = service.sync(4L, 10L, at(31.25, 121.45), false);
        assertEquals(false, outsider.get("mutual"));
        assertTrue(teams(outsider).isEmpty(), "another team never sees team 100");
        assertEquals(false, service.state(4L, 10L).get("mutual"));
        for (Map<String, Object> row : teams(service.sync(1L, 10L, Collections.emptyList(), false))) {
            assertEquals("玩家2", row.get("name"), "member 4 is never shown to team 100");
        }
    }

    // ---------- separate from the trail feature ----------

    @Test
    void trailConsentDoesNotCountHereAndTheOtherWayRound() {
        trail.consent(1L, 10L, true);
        trail.consent(2L, 10L, true);
        Map<String, Object> s = service.state(1L, 10L);
        assertEquals(false, s.get("share"));
        assertEquals(false, s.get("decided"));
        assertEquals(false, s.get("mutual"));
        service.sync(1L, 10L, at(31.2, 121.4), false);
        assertFalse(anyAreaKey());

        service.consent(3L, 10L, true);
        Map<String, Object> ts = trail.state(3L, 10L);
        assertEquals(false, ts.get("share"), "area consent is not trail consent");
        assertEquals(false, ts.get("decided"));
        for (String k : redis.values.keySet()) {
            if (k.startsWith("team_trail:")) assertFalse(String.valueOf(redis.values.get(k)).contains("\"3\""), k);
        }
        assertTrue(redis.getCacheMap(TeamTrailServiceImpl.OPT + 10L).keySet().equals(Set.of("1", "2")));
    }

    // ---------- timing ----------

    @Test
    void consentEndsAfterThirtyMinutesWhateverTheSyncs() {
        bothShareAndUpload();
        for (int m = 5; m < 30; m += 5) {
            now[0] = t0 + m * MIN;
            Map<String, Object> out = service.sync(1L, 10L, at(31.2310 + m * 0.001, 121.47), false);
            assertEquals(true, out.get("share"));
            assertEquals(t0 + 30 * MIN, out.get("expiresAt"), "a sync never extends consent");
            service.sync(2L, 10L, Collections.emptyList(), false);
        }
        now[0] = t0 + 30 * MIN;
        Map<String, Object> out = service.sync(1L, 10L, at(31.25, 121.47), false);
        assertEquals(false, out.get("share"));
        assertEquals(false, out.get("decided"), "after expiry the app asks again");
        assertEquals(false, out.get("mutual"));
        assertNull(out.get("expiresAt"));
        assertTrue(teams(out).isEmpty());
        assertFalse(anyAreaKey(), "areas expired with the consent");
    }

    @Test
    void areaNeverOutlivesConsent() {
        bothShareAndUpload();
        long at = redis.expireAt.get(TeamAreaShareServiceImpl.cellKey(10L, 1L));
        assertTrue(at <= t0 + 30 * MIN, "area ttl ends with consent");
        assertEquals(t0 + 30 * MIN, (long) redis.expireAt.get(TeamAreaShareServiceImpl.consentKey(10L, 1L)));
    }

    @Test
    void sayingYesAgainStartsANewThirtyMinutes() {
        bothShareAndUpload();
        now[0] = t0 + 20 * MIN;
        assertEquals(t0 + 50 * MIN, service.consent(1L, 10L, true).get("expiresAt"));
        service.consent(2L, 10L, true);
        service.sync(1L, 10L, Collections.emptyList(), false);
        service.sync(2L, 10L, Collections.emptyList(), false);
        now[0] = t0 + 40 * MIN;
        Map<String, Object> out = service.sync(1L, 10L, Collections.emptyList(), false);
        assertEquals(true, out.get("share"));
        assertEquals(1, teams(out).size(), "both renewed, empty pts kept and re-timed the areas");
        now[0] = t0 + 50 * MIN;
        assertEquals(false, service.state(1L, 10L).get("share"));
    }

    // ---------- the grid ----------

    /** iPhone 端 CoarseArea 的算式逐字转写(Core/LocationPrivacyControl.swift, PR #592),只用来对拍。 */
    private static double[] appCentre(double lat, double lng) {
        double latStep = 500.0 / 111_320;
        int row = (int) Math.floor(lat / latStep);
        double rowCentre = (row + 0.5) * latStep;
        double lngStep = latStep / Math.max(Math.cos(rowCentre * Math.PI / 180), 0.05);
        int column = (int) Math.floor(lng / lngStep);
        return new double[]{(row + 0.5) * latStep, (column + 0.5) * lngStep};
    }

    @Test
    void snapMatchesTheAppGridAndCentresMapToThemselves() {
        double[] lats = {0.0004, 1.5, 22.3, 31.2, 39.9, 51.5, 64.1, 84.99, -0.0004, -33.86, -54.8, -84.99};
        double[] lngs = {0.0007, 121.47, 179.9, -0.0007, -73.98, -179.9};
        for (double lat : lats) {
            for (double lng : lngs) {
                double[] c = TeamAreaShareServiceImpl.snap(lat, lng);
                double[] app = appCentre(lat, lng);
                assertEquals(app[0], c[0], 0d, lat + "," + lng);
                assertEquals(app[1], c[1], 0d, lat + "," + lng);
                double[] again = TeamAreaShareServiceImpl.snap(c[0], c[1]);
                assertEquals(c[0], again[0], 0d, "centre maps to itself");
                assertEquals(c[1], again[1], 0d, "centre maps to itself");
                assertTrue(TeamTrailServiceImpl.distanceM(lat, lng, c[0], c[1]) < 500d, "within one cell");
            }
        }
    }

    @Test
    void snapOnCellBordersAndNegativeCoordinates() {
        double step = 500.0 / 111_320;
        // 纬度正好落在格线上属于上面那一行(floor),差一点就属于下面那一行。
        double border = gridLine(700 * step, step, 700);
        assertEquals((700 + 0.5) * step, TeamAreaShareServiceImpl.snap(border, 121.0)[0], 0d);
        assertEquals((699 + 0.5) * step, TeamAreaShareServiceImpl.snap(Math.nextDown(border), 121.0)[0], 0d);
        double southBorder = gridLine(-700 * step, step, -700);
        assertEquals((-700 + 0.5) * step, TeamAreaShareServiceImpl.snap(southBorder, 121.0)[0], 0d);
        assertEquals((-701 + 0.5) * step, TeamAreaShareServiceImpl.snap(Math.nextDown(southBorder), 121.0)[0], 0d);
        // 0 两侧:负坐标往下取整,不往 0 截断。
        assertEquals(0.5 * step, TeamAreaShareServiceImpl.snap(0.0, 0.0001)[0], 0d);
        assertEquals(-0.5 * step, TeamAreaShareServiceImpl.snap(-1e-9, 0.0001)[0], 0d);
        assertTrue(TeamAreaShareServiceImpl.snap(31.2, -1e-9)[1] < 0);
        assertTrue(TeamAreaShareServiceImpl.snap(31.2, 1e-9)[1] > 0);
        // 经度格线:按该行中心纬度的经度步长,东西两侧都试。
        double rowCentre = (Math.floor(31.2 / step) + 0.5) * step;
        double lngStep = step / Math.max(Math.cos(rowCentre * Math.PI / 180), 0.05);
        for (int col : new int[]{4000, -4000}) {
            double line = gridLine(col * lngStep, lngStep, col);
            assertEquals((col + 0.5) * lngStep, TeamAreaShareServiceImpl.snap(31.2, line)[1], 0d);
            assertEquals((col - 1 + 0.5) * lngStep, TeamAreaShareServiceImpl.snap(31.2, Math.nextDown(line))[1], 0d);
        }
        // 应用自己的测试用例:同格 / 不同格。
        assertArrayEqualsExact(TeamAreaShareServiceImpl.snap(31.1995, 121.4001), TeamAreaShareServiceImpl.snap(31.2025, 121.4030));
        assertNotEquals(TeamAreaShareServiceImpl.snap(31.21, 121.4001)[0], TeamAreaShareServiceImpl.snap(31.1995, 121.4001)[0]);
        // 应用拒收的输入服务端也拒收。
        assertNull(TeamAreaShareServiceImpl.snap(85.01, 10));
        assertNull(TeamAreaShareServiceImpl.snap(-85.01, 10));
        assertNull(TeamAreaShareServiceImpl.snap(10, 180.01));
        assertNull(TeamAreaShareServiceImpl.snap(Double.NaN, 10));
        assertNull(TeamAreaShareServiceImpl.snap(10, Double.POSITIVE_INFINITY));
    }

    /** 最小的 x,使 floor(x / step) == index:格线本身(按与服务端同样的浮点算式)。 */
    private static double gridLine(double guess, double step, int index) {
        double x = guess;
        while (Math.floor(x / step) < index) x = Math.nextUp(x);
        while (Math.floor(Math.nextDown(x) / step) >= index) x = Math.nextDown(x);
        assertEquals(index, Math.floor(x / step), 0d);
        return x;
    }

    private static void assertArrayEqualsExact(double[] a, double[] b) {
        assertEquals(a[0], b[0], 0d);
        assertEquals(a[1], b[1], 0d);
    }

    @Test
    void severalPointsStoreOnlyTheNewestSnappedCell() {
        service.consent(1L, 10L, true);
        service.consent(2L, 10L, true);
        List<List<Double>> pts = new ArrayList<>();
        pts.add(Arrays.asList(31.1111, 121.1111));
        pts.add(Arrays.asList(31.2222, 121.2222));
        pts.add(Arrays.asList(31.234567, 121.476543)); // newest usable
        pts.add(Arrays.asList(Double.NaN, 121.0));
        pts.add(Arrays.asList(95.0, 121.0));
        pts.add(Arrays.asList(0.0, 0.0));
        service.sync(1L, 10L, pts, false);
        JSONObject row = JSON.parseObject(String.valueOf(cell(1L)));
        assertEquals(Set.of("lat", "lng", "t"), row.keySet(), "only the centre and the time");
        double[] c = TeamAreaShareServiceImpl.snap(31.234567, 121.476543);
        assertEquals(c[0], row.getDoubleValue("lat"), 0d);
        assertEquals(c[1], row.getDoubleValue("lng"), 0d);
        String all = String.valueOf(redis.writes);
        assertFalse(all.contains("31.234567") || all.contains("121.476543"), "raw position never written");
        assertFalse(all.contains("31.1111") || all.contains("31.2222"), "older points never written");
        service.sync(1L, 10L, at(31.30, 121.50), false);
        double[] next = TeamAreaShareServiceImpl.snap(31.30, 121.50);
        assertEquals(next[0], JSON.parseObject(String.valueOf(cell(1L))).getDoubleValue("lat"), 0d, "overwritten, not appended");
    }

    @Test
    void emptyPointsKeepTheStoredArea() {
        bothShareAndUpload();
        Object before = cell(2L);
        now[0] += 12_000L;
        service.sync(2L, 10L, Collections.emptyList(), false);
        service.sync(2L, 10L, null, false);
        assertEquals(before, cell(2L));
        assertEquals(1, teams(service.sync(1L, 10L, Collections.emptyList(), false)).size());
    }

    // ---------- membership ----------

    @Test
    void notInATeam() {
        service.consent(5L, 10L, true);
        Map<String, Object> out = service.sync(5L, 10L, at(31.2, 121.4), false);
        assertEquals(true, out.get("available"));
        assertEquals(false, out.get("mutual"));
        assertTrue(teams(out).isEmpty());
        assertNull(cell(5L));
    }

    @Test
    void leavingTheTeamTakesEffectAtOnce() {
        bothShareAndUpload();
        teamOf.remove(2L); // 2 left / was removed
        Map<String, Object> me = service.sync(1L, 10L, Collections.emptyList(), false);
        assertEquals(false, me.get("mutual"));
        assertTrue(teams(me).isEmpty());
        Map<String, Object> s = service.state(2L, 10L);
        assertEquals(false, s.get("mutual"));
        assertNull(cell(2L), "the leaver's area is deleted on their next call");
    }

    @Test
    void refundTakesEffectAtOnce() {
        bothShareAndUpload();
        paid.get(10L).remove(2L);
        Map<String, Object> me = service.sync(1L, 10L, Collections.emptyList(), false);
        assertEquals(false, me.get("mutual"));
        assertTrue(teams(me).isEmpty());
        assertEquals(Map.of("available", false), service.state(2L, 10L));
        assertNull(cell(2L));
        assertNull(redis.getCacheObject(TeamAreaShareServiceImpl.consentKey(10L, 2L)));
    }

    @Test
    void eventEndTakesEffectAtOnce() {
        bothShareAndUpload();
        activity.setEndDate(new Date(now[0] - 1L));
        assertEquals(Map.of("available", false), service.sync(1L, 10L, at(31.2, 121.4), false));
        assertNull(cell(1L));
        assertEquals(Map.of("available", false), service.state(2L, 10L));
        assertFalse(anyAreaKey());
    }

    @Test
    void beforeStartUnpaidGuestAndAuthorOffAreUnavailable() {
        assertEquals(false, service.state(6L, 10L).get("available"), "unpaid");
        assertEquals(false, service.state(null, 10L).get("available"));
        assertEquals(false, service.state(0L, 10L).get("available"));
        activity.setStartDate(new Date(now[0] + MIN));
        assertEquals(false, service.consent(1L, 10L, true).get("available"));
        activity.setStartDate(new Date(now[0] - MIN));
        topic.setPublishedThemeRuntimeConfigJson("{\"schemaVersion\":1,\"teamTrail\":false}");
        assertEquals(false, service.consent(1L, 10L, true).get("available"));
        assertFalse(anyAreaKey());
    }

    // ---------- stop ----------

    @Test
    void stopAndFinishedDeleteAndCanBeRepeated() {
        bothShareAndUpload();
        for (int i = 0; i < 2; i++) {
            Map<String, Object> off = service.consent(1L, 10L, false);
            assertEquals(false, off.get("share"));
            assertNull(off.get("expiresAt"));
            assertNull(cell(1L));
        }
        for (int i = 0; i < 2; i++) {
            Map<String, Object> fin = service.sync(2L, 10L, at(31.2, 121.4), true);
            assertEquals(true, fin.get("available"));
            assertEquals(false, fin.get("share"));
            assertTrue(teams(fin).isEmpty());
            assertNull(cell(2L));
            assertNull(redis.getCacheObject(TeamAreaShareServiceImpl.consentKey(10L, 2L)));
        }
    }

    // ---------- stop while a sync is running ----------

    /** 1 的 sync 已过核对、还没写区域时,插进另一个请求;写后不能留下区域,也不能回在分享。 */
    private Map<String, Object> syncRacing(Runnable between) {
        bothShareAndUpload();
        redis.raceKey = TeamAreaShareServiceImpl.cellKey(10L, 1L);
        redis.beforeWrite = between;
        Map<String, Object> out = service.sync(1L, 10L, at(31.2400, 121.4800), false);
        assertNull(redis.beforeWrite, "the race really ran between the check and the write");
        return out;
    }

    @Test
    void stopDuringARunningSyncLeavesNothingStored() {
        Map<String, Object> out = syncRacing(() -> assertEquals(false, service.consent(1L, 10L, false).get("share")));
        assertNull(cell(1L), "stop deletes the area even if a sync was already running");
        assertEquals(false, out.get("share"));
        assertTrue(teams(out).isEmpty());
    }

    @Test
    void finishedDuringARunningSyncLeavesNothingStored() {
        Map<String, Object> out = syncRacing(() -> service.sync(1L, 10L, null, true));
        assertNull(cell(1L));
        assertNull(redis.getCacheObject(TeamAreaShareServiceImpl.consentKey(10L, 1L)));
        assertEquals(false, out.get("share"));
    }

    @Test
    void leavingTheTeamDuringARunningSyncLeavesNothingStored() {
        Map<String, Object> out = syncRacing(() -> teamOf.remove(1L));
        assertNull(cell(1L));
        assertEquals(false, out.get("share"));
        assertTrue(teams(out).isEmpty());
    }

    @Test
    void eventEndDuringARunningSyncLeavesNothingStored() {
        Map<String, Object> out = syncRacing(() -> activity.setEndDate(new Date(now[0] - 1L)));
        assertNull(cell(1L));
        assertEquals(false, out.get("share"));
    }

    @Test
    void redisReadFailingInTheRecheckDeletesTheArea() {
        Map<String, Object> out = syncRacing(() -> redis.failReads = true);
        redis.failReads = false;
        assertNull(cell(1L), "re-check could not read → the area just written is deleted");
        assertEquals(false, out.get("share"));
    }

    @Test
    void redisDownRightAfterTheWriteIsAnErrorNotSharing() {
        bothShareAndUpload();
        redis.raceKey = TeamAreaShareServiceImpl.cellKey(10L, 1L);
        redis.afterWrite = () -> redis.fail = true;
        assertThrows(ServiceException.class, () -> service.sync(1L, 10L, at(31.2400, 121.4800), false),
                "cannot re-check and cannot delete → error, never share=true");
    }

    @Test
    void redisFailureIsNeverASuccessfulStop() {
        bothShareAndUpload();
        redis.fail = true;
        assertThrows(RuntimeException.class, () -> service.consent(1L, 10L, false));
        assertThrows(RuntimeException.class, () -> service.sync(1L, 10L, null, true));
        redis.fail = false;
        redis.keepOnDelete = true; // the delete "succeeds" but nothing was deleted
        ServiceException e = assertThrows(ServiceException.class, () -> service.sync(1L, 10L, null, true));
        assertFalse(e.getMessage().matches(".*\\d+\\.\\d+.*"), "no coordinates in the error");
        redis.keepOnDelete = false;
        assertEquals(false, service.sync(1L, 10L, null, true).get("share"));
    }

    // ---------- logs ----------

    @Test
    void noCoordinatesNamesOrIdsInLogs() {
        bothShareAndUpload();
        service.sync(1L, 10L, at(31.2345, 121.4567), false);
        service.sync(2L, 10L, Collections.emptyList(), false);
        service.consent(2L, 10L, false);
        redis.fail = true;
        try { service.sync(1L, 10L, null, true); } catch (RuntimeException ignored) { }
        redis.fail = false;
        for (ILoggingEvent ev : logs.list) {
            String text = ev.getFormattedMessage() + (ev.getThrowableProxy() == null ? "" : ev.getThrowableProxy().getMessage());
            assertFalse(text.contains("31.2") || text.contains("121.4") || text.contains("玩家") || text.contains("team_area:"), text);
        }
    }
}
