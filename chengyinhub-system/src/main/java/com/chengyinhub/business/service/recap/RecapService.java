package com.chengyinhub.business.service.recap;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.RecapSnapshot;
import com.chengyinhub.business.mapper.RecapMapper;
import com.chengyinhub.business.service.IConsentRecordService;
import com.chengyinhub.common.config.ComplianceProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 回顾故事:本局回顾、本周城市日记、年度报告(docs/api/recap.md)。
 *
 * <p>不变量:
 * <ul>
 *   <li>快照里没有原始坐标或轨迹;位置派生数据(站点序列)只在 trace_json,删除位置记录时整列清空,
 *       且删除时刻之前结束的时段不再生成。</li>
 *   <li>城市日记只展示当前版本同意了「足迹分享」的成员,默认不分享(opt-in)。</li>
 *   <li>分享只下发卡片元数据,不发任何奖励。</li>
 * </ul>
 */
@Service
public class RecapService {
    private static final Logger log = LoggerFactory.getLogger(RecapService.class);

    public static final String GAME = "GAME";
    public static final String WEEK = "WEEK";
    public static final String YEAR = "YEAR";
    public static final String CONSENT_DOC = "privacy_policy";
    public static final String CONSENT_SCENE = "recap_footprint_share";
    static final int SCHEMA_VERSION = 1;
    static final int MAX_PHOTOS_CHOSEN = 9;
    static final int CREW_MEMBER_LIMIT = 50;
    static final int BATCH = 500;

    private final RecapMapper mapper;
    private final RecapFeatureGate gate;
    private final IConsentRecordService consent;
    private final ComplianceProperties compliance;
    private final ZoneId zone;
    private Clock clock = Clock.systemUTC();

    public RecapService(RecapMapper mapper, RecapFeatureGate gate, IConsentRecordService consent,
                        ComplianceProperties compliance, @Value("${recap.time-zone:Asia/Shanghai}") String zone) {
        this.mapper = mapper;
        this.gate = gate;
        this.consent = consent;
        this.compliance = compliance;
        this.zone = ZoneId.of(zone);
    }

    void setClock(Clock clock) { this.clock = clock; }

    Instant now() { return clock.instant(); }

    public ZoneId zone() { return zone; }

    /* ======================= 本局 ======================= */

    public Map<String, Object> game(Long memberId, Long routeSessionId) {
        gate.require();
        requireMember(memberId);
        Map<String, Object> session = routeSessionId == null ? null : mapper.selectRouteSession(routeSessionId);
        if (session == null || !memberId.equals(toLong(session.get("memberId")))) {
            throw new RecapException("NOT_FOUND", "没有找到这一局");
        }
        if (num(session.get("status")) != 1 || session.get("completedAt") == null) {
            throw new RecapException("NOT_FINISHED", "走完这一局才有回顾");
        }
        RecapSnapshot snap = mapper.selectSnapshot(memberId, GAME, gameKey(routeSessionId));
        if (snap == null) snap = computeGame(session);
        return view(snap);
    }

    public Map<String, Object> games(Long memberId, Integer limit) {
        gate.require();
        requireMember(memberId);
        int n = limit == null ? 20 : Math.max(1, Math.min(50, limit));
        List<Map<String, Object>> items = new ArrayList<>();
        for (RecapSnapshot s : mapper.selectRecentGames(memberId, n)) items.add(view(s));
        return Map.of("items", items);
    }

    static String gameKey(Long sessionId) {
        return "route:" + sessionId;
    }

    /** 由一局完成事实算 GAME 快照并落库(幂等)。 */
    RecapSnapshot computeGame(Map<String, Object> session) {
        Long memberId = toLong(session.get("memberId"));
        Long sessionId = toLong(session.get("id"));
        Instant started = RecapCalculator.fromDb(session.get("createTime"));
        Instant finished = RecapCalculator.fromDb(session.get("completedAt"));
        if (started == null || started.isAfter(finished)) started = finished;
        List<Map<String, Object>> stations = mapper.selectSessionStations(memberId, List.of(sessionId));
        long distance = RecapCalculator.stationDistanceMeters(stations);
        LocalDateTime s = RecapCalculator.toDb(started);
        LocalDateTime e = RecapCalculator.toDb(finished.plusSeconds(1));
        int roamStamps = mapper.countRoamStamps(memberId, s, e);
        Integer passportStamps = gate.passportOn()
                ? mapper.countPassportStamps(memberId, RecapCalculator.toUtc(started), RecapCalculator.toUtc(finished.plusSeconds(1)))
                : null;
        List<Instant> times = new ArrayList<>();
        for (Map<String, Object> st : stations) times.add(RecapCalculator.fromDb(st.get("arrivedAt")));
        times.add(finished);

        Map<String, Object> p = new LinkedHashMap<>();
        p.put("kind", GAME);
        p.put("routeSessionId", sessionId);
        p.put("topicId", toLong(session.get("topicId")));
        p.put("topicTitle", session.get("topicTitle"));
        p.put("startedAt", RecapCalculator.iso(started));
        p.put("finishedAt", RecapCalculator.iso(finished));
        p.put("durationSec", Math.max(0, finished.getEpochSecond() - started.getEpochSecond()));
        p.put("stations", Map.of("count", stations.size()));
        Map<String, Object> stamps = new LinkedHashMap<>();
        stamps.put("roamStamps", roamStamps);
        stamps.put("passportStamps", passportStamps);
        p.put("stamps", stamps);
        p.put("photos", photoRefs(mapper.selectApprovedPhotos(memberId, s, e, 9)));
        p.put("distanceM", distance);
        p.put("distanceSource", "STATION_TO_STATION");
        int stampTotal = roamStamps + (passportStamps == null ? 0 : passportStamps);
        p.put("persona", RecapCalculator.persona(GAME, times, zone, distance, stampTotal, stations.size()));
        Object title = session.get("topicTitle");
        p.put("share", RecapCalculator.share(title == null ? "本局回顾" : String.valueOf(title), "城瘾 · 本局回顾"));

        Map<String, Object> trace = null;
        if (!purgedFor(memberId, finished)) {
            List<Map<String, Object>> seq = new ArrayList<>();
            for (Map<String, Object> st : stations) {
                Map<String, Object> v = new LinkedHashMap<>();
                v.put("nodeId", toLong(st.get("nodeId")));
                v.put("name", st.get("name"));
                v.put("arrivedAt", RecapCalculator.iso(RecapCalculator.fromDb(st.get("arrivedAt"))));
                seq.add(v);
            }
            trace = Map.of("stations", seq);
        }
        return save(memberId, GAME, gameKey(sessionId), sessionId, started, finished, p, trace);
    }

    /* ======================= 本周 ======================= */

    public Map<String, Object> week(Long memberId, String weekKey) {
        gate.require();
        requireMember(memberId);
        RecapCalculator.Period period = finishedWeek(weekKey);
        RecapSnapshot snap = mapper.selectSnapshot(memberId, WEEK, period.key());
        if (snap == null) snap = computeWeek(memberId, period);
        return view(snap);
    }

    RecapCalculator.Period finishedWeek(String weekKey) {
        String key = weekKey == null || weekKey.isBlank() ? RecapCalculator.lastFinishedWeek(now(), zone) : weekKey.trim();
        RecapCalculator.Period period = RecapCalculator.week(key, zone);
        if (period == null) throw new RecapException("BAD_PERIOD", "周的格式应为 2026-W51");
        if (now().isBefore(period.end())) throw new RecapException("NOT_READY", "这一周还没结束",
                Map.of("readyAt", RecapCalculator.iso(period.end())));
        return period;
    }

    RecapSnapshot computeWeek(Long memberId, RecapCalculator.Period period) {
        Aggregate a = aggregate(memberId, period, 30);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("kind", WEEK);
        p.put("week", period.key());
        a.fill(p);
        boolean[] days = RecapCalculator.activeDays(a.times, period, zone);
        p.put("activeDays", toList(days));
        p.put("photos", a.photos);
        p.put("persona", RecapCalculator.persona(WEEK, a.times, zone, a.distance, a.stamps(), a.stations));
        p.put("share", RecapCalculator.share("本周城市日记", "城瘾 · " + period.key()));
        Map<String, Object> trace = purgedFor(memberId, period.end()) ? null : a.trace();
        return save(memberId, WEEK, period.key(), null, period.start(), period.end(), p, trace);
    }

    public Map<String, Object> choosePhotos(Long memberId, String weekKey, List<Long> ids) {
        gate.require();
        requireMember(memberId);
        RecapCalculator.Period period = finishedWeek(weekKey);
        Set<Long> chosen = new LinkedHashSet<>(ids == null ? List.of() : ids);
        if (chosen.size() > MAX_PHOTOS_CHOSEN) throw new RecapException("TOO_MANY", "最多选 " + MAX_PHOTOS_CHOSEN + " 张");
        Set<Long> allowed = new LinkedHashSet<>();
        for (Map<String, Object> row : mapper.selectApprovedPhotos(memberId, RecapCalculator.toDb(period.start()),
                RecapCalculator.toDb(period.end()), 200)) {
            allowed.add(toLong(row.get("id")));
        }
        if (!allowed.containsAll(chosen)) throw new RecapException("BAD_PHOTO", "只能选这一周自己拍的、已通过审核的照片");
        if (mapper.selectSnapshot(memberId, WEEK, period.key()) == null) computeWeek(memberId, period);
        mapper.updatePhotoChoice(memberId, period.key(), JSON.toJSONString(new ArrayList<>(chosen)));
        return view(mapper.selectSnapshot(memberId, WEEK, period.key()));
    }

    /* ======================= 城市日记 ======================= */

    public Map<String, Object> crew(Long viewerId, String groupType, Long groupId, String weekKey) {
        gate.require();
        requireMember(viewerId);
        RecapCalculator.Period period = finishedWeek(weekKey);
        Map<String, Object> group;
        List<Long> memberIds;
        if ("CLUB".equals(groupType)) {
            group = groupId == null ? null : mapper.selectClubForMember(groupId, viewerId);
            memberIds = group == null || group.isEmpty() ? List.of() : mapper.selectClubMemberIds(groupId, CREW_MEMBER_LIMIT * 4);
        } else if ("TEAM".equals(groupType)) {
            group = groupId == null ? null : mapper.selectTeamForMember(groupId, viewerId);
            memberIds = group == null || group.isEmpty() ? List.of() : mapper.selectTeamMemberIds(groupId, CREW_MEMBER_LIMIT);
        } else {
            throw new RecapException("BAD_REQUEST", "分组类型只能是 CLUB 或 TEAM");
        }
        if (group == null || group.isEmpty()) throw new RecapException("NOT_FOUND", "没有找到这个分组");

        List<Long> sharing = new ArrayList<>();
        for (Long id : memberIds) {
            if (sharing.size() >= CREW_MEMBER_LIMIT) break;
            if (isSharing(id)) sharing.add(id);
        }
        Map<Long, RecapSnapshot> snaps = new HashMap<>();
        if (!sharing.isEmpty()) {
            for (RecapSnapshot s : mapper.selectSnapshotsByMembers(sharing, WEEK, period.key())) snaps.put(s.getMemberId(), s);
        }
        Map<Long, Map<String, Object>> cards = new HashMap<>();
        if (!sharing.isEmpty()) {
            for (Map<String, Object> c : mapper.selectMemberCards(sharing)) cards.put(toLong(c.get("memberId")), c);
        }
        List<Map<String, Object>> members = new ArrayList<>();
        int stations = 0;
        int stamps = 0;
        long distance = 0;
        boolean[] days = new boolean[7];
        for (Long id : sharing) {
            RecapSnapshot s = snaps.get(id);
            if (s == null) continue;
            JSONObject p = JSON.parseObject(s.getPayloadJson());
            JSONObject trace = s.getTraceJson() == null ? null : JSON.parseObject(s.getTraceJson());
            Map<String, Object> card = cards.getOrDefault(id, Map.of());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("memberId", id);
            m.put("nickname", card.get("nickname"));
            m.put("avatar", card.get("avatar"));
            m.put("stations", p.getIntValue("stations"));
            m.put("stamps", p.getIntValue("stamps"));
            JSONArray act = p.getJSONArray("activeDays");
            m.put("activeDays", act);
            m.put("places", placeNames(trace));
            m.put("photos", chosenPhotos(s.getPhotoChoiceJson()));
            members.add(m);
            stations += p.getIntValue("stations");
            stamps += p.getIntValue("stamps");
            distance += p.getLongValue("distanceM");
            for (int i = 0; act != null && i < Math.min(7, act.size()); i++) days[i] |= act.getBooleanValue(i);
        }
        Map<String, Object> g = new LinkedHashMap<>();
        g.put("type", groupType);
        g.put("id", groupId);
        g.put("name", group.get("name"));
        g.put("memberCount", num(group.get("memberCount")));
        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("stations", stations);
        totals.put("stamps", stamps);
        totals.put("distanceM", distance);
        totals.put("activeDays", toList(days));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("group", g);
        data.put("week", period.key());
        data.put("viewerSharing", isSharing(viewerId));
        data.put("sharingCount", sharing.size());
        data.put("totals", totals);
        data.put("members", members);
        return data;
    }

    private static List<Object> placeNames(JSONObject trace) {
        List<Object> out = new ArrayList<>();
        if (trace == null) return out;
        for (String key : new String[] {"stations", "places"}) {
            JSONArray list = trace.getJSONArray(key);
            if (list == null) continue;
            for (int i = 0; i < list.size() && out.size() < 20; i++) {
                Object name = list.getJSONObject(i).get("name");
                if (name != null && !out.contains(name)) out.add(name);
            }
        }
        return out;
    }

    private static List<Map<String, Object>> chosenPhotos(String json) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (json == null) return out;
        for (Object id : JSON.parseArray(json)) out.add(Map.of("kind", "ROAM_STAMP", "id", ((Number) id).longValue()));
        return out;
    }

    /* ======================= 同意与删除 ======================= */

    boolean isSharing(Long memberId) {
        String version = compliance.versionOf(CONSENT_DOC);
        return version != null && consent.hasCurrentAgreement(memberId, CONSENT_DOC, CONSENT_SCENE, version);
    }

    public Map<String, Object> consentState(Long memberId) {
        gate.require();
        requireMember(memberId);
        var latest = consent.latest(memberId, CONSENT_DOC, CONSENT_SCENE);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sharing", isSharing(memberId));
        data.put("updatedAt", latest == null || latest.getOccurredAt() == null ? null
                : RecapCalculator.iso(RecapCalculator.fromDb(latest.getOccurredAt())));
        return data;
    }

    public Map<String, Object> setConsent(Long memberId, Boolean share, String requestId, String ip) {
        gate.require();
        requireMember(memberId);
        if (share == null || requestId == null || !requestId.matches("[A-Za-z0-9_\\-]{8,64}")) {
            throw new RecapException("BAD_REQUEST", "参数缺失");
        }
        String version = compliance.versionOf(CONSENT_DOC);
        if (version == null || version.isBlank()) throw new IllegalStateException("隐私政策版本未配置");
        var prior = consent.byRequestId(memberId, requestId);
        if (prior == null) {
            consent.record(memberId, CONSENT_DOC, version, CONSENT_SCENE, share ? "AGREE" : "REVOKE", requestId, ip);
        } else if (!CONSENT_SCENE.equals(prior.getScene()) || !(share ? "AGREE" : "REVOKE").equals(prior.getEventType())) {
            throw new RecapException("BAD_REQUEST", "请求标识已被其他授权使用");
        }
        return consentState(memberId);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> deleteLocationHistory(Long memberId, String ip) {
        gate.require();
        requireMember(memberId);
        Instant at = now();
        int purged = mapper.purgeTraces(memberId);
        mapper.upsertPurgedAt(memberId, RecapCalculator.toUtc(at));
        if (isSharing(memberId)) {
            String version = compliance.versionOf(CONSENT_DOC);
            consent.record(memberId, CONSENT_DOC, version, CONSENT_SCENE, "REVOKE",
                    "recap-purge-" + memberId + "-" + at.toEpochMilli(), ip);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("purgedSnapshots", purged);
        data.put("purgedAt", RecapCalculator.iso(at));
        return data;
    }

    /** 时段在删除水位之前结束 → 不再生成足迹。 */
    boolean purgedFor(Long memberId, Instant periodEnd) {
        LocalDateTime at = mapper.selectPurgedAt(memberId);
        return at != null && !periodEnd.isAfter(RecapCalculator.fromUtc(at));
    }

    /* ======================= 年度 ======================= */

    public Map<String, Object> year(Long memberId, Integer year) {
        gate.require();
        requireMember(memberId);
        int y = year == null ? now().atZone(zone).getYear() : year;
        if (y < 2020 || y > 2100) throw new RecapException("BAD_PERIOD", "年份不对");
        Instant ready = RecapCalculator.yearReadyAt(y, zone);
        if (now().isBefore(ready)) {
            throw new RecapException("NOT_READY", "年度报告还在准备中", Map.of("readyAt", RecapCalculator.iso(ready)));
        }
        RecapSnapshot snap = mapper.selectSnapshot(memberId, YEAR, String.valueOf(y));
        if (snap == null) snap = computeYear(memberId, y);
        return view(snap);
    }

    RecapSnapshot computeYear(Long memberId, int y) {
        RecapCalculator.Period period = RecapCalculator.year(y, zone);
        // 年报在 12 月 28 日开放:年末几天的数据随每小时任务重算补进来,直到跨年。
        Aggregate a = aggregate(memberId, period, 0);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("kind", YEAR);
        p.put("year", y);
        a.fill(p);
        p.put("few", a.games < 3 && a.stamps() < 5);
        p.put("clubs", mapper.countClubsJoined(memberId, RecapCalculator.toDb(period.end())));
        p.put("activeDays", RecapCalculator.distinctDays(a.times, zone));
        p.put("topMonth", RecapCalculator.topMonth(a.times, zone));
        Map<String, Object> firsts = new LinkedHashMap<>();
        Map<String, Object> first = a.sessions.isEmpty() ? null : a.sessions.get(0);
        firsts.put("firstGameAt", first == null ? null : RecapCalculator.iso(RecapCalculator.fromDb(first.get("completedAt"))));
        firsts.put("firstGameTitle", first == null ? null : first.get("topicTitle"));
        LocalDateTime firstStamp = mapper.selectFirstRoamStampAt(memberId, RecapCalculator.toDb(period.start()), RecapCalculator.toDb(period.end()));
        firsts.put("firstStampAt", RecapCalculator.iso(RecapCalculator.fromDb(firstStamp)));
        p.put("firsts", firsts);
        p.put("persona", RecapCalculator.persona(YEAR, a.times, zone, a.distance, a.stamps(), a.stations));
        p.put("share", RecapCalculator.share(y + " 城市年报", "城瘾 · 年度报告"));
        return save(memberId, YEAR, period.key(), null, period.start(), period.end(), p, null);
    }

    /* ======================= 任务 ======================= */

    /** 每小时:补最近 7 天完成的局、上一周、(12-28 起)今年。开关关时什么都不做。返回写入条数。 */
    public int runJob() {
        if (!gate.on()) return 0;
        int n = 0;
        Instant now = now();
        for (Long id : mapper.selectSessionsWithoutRecap(RecapCalculator.toDb(now.minus(7, ChronoUnit.DAYS)), BATCH)) {
            try {
                Map<String, Object> s = mapper.selectRouteSession(id);
                if (s != null && s.get("completedAt") != null) {
                    computeGame(s);
                    n++;
                }
            } catch (RuntimeException e) {
                log.warn("recap game failed sessionId={}", id, e);
            }
        }
        RecapCalculator.Period week = RecapCalculator.week(RecapCalculator.lastFinishedWeek(now, zone), zone);
        n += runPeriod(WEEK, week, m -> computeWeek(m, week));
        int y = now.atZone(zone).getYear();
        if (!now.isBefore(RecapCalculator.yearReadyAt(y, zone))) {
            RecapCalculator.Period year = RecapCalculator.year(y, zone);
            n += runPeriod(YEAR, year, m -> computeYear(m, y));
        }
        return n;
    }

    private int runPeriod(String kind, RecapCalculator.Period period, java.util.function.Consumer<Long> compute) {
        int n = 0;
        for (Long memberId : mapper.selectActiveMembersWithoutSnapshot(kind, period.key(),
                RecapCalculator.toDb(period.start()), RecapCalculator.toDb(period.end()), BATCH)) {
            try {
                compute.accept(memberId);
                n++;
            } catch (RuntimeException e) {
                log.warn("recap {} failed memberId={} period={}", kind, memberId, period.key(), e);
            }
        }
        return n;
    }

    /* ======================= 聚合与落库 ======================= */

    /** 一个时段的跨来源聚合。photoLimit=0 不取照片。 */
    final class Aggregate {
        List<Map<String, Object>> sessions;
        int games;
        int stations;
        int roamPois;
        int roamStamps;
        Integer passportStamps;
        int fogTiles;
        long distance;
        List<Instant> times = new ArrayList<>();
        List<Map<String, Object>> photos = new ArrayList<>();
        List<Map<String, Object>> stationTrace = new ArrayList<>();
        List<Map<String, Object>> placeTrace = new ArrayList<>();

        int stamps() { return roamStamps + (passportStamps == null ? 0 : passportStamps); }

        void fill(Map<String, Object> p) {
            p.put("games", games);
            p.put("stations", stations);
            p.put("roamPois", roamPois);
            p.put("stamps", stamps());
            p.put("roamStamps", roamStamps);
            p.put("passportStamps", passportStamps);
            p.put("fogTiles", fogTiles);
            p.put("distanceM", distance);
            p.put("distanceSource", "STATION_TO_STATION+ROAM_SESSION");
        }

        Map<String, Object> trace() {
            return Map.of("stations", stationTrace, "places", placeTrace);
        }
    }

    Aggregate aggregate(Long memberId, RecapCalculator.Period period, int photoLimit) {
        LocalDateTime s = RecapCalculator.toDb(period.start());
        LocalDateTime e = RecapCalculator.toDb(period.end());
        Aggregate a = new Aggregate();
        a.sessions = mapper.selectCompletedSessions(memberId, s, e);
        a.games = a.sessions.size();
        List<Long> ids = new ArrayList<>();
        for (Map<String, Object> row : a.sessions) ids.add(toLong(row.get("id")));
        long stationDistance = 0;
        Set<Long> nodes = new LinkedHashSet<>();
        if (!ids.isEmpty()) {
            Map<Long, List<Map<String, Object>>> bySession = new LinkedHashMap<>();
            for (Map<String, Object> st : mapper.selectSessionStations(memberId, ids)) {
                bySession.computeIfAbsent(toLong(st.get("sessionId")), k -> new ArrayList<>()).add(st);
                Long node = toLong(st.get("nodeId"));
                if (nodes.add(node) && a.stationTrace.size() < 50) {
                    a.stationTrace.add(Map.of("nodeId", node, "name", String.valueOf(st.get("name"))));
                }
            }
            for (List<Map<String, Object>> list : bySession.values()) stationDistance += RecapCalculator.stationDistanceMeters(list);
        }
        a.stations = nodes.size();
        a.roamPois = mapper.countPoiFound(memberId, s, e);
        for (Map<String, Object> poi : mapper.selectPoiFound(memberId, s, e, 50)) {
            a.placeTrace.add(Map.of("poiId", toLong(poi.get("poiId")), "name", String.valueOf(poi.get("name"))));
        }
        a.roamStamps = mapper.countRoamStamps(memberId, s, e);
        a.passportStamps = gate.passportOn()
                ? mapper.countPassportStamps(memberId, RecapCalculator.toUtc(period.start()), RecapCalculator.toUtc(period.end()))
                : null;
        a.fogTiles = mapper.countFogTiles(memberId, s, e);
        Long roam = mapper.sumRoamDistance(memberId, s, e);
        a.distance = stationDistance + (roam == null ? 0 : roam);
        for (LocalDateTime t : mapper.selectActivityTimes(memberId, s, e, 5000)) a.times.add(RecapCalculator.fromDb(t));
        if (photoLimit > 0) a.photos = photoRefs(mapper.selectApprovedPhotos(memberId, s, e, photoLimit));
        return a;
    }

    private RecapSnapshot save(Long memberId, String kind, String key, Long sourceId, Instant start, Instant end,
                               Map<String, Object> payload, Map<String, Object> trace) {
        RecapSnapshot snap = new RecapSnapshot();
        snap.setMemberId(memberId);
        snap.setKind(kind);
        snap.setPeriodKey(key);
        snap.setSourceId(sourceId);
        snap.setTimeZone(zone.getId());
        snap.setPeriodStartUtc(RecapCalculator.toUtc(start));
        snap.setPeriodEndUtc(RecapCalculator.toUtc(end));
        snap.setSchemaVersion(SCHEMA_VERSION);
        snap.setPayloadJson(JSON.toJSONString(payload));
        snap.setTraceJson(trace == null ? null : JSON.toJSONString(trace));
        snap.setComputedAtUtc(RecapCalculator.toUtc(now()));
        mapper.upsertSnapshot(snap);
        RecapSnapshot stored = mapper.selectSnapshot(memberId, kind, key);
        return stored == null ? snap : stored;
    }

    /** 读视图:payload + trace(可能为 null)+ photoChoice + 时区与计算时间。 */
    static Map<String, Object> view(RecapSnapshot s) {
        Map<String, Object> v = new LinkedHashMap<>(JSON.parseObject(s.getPayloadJson()));
        v.put("trace", s.getTraceJson() == null ? null : JSON.parseObject(s.getTraceJson()));
        if (WEEK.equals(s.getKind())) {
            v.put("photoChoice", s.getPhotoChoiceJson() == null ? List.of() : JSON.parseArray(s.getPhotoChoiceJson()));
        }
        v.put("timeZone", s.getTimeZone());
        v.put("computedAt", RecapCalculator.iso(RecapCalculator.fromUtc(s.getComputedAtUtc())));
        return v;
    }

    private static List<Map<String, Object>> photoRefs(List<Map<String, Object>> rows) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) out.add(Map.of("kind", "ROAM_STAMP", "id", toLong(r.get("id"))));
        return out;
    }

    private static List<Boolean> toList(boolean[] days) {
        List<Boolean> out = new ArrayList<>();
        for (boolean d : days) out.add(d);
        return out;
    }

    static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new RecapException("UNAUTHORIZED", "请先登录");
    }

    static int num(Object o) {
        return o instanceof Number n ? n.intValue() : 0;
    }

    static Long toLong(Object o) {
        return o instanceof Number n ? n.longValue() : null;
    }
}
