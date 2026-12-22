package com.chengyinhub.business.service.passport;

import com.alibaba.fastjson2.JSON;
import com.chengyinhub.business.access.merchant.IMerchantAccessService;
import com.chengyinhub.business.access.merchant.MerchantAccessContext;
import com.chengyinhub.business.access.merchant.MerchantPermission;
import com.chengyinhub.business.domain.BusinessAuditEvent;
import com.chengyinhub.business.domain.PassportSet;
import com.chengyinhub.business.domain.PassportSetReward;
import com.chengyinhub.business.domain.PassportSetStation;
import com.chengyinhub.business.domain.PassportStamp;
import com.chengyinhub.business.mapper.BusinessAuditEventMapper;
import com.chengyinhub.business.mapper.PassportMapper;
import com.chengyinhub.business.service.support.ArriveLocationGuardPolicy;
import com.chengyinhub.common.utils.GeoDistanceUtils;
import com.chengyinhub.common.utils.geo.CoordSys;
import com.chengyinhub.common.utils.geo.GeoCoordinates;
import com.chengyinhub.common.utils.geo.Wgs84Point;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 护照 2.0 季节印章:读册、到站盖章、商家彩色版(docs/api/passport.md)。
 *
 * <p>不变量:
 * <ul>
 *   <li>基础印章只靠到站(服务端围栏)+ 站牌码,永远免费。一人一站一枚(uk_passport_stamp_member_station)。</li>
 *   <li>集齐只看非隐藏站的基础印章。彩色版是纪念,不计入集齐,也不影响奖励档位。</li>
 *   <li>不存玩家坐标,只存判定距离与精度。</li>
 * </ul>
 */
@Service
public class PassportService {
    private static final Logger log = LoggerFactory.getLogger(PassportService.class);

    public static final String BASE = "BASE";
    public static final String MERCHANT = "MERCHANT";
    public static final int DEFAULT_RADIUS_M = 50;
    /** 与到店守卫同一基线:缺精度按 80 米算,精度差于 80 米不判。 */
    public static final double MAX_ACCURACY_M = ArriveLocationGuardPolicy.MISSING_ACCURACY_METERS;
    public static final long COLOUR_CODE_TTL_MINUTES = 10;

    private final PassportMapper mapper;
    private final PassportFeatureGate gate;
    private final IMerchantAccessService merchantAccess;
    private final BusinessAuditEventMapper audit;
    private final String secret;
    private Clock clock = Clock.systemUTC();

    public PassportService(PassportMapper mapper, PassportFeatureGate gate, IMerchantAccessService merchantAccess,
                           BusinessAuditEventMapper audit,
                           @Value("${verify.dyncode-secret:${token.secret}}") String secret) {
        this.mapper = mapper;
        this.gate = gate;
        this.merchantAccess = merchantAccess;
        this.audit = audit;
        this.secret = secret;
    }

    /** 测试注入固定时钟。 */
    void setClock(Clock clock) { this.clock = clock; }

    Instant now() { return clock.instant(); }

    LocalDateTime nowUtc() { return LocalDateTime.ofInstant(now(), ZoneOffset.UTC); }

    /* ======================= 读 ======================= */

    public Map<String, Object> listSets(Long memberId, String cityCode) {
        gate.require();
        requireMember(memberId);
        List<PassportSet> sets = mapper.selectVisibleSets(memberId, blankToNull(cityCode));
        List<Long> ids = new ArrayList<>();
        for (PassportSet s : sets) ids.add(s.getId());
        Map<Long, Map<String, Object>> totals = ids.isEmpty() ? Collections.emptyMap()
                : bySet(mapper.countStationsBySets(ids));
        Map<Long, Map<String, Object>> mine = ids.isEmpty() ? Collections.emptyMap()
                : bySet(mapper.countMemberBaseBySets(memberId, ids));
        List<Map<String, Object>> items = new ArrayList<>();
        for (PassportSet s : sets) {
            Map<String, Object> item = setView(s);
            Map<String, Object> t = totals.getOrDefault(s.getId(), Collections.emptyMap());
            Map<String, Object> m = mine.getOrDefault(s.getId(), Collections.emptyMap());
            int total = num(t.get("total"));
            int got = num(m.get("got"));
            item.put("total", total);
            item.put("got", got);
            item.put("hasHidden", num(t.get("hiddenTotal")) > 0);
            item.put("hiddenFound", num(m.get("hiddenGot")) > 0);
            item.put("completed", total > 0 && got >= total);
            items.add(item);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", items);
        return data;
    }

    public Map<String, Object> setDetail(Long memberId, Long setId) {
        gate.require();
        requireMember(memberId);
        PassportSet set = visibleSet(memberId, setId);
        List<PassportSetStation> stations = mapper.selectStationsBySet(set.getId());
        List<PassportStamp> stamps = mapper.selectMemberStampsInSet(memberId, set.getId());
        Map<Long, Long> collectors = new HashMap<>();
        for (Map<String, Object> row : mapper.countCollectorsBySet(set.getId())) {
            collectors.put(toLong(row.get("stationId")), toLong(row.get("n")));
        }
        Map<String, PassportStamp> owned = index(stamps);
        List<Long> merchantIds = new ArrayList<>();
        for (PassportSetStation st : stations) if (st.getMerchantId() != null) merchantIds.add(st.getMerchantId());
        Map<Long, Map<String, Object>> merchants = merchants(merchantIds);

        List<Map<String, Object>> stationViews = new ArrayList<>();
        Map<String, Object> hidden = null;
        ZoneId zone = zone(set);
        for (PassportSetStation st : stations) {
            PassportStamp base = owned.get(key(st.getId(), BASE));
            long count = collectors.getOrDefault(st.getId(), 0L);
            if (isHidden(st)) {
                hidden = new LinkedHashMap<>();
                hidden.put("stationId", st.getId());
                hidden.put("found", base != null);
                hidden.put("glyph", base != null ? st.getGlyph() : "?");
                hidden.put("name", base != null ? st.getName() : null);
                hidden.put("hint", st.getHint());
                hidden.put("collectors", count);
                hidden.put("activeNow", hiddenActive(st, zone));
                if (base != null) hidden.put("earnedAt", iso(base.getEarnedAtUtc()));
                continue;
            }
            Map<String, Object> v = stationView(st);
            v.put("got", base != null);
            v.put("earnedAt", base == null ? null : iso(base.getEarnedAtUtc()));
            v.put("collectors", count);
            if (st.getMerchantId() != null) {
                PassportStamp colour = owned.get(key(st.getId(), MERCHANT));
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("merchantId", st.getMerchantId());
                m.put("name", merchants.getOrDefault(st.getMerchantId(), Collections.emptyMap()).get("name"));
                m.put("tone1", st.getMerchantTone1());
                m.put("tone2", st.getMerchantTone2());
                m.put("unlocked", colour != null);
                m.put("colourEarnedAt", colour == null ? null : iso(colour.getEarnedAtUtc()));
                v.put("merchant", m);
            } else {
                v.put("merchant", null);
            }
            stationViews.add(v);
        }
        Progress progress = Progress.of(stations, stamps);
        List<Map<String, Object>> rewards = new ArrayList<>();
        for (PassportSetReward r : mapper.selectRewardsBySet(set.getId())) rewards.add(rewardView(r, progress));

        Map<String, Object> data = new LinkedHashMap<>();
        Map<String, Object> setView = setView(set);
        setView.put("total", progress.total);
        data.put("set", setView);
        data.put("progress", progress.view());
        data.put("stations", stationViews);
        data.put("hidden", hidden);
        data.put("rewards", rewards);
        return data;
    }

    /* ======================= 盖章 ======================= */

    /** 盖基础印章的请求。坐标只用于这一次判定,不落库。 */
    public record EarnRequest(Long stationId, String plateCode, Double lat, Double lng, String coordSystem,
                              Double accuracyM, String idemKey) { }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> earn(Long memberId, EarnRequest req) {
        gate.require();
        requireMember(memberId);
        if (req == null || req.stationId() == null) throw new PassportException("NOT_FOUND", "站点不存在");
        String idem = idemKey(req.idemKey());
        PassportSetStation station = mapper.selectStationById(req.stationId());
        PassportSet set = station == null ? null : mapper.selectSetById(station.getSetId());
        if (station == null || set == null || !"LIVE".equals(set.getStatus())) {
            throw new PassportException("NOT_FOUND", "站点不存在");
        }
        if (idem != null) {
            PassportStamp prior = mapper.selectStampByIdem(memberId, idem);
            if (prior != null) return replay(memberId, set, station, prior);
        }
        PassportStamp existing = mapper.selectStamp(memberId, station.getId(), BASE);
        if (existing != null) return replay(memberId, set, station, existing);
        if (!"LIVE".equals(phase(set))) throw new PassportException("SET_NOT_ACTIVE", "这一季已经结束");

        int distance = judgeArrival(station, req);
        if (!PassportCodes.plateMatches(req.plateCode(), station.getPlateCodeSha256())) {
            throw new PassportException("BAD_PLATE_CODE", "这个码不是这一站的");
        }
        if (isHidden(station) && !hiddenActive(station, zone(set))) {
            throw new PassportException("HIDDEN_NOT_ACTIVE", "还没出现");
        }

        List<PassportSetStation> stations = mapper.selectStationsBySet(set.getId());
        List<PassportStamp> before = mapper.selectMemberStampsInSet(memberId, set.getId());
        Progress was = Progress.of(stations, before);

        PassportStamp stamp = new PassportStamp();
        stamp.setMemberId(memberId);
        stamp.setSetId(set.getId());
        stamp.setStationId(station.getId());
        stamp.setVariant(BASE);
        stamp.setSource("ARRIVAL_SCAN");
        stamp.setEarnedAtUtc(nowUtc());
        stamp.setDistanceM(distance);
        stamp.setAccuracyM(req.accuracyM() == null ? null : (int) Math.round(req.accuracyM()));
        stamp.setIdemKey(idem);
        try {
            mapper.insertStamp(stamp);
        } catch (DuplicateKeyException dup) {
            // 两把唯一键都会撞:先认「这一站已经有了」,再认「这个幂等键已经用过」,都不是才往上抛。
            PassportStamp winner = mapper.selectStamp(memberId, station.getId(), BASE);
            if (winner == null && idem != null) winner = mapper.selectStampByIdem(memberId, idem);
            if (winner == null) throw dup;
            return replay(memberId, set, station, winner);
        }

        List<PassportStamp> after = new ArrayList<>(before);
        after.add(stamp);
        Progress now = Progress.of(stations, after);
        LocalDateTime at = stamp.getEarnedAtUtc();
        if (now.completed) mapper.insertBadgeIgnore(memberId, "passport:" + set.getSetCode(), set.getId(), at);
        if (now.gold()) mapper.insertBadgeIgnore(memberId, "passport:" + set.getSetCode() + ":gold", set.getId(), at);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("already", false);
        data.put("stamp", stampView(stamp));
        data.put("progress", now.view());
        data.put("newlyCompleted", now.completed && !was.completed);
        data.put("newlyGold", now.gold() && !was.gold());
        return data;
    }

    /** 到站判定:返回整数米距离;不通过抛对应 errorCode。 */
    int judgeArrival(PassportSetStation station, EarnRequest req) {
        CoordSys sys = CoordSys.parse(req.coordSystem());
        if (sys == null) throw new PassportException("LOCATION_REQUIRED", "需要定位才能盖章");
        GeoCoordinates.Parsed parsed = GeoCoordinates.parse(req.lng(), req.lat(), sys);
        if (!parsed.clean()) throw new PassportException("LOCATION_REQUIRED", "需要定位才能盖章");
        double accuracy = req.accuracyM() == null ? MAX_ACCURACY_M : req.accuracyM();
        if (!Double.isFinite(accuracy) || accuracy < 0) throw new PassportException("LOCATION_REQUIRED", "需要定位才能盖章");
        Wgs84Point at = parsed.point();
        double meters = GeoDistanceUtils.haversineMeters(at.lat(), at.lng(),
                station.getLat().doubleValue(), station.getLng().doubleValue());
        int distance = (int) Math.round(meters);
        if (accuracy > MAX_ACCURACY_M) {
            throw new PassportException("ACCURACY_LOW", "定位不够准，再走近一点", Map.of("distanceM", distance));
        }
        int radius = station.getRadiusM() == null || station.getRadiusM() <= 0 ? DEFAULT_RADIUS_M : station.getRadiusM();
        if (!Double.isFinite(meters) || meters > radius) {
            throw new PassportException("TOO_FAR", "进入站点 " + radius + " 米内才能盖章",
                    Map.of("distanceM", distance, "radiusM", radius));
        }
        return distance;
    }

    private Map<String, Object> replay(Long memberId, PassportSet set, PassportSetStation station, PassportStamp prior) {
        if (!station.getId().equals(prior.getStationId()) || !BASE.equals(prior.getVariant())) {
            throw new PassportException("IDEM_REUSED", "请求编号已用于其他印章");
        }
        Progress p = Progress.of(mapper.selectStationsBySet(set.getId()), mapper.selectMemberStampsInSet(memberId, set.getId()));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("already", true);
        data.put("stamp", stampView(prior));
        data.put("progress", p.view());
        data.put("newlyCompleted", false);
        data.put("newlyGold", false);
        return data;
    }

    /* ======================= 商家彩色版 ======================= */

    public Map<String, Object> colourCode(Long memberId, Long stationId) {
        gate.require();
        requireMember(memberId);
        PassportSetStation station = stationId == null ? null : mapper.selectStationById(stationId);
        PassportSet set = station == null ? null : mapper.selectSetById(station.getSetId());
        if (station == null || set == null || !"LIVE".equals(set.getStatus())) throw new PassportException("NOT_FOUND", "站点不存在");
        if (station.getMerchantId() == null) throw new PassportException("NO_MERCHANT_VERSION", "这一站没有彩色版");
        if (mapper.selectStamp(memberId, station.getId(), BASE) == null) {
            throw new PassportException("BASE_REQUIRED", "先盖这一站的基础印章");
        }
        PassportStamp colour = mapper.selectStamp(memberId, station.getId(), MERCHANT);
        if (colour != null) {
            throw new PassportException("ALREADY_UNLOCKED", "商家彩色版已解锁",
                    Map.of("colourEarnedAt", iso(colour.getEarnedAtUtc())));
        }
        long expiresMinute = now().getEpochSecond() / 60 + COLOUR_CODE_TTL_MINUTES;
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("code", PassportCodes.colourCode(station.getId(), memberId, expiresMinute, secret));
        data.put("expiresAt", Instant.ofEpochSecond(expiresMinute * 60).toString());
        data.put("merchantName", merchants(List.of(station.getMerchantId()))
                .getOrDefault(station.getMerchantId(), Collections.emptyMap()).get("name"));
        return data;
    }

    /** 店员扫玩家的到店码:本店是这一站的彩色版商家,且玩家已有基础印章 → 解锁(幂等)。 */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> colourUnlock(Long principalMemberId, String code) {
        gate.require();
        MerchantAccessContext access = merchantAccess.require(principalMemberId, MerchantPermission.VERIFY);
        PassportCodes.ColourCode parsed = PassportCodes.parseColourCode(code, secret);
        if (parsed == null) throw new PassportException("BAD_CODE", "码无效");
        if (parsed.expired(now().getEpochSecond())) throw new PassportException("CODE_EXPIRED", "码已过期，请玩家刷新");
        PassportSetStation station = mapper.selectStationById(parsed.stationId());
        PassportSet set = station == null ? null : mapper.selectSetById(station.getSetId());
        if (station == null || set == null || station.getMerchantId() == null
                || !station.getMerchantId().equals(access.getMerchantId())) {
            throw new PassportException("WRONG_MERCHANT", "这一站的彩色版不在本店");
        }
        long player = parsed.memberId();
        if (mapper.selectStamp(player, station.getId(), BASE) == null) {
            throw new PassportException("BASE_REQUIRED", "玩家还没盖这一站的基础印章");
        }
        PassportStamp prior = mapper.selectStamp(player, station.getId(), MERCHANT);
        if (prior != null) return unlockView(true, set, station, prior);
        PassportStamp stamp = new PassportStamp();
        stamp.setMemberId(player);
        stamp.setSetId(set.getId());
        stamp.setStationId(station.getId());
        stamp.setVariant(MERCHANT);
        stamp.setSource("MERCHANT_VERIFY");
        stamp.setEarnedAtUtc(nowUtc());
        stamp.setMerchantId(access.getMerchantId());
        stamp.setVerifierMemberId(principalMemberId);
        try {
            mapper.insertStamp(stamp);
        } catch (DuplicateKeyException dup) {
            PassportStamp winner = mapper.selectStamp(player, station.getId(), MERCHANT);
            if (winner == null) throw dup;
            return unlockView(true, set, station, winner);
        }
        BusinessAuditEvent event = new BusinessAuditEvent();
        event.setDomainType("MERCHANT");
        event.setDomainId(access.getMerchantId());
        event.setOwnerMemberId(access.getOwnerMemberId());
        event.setActorType("MEMBER");
        event.setActorMemberId(principalMemberId);
        event.setActorRoleCode(access.getRoleCode());
        event.setAction("PASSPORT_COLOUR_UNLOCK");
        event.setTargetType("PASSPORT_STAMP");
        event.setTargetId(stamp.getId());
        event.setRelationId(station.getId());
        event.setBeforeJson("{\"unlocked\":false}");
        event.setAfterJson(JSON.toJSONString(Map.of("unlocked", true, "setId", set.getId(), "stationId", station.getId())));
        event.setRequestId("passport-colour-" + stamp.getId());
        event.setCreateTime(new java.util.Date());
        if (audit.insertBusinessAuditEvent(event) != 1) throw new IllegalStateException("彩色版解锁审计写入失败");
        return unlockView(false, set, station, stamp);
    }

    private Map<String, Object> unlockView(boolean already, PassportSet set, PassportSetStation station, PassportStamp stamp) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("already", already);
        data.put("stationName", station.getName());
        data.put("setName", set.getName());
        data.put("colourEarnedAt", iso(stamp.getEarnedAtUtc()));
        return data;
    }

    /* ======================= 共享工具 ======================= */

    /** 本人进度:只看非隐藏站的基础印章;隐藏款决定金卡。 */
    public static final class Progress {
        final int got;
        final int total;
        final boolean completed;
        final boolean hiddenFound;

        private Progress(int got, int total, boolean hiddenFound) {
            this.got = got;
            this.total = total;
            this.completed = total > 0 && got >= total;
            this.hiddenFound = hiddenFound;
        }

        public static Progress of(List<PassportSetStation> stations, List<PassportStamp> stamps) {
            Map<Long, PassportSetStation> byId = new HashMap<>();
            int total = 0;
            for (PassportSetStation st : stations) {
                byId.put(st.getId(), st);
                if (!isHidden(st)) total++;
            }
            int got = 0;
            boolean hidden = false;
            for (PassportStamp s : stamps) {
                if (!BASE.equals(s.getVariant())) continue;
                PassportSetStation st = byId.get(s.getStationId());
                if (st == null) continue;
                if (isHidden(st)) hidden = true;
                else got++;
            }
            return new Progress(got, total, hidden);
        }

        public boolean completed() { return completed; }

        public boolean gold() { return completed && hiddenFound; }

        /** 可领的最高档:GOLD / WHITE / null。 */
        public String tier() { return gold() ? "GOLD" : completed ? "WHITE" : null; }

        public boolean eligible(String tier) {
            return "GOLD".equals(tier) ? gold() : "WHITE".equals(tier) && completed;
        }

        public Map<String, Object> view() {
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("got", got);
            v.put("total", total);
            v.put("completed", completed);
            v.put("hiddenFound", hiddenFound);
            v.put("tier", tier());
            return v;
        }
    }

    PassportSet visibleSet(Long memberId, Long setId) {
        PassportSet set = setId == null ? null : mapper.selectSetById(setId);
        if (set == null || "DRAFT".equals(set.getStatus())) throw new PassportException("NOT_FOUND", "印章册不存在");
        return set;
    }

    /** UPCOMING / LIVE / ENDED。ARCHIVED 恒为 ENDED。 */
    public String phase(PassportSet set) {
        if (!"LIVE".equals(set.getStatus())) return "ENDED";
        LocalDateTime now = nowUtc();
        if (set.getStartsAtUtc() != null && now.isBefore(set.getStartsAtUtc())) return "UPCOMING";
        if (set.getEndsAtUtc() != null && !now.isBefore(set.getEndsAtUtc())) return "ENDED";
        return "LIVE";
    }

    boolean hiddenActive(PassportSetStation station, ZoneId zone) {
        try {
            return HiddenRevealRule.parse(station.getRevealRuleJson()).matches(now(), zone);
        } catch (IllegalArgumentException bad) {
            log.warn("passport hidden rule invalid stationId={} reason={}", station.getId(), bad.getMessage());
            return false;
        }
    }

    static boolean isHidden(PassportSetStation st) {
        return st.getHidden() != null && st.getHidden() == 1;
    }

    static ZoneId zone(PassportSet set) {
        try {
            return ZoneId.of(set.getTimeZone());
        } catch (RuntimeException e) {
            return ZoneOffset.UTC;
        }
    }

    Map<String, Object> setView(PassportSet s) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("setId", s.getId());
        v.put("setCode", s.getSetCode());
        v.put("name", s.getName());
        v.put("nameEn", s.getNameEn());
        v.put("regionCode", s.getRegionCode());
        v.put("cityCode", s.getCityCode());
        v.put("timeZone", s.getTimeZone());
        v.put("kind", s.getKind());
        v.put("phase", phase(s));
        v.put("startsAt", iso(s.getStartsAtUtc()));
        v.put("endsAt", iso(s.getEndsAtUtc()));
        v.put("glyph", s.getGlyph());
        v.put("tone", s.getTone());
        v.put("coverUrl", s.getCoverUrl());
        v.put("sortNo", s.getSortNo());
        return v;
    }

    static Map<String, Object> stationView(PassportSetStation st) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("stationId", st.getId());
        v.put("code", st.getStationCode());
        v.put("name", st.getName());
        v.put("nameEn", st.getNameEn());
        v.put("placeName", st.getPlaceName());
        v.put("glyph", st.getGlyph());
        v.put("sortNo", st.getSortNo());
        v.put("lat", st.getLat());
        v.put("lng", st.getLng());
        v.put("coordSystem", st.getCoordSystem());
        v.put("radiusM", st.getRadiusM() == null ? DEFAULT_RADIUS_M : st.getRadiusM());
        return v;
    }

    static Map<String, Object> stampView(PassportStamp s) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("stampId", s.getId());
        v.put("stationId", s.getStationId());
        v.put("variant", s.getVariant());
        v.put("earnedAt", iso(s.getEarnedAtUtc()));
        v.put("distanceM", s.getDistanceM());
        return v;
    }

    static Map<String, Object> rewardView(PassportSetReward r, Progress progress) {
        int stock = r.getStock() == null ? 0 : r.getStock();
        int active = r.getActiveCount() == null ? 0 : r.getActiveCount();
        int left = Math.max(0, stock - active);
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("rewardId", r.getId());
        v.put("tier", r.getTier());
        v.put("itemKind", r.getItemKind());
        v.put("name", r.getName());
        v.put("nameEn", r.getNameEn());
        v.put("stock", stock);
        v.put("left", left);
        v.put("soldOut", left == 0);
        v.put("eligible", progress.eligible(r.getTier()));
        v.put("holdDays", r.getHoldDays());
        v.put("claimEndsAt", iso(r.getClaimEndsAtUtc()));
        return v;
    }

    Map<Long, Map<String, Object>> merchants(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return Collections.emptyMap();
        Map<Long, Map<String, Object>> out = new HashMap<>();
        for (Map<String, Object> row : mapper.selectMerchantsByIds(ids)) out.put(toLong(row.get("merchantId")), row);
        return out;
    }

    static Map<String, PassportStamp> index(List<PassportStamp> stamps) {
        Map<String, PassportStamp> out = new HashMap<>();
        for (PassportStamp s : stamps) out.put(key(s.getStationId(), s.getVariant()), s);
        return out;
    }

    private static String key(Long stationId, String variant) {
        return stationId + ":" + variant;
    }

    static String iso(LocalDateTime utc) {
        return utc == null ? null : utc.atOffset(ZoneOffset.UTC).toInstant().truncatedTo(ChronoUnit.SECONDS).toString();
    }

    static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new PassportException("UNAUTHORIZED", "请先登录");
    }

    static String idemKey(String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        String v = raw.trim();
        if (v.length() > 64 || !v.matches("[A-Za-z0-9_\\-]+")) throw new PassportException("BAD_REQUEST", "请求编号格式不对");
        return v;
    }

    private static Map<Long, Map<String, Object>> bySet(List<Map<String, Object>> rows) {
        Map<Long, Map<String, Object>> out = new HashMap<>();
        for (Map<String, Object> row : rows) out.put(toLong(row.get("setId")), row);
        return out;
    }

    static int num(Object o) {
        return o instanceof Number n ? n.intValue() : 0;
    }

    static Long toLong(Object o) {
        return o instanceof Number n ? n.longValue() : null;
    }

    private static String blankToNull(String s) {
        return s == null || s.trim().isEmpty() ? null : s.trim();
    }
}
