package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyDeed;
import com.chengyinhub.business.domain.monopoly.MonopolyDistrict;
import com.chengyinhub.business.domain.monopoly.MonopolyLedgerEntry;
import com.chengyinhub.business.domain.monopoly.MonopolyPresence;
import com.chengyinhub.business.domain.monopoly.MonopolyRoute;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.domain.monopoly.MonopolyVisit;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyPlayMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyWalletMapper;
import com.chengyinhub.common.utils.GeoDistanceUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 城市大富翁玩家侧业务。所有写操作:登录玩家 + 幂等键 + 设备号 + 服务端位置/速度守卫 + 店铺行锁。
 */
@Service
public class MonopolyGameServiceImpl implements IMonopolyGameService
{
    static final String CHECKIN = "CHECKIN";
    static final String CLAIM = "CLAIM";
    static final String ARRIVAL = "ARRIVAL";

    private static final Pattern PHOTO_URL = Pattern.compile("https://[^\\s]{1,490}");
    /** 机会卡牌面(仅外观;奖励固定 ✦15)。 */
    static final String[] CHANCE_CARDS = {"STREET_FAIR", "LUCKY_TAXI", "RAINY_DAY_TIP", "OLD_FRIEND", "LOST_WALLET_RETURNED",
            "LANE_FESTIVAL"};

    @Autowired
    private MonopolyShopMapper shopMapper;

    @Autowired
    private MonopolyPlayMapper playMapper;

    @Autowired
    private MonopolyWalletMapper walletMapper;

    @Autowired
    private MonopolyBattleMapper battleMapper;

    @Autowired
    private MonopolyLedgerService ledger;

    @Autowired
    private MonopolyGuardService guard;

    @Autowired
    private MonopolyDiceService dice;

    @Autowired
    private MonopolyShopSupport shops;

    @Autowired
    private IMonopolySeasonService seasons;

    @Autowired
    private MonopolyClock clock;

    // ───────────────────────────── 读 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> me(Long memberId)
    {
        MonopolyWallet wallet = ledger.ensureWallet(memberId);
        Map<String, Object> m = MonopolyViews.wallet(wallet);
        m.put("memberId", memberId);
        m.put("shopsHeld", shopMapper.selectShopsByHolder(memberId).size());
        m.put("season", seasons.progress(memberId));
        m.put("incomingBattles", battleMapper.selectOpenBattlesForDefender(memberId).size());
        m.put("incomingOffers", battleMapper.selectOffers(memberId, true, 50).stream()
                .filter(o -> "PENDING".equals(o.getStatus())).count());
        m.put("chanceDrawsLeft", drawsLeft(memberId, clock.today()));
        return m;
    }

    @Override
    public Map<String, Object> nearby(Long memberId, double lat, double lng, Double radiusMeters)
    {
        double radius = radiusMeters == null ? 800d : Math.max(100d, Math.min(3000d, radiusMeters));
        double dLat = radius / 111_320d;
        double dLng = radius / (111_320d * Math.max(0.1d, Math.cos(Math.toRadians(lat))));
        List<MonopolyShop> found = shopMapper.selectShopsInBox(BigDecimal.valueOf(lat - dLat), BigDecimal.valueOf(lat + dLat),
                BigDecimal.valueOf(lng - dLng), BigDecimal.valueOf(lng + dLng), 300);
        LocalDateTime now = clock.now();
        Map<Long, List<MonopolyShop>> districts = new HashMap<>();
        List<Long> ids = new ArrayList<>();
        for (MonopolyShop s : found) {
            MonopolyShopState.advance(s, now);
            ids.add(s.getId());
        }
        Map<Long, Integer> counts = shops.checkinCounts(memberId, ids);
        List<Map<String, Object>> items = new ArrayList<>();
        for (MonopolyShop s : found) {
            double d = GeoDistanceUtils.haversineMeters(lat, lng, s.getLat().doubleValue(), s.getLng().doubleValue());
            if (d > radius) continue;
            List<MonopolyShop> district = districts.computeIfAbsent(s.getDistrictId(), shops::district);
            Map<String, Object> v = MonopolyViews.shop(s, memberId, district, counts.getOrDefault(s.getId(), 0), now);
            v.put("distanceM", Math.round(d));
            items.add(v);
        }
        items.sort(Comparator.comparingLong((Map<String, Object> v) -> (Long) v.get("distanceM")));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("radiusM", Math.round(radius));
        m.put("shops", items);
        return m;
    }

    @Override
    public Map<String, Object> shop(Long memberId, Long shopId)
    {
        MonopolyShop s = shops.peek(shopId);
        int prior = playMapper.countVisits(memberId, shopId, CHECKIN);
        Map<String, Object> v = MonopolyViews.shop(s, memberId, shops.district(s.getDistrictId()), prior, clock.now());
        MonopolyDistrict d = shopMapper.selectDistrictById(s.getDistrictId());
        v.put("districtName", d == null ? null : d.getName());
        v.put("checkedInToday", playMapper.countVisitOn(memberId, shopId, CHECKIN, clock.today()) > 0);
        v.put("openBattle", battleMapper.countOpenBattles(shopId) > 0);
        return v;
    }

    // ───────────────────────────── 打卡 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> checkin(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "CHECKIN:" + shopId, () -> doCheckin(memberId, shopId, cmd));
    }

    private Map<String, Object> doCheckin(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        guard.registerDevice(memberId, cmd.deviceId());
        MonopolyShop peek = shops.peek(shopId);
        if (memberId.equals(peek.getHolderMemberId())) {
            throw MonopolyErrors.conflict("OWN_SHOP", "自己的店不用拍照打卡,在店门口停留一会就算到店");
        }
        if (cmd.photoUrl() == null || !PHOTO_URL.matcher(cmd.photoUrl()).matches()) {
            throw MonopolyErrors.bad("PHOTO_REQUIRED", "打卡需要一张现场照片");
        }
        guard.checkAtShop(memberId, peek, cmd.location(), cmd.deviceId());

        LocalDateTime now = clock.now();
        LocalDate today = clock.today();
        MonopolyShop shop = shops.lock(shopId);
        Long holder = shop.getHolderMemberId();
        if (memberId.equals(holder)) {
            throw MonopolyErrors.conflict("OWN_SHOP", "自己的店不用拍照打卡");
        }
        if (holder != null) guard.assertNotLinked(memberId, holder);
        if (playMapper.countVisitOn(memberId, shopId, CHECKIN, today) > 0) {
            throw MonopolyErrors.conflict("ALREADY_CHECKED_IN_TODAY", "今天已经在这家店打过卡了");
        }
        shops.lockWallets(memberId, holder);
        MonopolyWallet wallet = ledger.ensureWallet(memberId);
        int visitNo = playMapper.countVisits(memberId, shopId, CHECKIN) + 1;
        int rent = 0;
        double setMult = 1d;
        if (holder != null) {
            MonopolyShopState.SetStatus set = MonopolyShopState.setStatus(shops.district(shop.getDistrictId()), holder,
                    MonopolyRules.Category.parse(shop.getCategory()).name());
            setMult = set.multiplier();
            rent = MonopolyRules.rent(shop.getTier(), shop.getLevel(), setMult, MonopolyShopState.weatherFor(shop), visitNo);
        }
        int rep = (holder != null ? MonopolyRules.REP_CHECKIN : 0) + (visitNo == 1 ? MonopolyRules.REP_FIRST_VISIT_BONUS : 0);

        MonopolyVisit visit = new MonopolyVisit();
        visit.setMemberId(memberId);
        visit.setShopId(shopId);
        visit.setHolderMemberId(holder);
        visit.setKind(CHECKIN);
        visit.setVisitNo(visitNo);
        visit.setRentPaid(rent);
        visit.setReputationGain(rep);
        visit.setPhotoUrl(cmd.photoUrl());
        visit.setAnonymous(wallet.getShowStatus() != null && wallet.getShowStatus() == 0 ? 1 : 0);
        visit.setVisitDate(today);
        visit.setCreateTime(now);
        playMapper.insertVisit(visit);

        if (rent > 0) {
            // 访客的币销毁,系统付给持有人同额:两条独立流水,没有玩家间转账。
            ledger.change(memberId, -rent, "CHECKIN_RENT", "VISIT", visit.getId(), "rent:pay:" + visit.getId());
            ledger.change(holder, rent, "RENT_INCOME", "VISIT", visit.getId(), "rent:income:" + visit.getId());
        }
        long reputation = ledger.addReputation(memberId, rep, "CHECKIN", visit.getId(), "rep:visit:" + visit.getId());

        MonopolyDeed deed = new MonopolyDeed();
        deed.setMemberId(memberId);
        deed.setShopId(shopId);
        deed.setVisitId(visit.getId());
        deed.setDistrictId(shop.getDistrictId());
        deed.setCategory(shop.getCategory());
        deed.setShopName(shop.getName());
        deed.setPhotoUrl(cmd.photoUrl());
        deed.setVisitNo(visitNo);
        deed.setCreateTime(now);
        playMapper.insertDeed(deed);
        shops.markRoute(memberId, shopId);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("visitId", visit.getId());
        m.put("shopId", shopId);
        m.put("visitNo", visitNo);
        m.put("regular", visitNo >= MonopolyRules.REGULAR_FROM_VISIT);
        m.put("rentPaid", rent);
        m.put("setMultiplier", setMult);
        m.put("reputationGain", rep);
        m.put("reputation", reputation);
        m.put("reputationLevel", MonopolyRules.reputationLevel(reputation));
        m.put("canClaim", holder == null);
        m.put("deed", MonopolyViews.deed(deed));
        m.put("wallet", MonopolyViews.wallet(walletMapper.selectWallet(memberId)));
        return m;
    }

    // ───────────────────────────── 圈店 / 收回 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> claimStart(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "CLAIM_START:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyShop shop = shops.peek(shopId);
            if (shop.getHolderMemberId() != null) {
                throw MonopolyErrors.conflict("SHOP_HELD", "这家店已经有人了");
            }
            if (playMapper.countVisitOn(memberId, shopId, CHECKIN, clock.today()) == 0) {
                throw MonopolyErrors.conflict("CHECKIN_FIRST", "先拍照打卡,再圈下这家店");
            }
            guard.checkAtShop(memberId, shop, cmd.location(), cmd.deviceId());
            return startPresence(memberId, shopId, CLAIM, MonopolyRules.CLAIM_STAY_SECONDS);
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> claimConfirm(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "CLAIM_CONFIRM:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyPresence presence = requireStay(memberId, shopId, CLAIM, MonopolyRules.CLAIM_STAY_SECONDS);
            guard.checkAtShop(memberId, shops.peek(shopId), cmd.location(), cmd.deviceId());
            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(shopId);
            if (shop.getHolderMemberId() != null) {
                throw MonopolyErrors.conflict("SHOP_HELD", "这家店刚被别人圈下了");
            }
            boolean reclaim = memberId.equals(shop.getFadedHolderMemberId()) && shop.getReclaimUntil() != null
                    && now.isBefore(shop.getReclaimUntil());
            int price = reclaim ? MonopolyRules.reclaimPrice(shop.getTier()) : MonopolyRules.claimPrice(shop.getTier());
            shops.lockWallets(memberId);
            MonopolyLedgerEntry paid = ledger.change(memberId, -price, reclaim ? "RECLAIM" : "CLAIM", "SHOP", shopId,
                    "claim:" + presence.getId());
            MonopolyShopState.takeOver(shop, memberId, reclaim ? shop.getLevel() : 1, now);
            shops.save(shop);
            playMapper.closePresences(memberId, shopId, CLAIM, "DONE", now);
            recordVisitOnce(memberId, shop, CLAIM, now);
            shops.markRoute(memberId, shopId);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("shopId", shopId);
            m.put("reclaim", reclaim);
            m.put("pricePaid", price);
            m.put("balanceAfter", paid.getBalanceAfter());
            m.put("protectedUntil", MonopolyViews.time(shop.getProtectedUntil()));
            m.put("level", shop.getLevel());
            return m;
        });
    }

    // ───────────────────────────── 自己的店:到店 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> arrivalStart(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "ARRIVAL_START:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyShop shop = shops.peek(shopId);
            if (!memberId.equals(shop.getHolderMemberId())) {
                throw MonopolyErrors.forbidden("NOT_YOUR_SHOP", "这不是你的店");
            }
            guard.checkAtShop(memberId, shop, cmd.location(), cmd.deviceId());
            return startPresence(memberId, shopId, ARRIVAL, MonopolyRules.ARRIVAL_STAY_SECONDS);
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> arrivalConfirm(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "ARRIVAL_CONFIRM:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            requireStay(memberId, shopId, ARRIVAL, MonopolyRules.ARRIVAL_STAY_SECONDS);
            guard.checkAtShop(memberId, shops.peek(shopId), cmd.location(), cmd.deviceId());
            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(shopId);
            if (!memberId.equals(shop.getHolderMemberId())) {
                throw MonopolyErrors.forbidden("NOT_YOUR_SHOP", "这不是你的店");
            }
            shop.setTendedAt(now);
            shop.setState(MonopolyShopState.HELD);
            shops.save(shop);
            playMapper.closePresences(memberId, shopId, ARRIVAL, "DONE", now);
            recordVisitOnce(memberId, shop, ARRIVAL, now);
            shops.markRoute(memberId, shopId);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("shopId", shopId);
            m.put("tendedAt", MonopolyViews.time(now));
            m.put("weatheredAt", MonopolyViews.time(now.plusDays(MonopolyRules.WEATHER_DAYS)));
            m.put("fadesAt", MonopolyViews.time(now.plusDays(MonopolyRules.FADE_DAYS)));
            return m;
        });
    }

    private Map<String, Object> startPresence(Long memberId, Long shopId, String kind, long staySeconds)
    {
        LocalDateTime now = clock.now();
        playMapper.closePresences(memberId, shopId, kind, "EXPIRED", now);
        MonopolyPresence p = new MonopolyPresence();
        p.setMemberId(memberId);
        p.setShopId(shopId);
        p.setKind(kind);
        p.setStartedAt(now);
        playMapper.insertPresence(p);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("presenceId", p.getId());
        m.put("shopId", shopId);
        m.put("startedAt", MonopolyViews.time(now));
        m.put("confirmAfter", MonopolyViews.time(now.plusSeconds(staySeconds)));
        m.put("expiresAt", MonopolyViews.time(now.plusSeconds(MonopolyRules.PRESENCE_TTL_SECONDS)));
        return m;
    }

    private MonopolyPresence requireStay(Long memberId, Long shopId, String kind, long staySeconds)
    {
        MonopolyPresence p = playMapper.selectOpenPresence(memberId, shopId, kind);
        if (p == null) {
            throw MonopolyErrors.conflict("PRESENCE_REQUIRED", "先在店门口开始停留");
        }
        long elapsed = Duration.between(p.getStartedAt(), clock.now()).getSeconds();
        if (elapsed > MonopolyRules.PRESENCE_TTL_SECONDS) {
            throw MonopolyErrors.conflict("PRESENCE_EXPIRED", "停留已超时,请重新开始");
        }
        if (elapsed < staySeconds) {
            throw MonopolyErrors.conflict("STAY_LONGER", "再待 " + (staySeconds - elapsed) + " 秒")
                    .setData(Map.of("secondsLeft", staySeconds - elapsed));
        }
        return p;
    }

    private void recordVisitOnce(Long memberId, MonopolyShop shop, String kind, LocalDateTime now)
    {
        LocalDate today = clock.today();
        if (playMapper.countVisitOn(memberId, shop.getId(), kind, today) > 0) return;
        MonopolyVisit v = new MonopolyVisit();
        v.setMemberId(memberId);
        v.setShopId(shop.getId());
        v.setHolderMemberId(memberId);
        v.setKind(kind);
        v.setVisitNo(playMapper.countVisits(memberId, shop.getId(), kind) + 1);
        v.setRentPaid(0);
        v.setReputationGain(0);
        v.setAnonymous(0);
        v.setVisitDate(today);
        v.setCreateTime(now);
        playMapper.insertVisit(v);
    }

    // ───────────────────────────── 护盾 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> shield(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "SHIELD:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(shopId);
            if (!memberId.equals(shop.getHolderMemberId())) {
                throw MonopolyErrors.forbidden("NOT_YOUR_SHOP", "这不是你的店");
            }
            shops.lockWallets(memberId);
            MonopolyLedgerEntry paid = ledger.change(memberId, -MonopolyRules.SHIELD_PRICE, "SHIELD", "SHOP", shopId,
                    "shield:" + memberId + ":" + cmd.requestId());
            LocalDateTime base = shop.getShieldUntil() != null && shop.getShieldUntil().isAfter(now) ? shop.getShieldUntil() : now;
            shop.setShieldUntil(base.plusHours(MonopolyRules.SHIELD_HOURS));
            shops.save(shop);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("shopId", shopId);
            m.put("shieldUntil", MonopolyViews.time(shop.getShieldUntil()));
            m.put("balanceAfter", paid.getBalanceAfter());
            return m;
        });
    }

    // ───────────────────────────── 地契 / 我的地盘 ─────────────────────────────

    @Override
    public Map<String, Object> deeds(Long memberId)
    {
        Map<Long, Map<String, Object>> byDistrict = new LinkedHashMap<>();
        Map<Long, Set<Long>> collected = new HashMap<>();
        List<MonopolyDeed> all = playMapper.selectDeeds(memberId);
        for (MonopolyDeed d : all) {
            Map<String, Object> group = byDistrict.computeIfAbsent(d.getDistrictId(), id -> {
                Map<String, Object> g = new LinkedHashMap<>();
                MonopolyDistrict district = shopMapper.selectDistrictById(id);
                g.put("districtId", id);
                g.put("districtName", district == null ? null : district.getName());
                g.put("totalShops", shopMapper.selectShopsByDistrict(id).size());
                g.put("deeds", new ArrayList<Map<String, Object>>());
                return g;
            });
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> list = (List<Map<String, Object>>) group.get("deeds");
            list.add(MonopolyViews.deed(d));
            collected.computeIfAbsent(d.getDistrictId(), k -> new HashSet<>()).add(d.getShopId());
        }
        for (Map.Entry<Long, Map<String, Object>> e : byDistrict.entrySet()) {
            e.getValue().put("collectedShops", collected.get(e.getKey()).size());
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalDeeds", all.size());
        m.put("districts", new ArrayList<>(byDistrict.values()));
        return m;
    }

    @Override
    public Map<String, Object> myShops(Long memberId)
    {
        LocalDateTime now = clock.now();
        List<Map<String, Object>> items = new ArrayList<>();
        Map<Long, List<MonopolyShop>> districts = new HashMap<>();
        for (MonopolyShop s : shopMapper.selectShopsByHolder(memberId)) {
            MonopolyShopState.advance(s, now);
            if (!memberId.equals(s.getHolderMemberId())) continue;
            items.add(MonopolyViews.shop(s, memberId, districts.computeIfAbsent(s.getDistrictId(), shops::district), 0, now));
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("marks", playMapper.selectMarksOnHolder(memberId, 50));
        m.put("shops", items);
        return m;
    }

    // ───────────────────────────── 今日路线 / 机会卡 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> routeToday(Long memberId, Double lat, Double lng)
    {
        LocalDate today = clock.today();
        MonopolyRoute route = playMapper.selectRoute(memberId, today);
        if (route == null) {
            if (lat == null || lng == null || !Double.isFinite(lat) || !Double.isFinite(lng)) {
                throw MonopolyErrors.bad("LOCATION_REQUIRED", "生成今日路线需要定位");
            }
            route = pickRoute(memberId, lat, lng, today);
            playMapper.insertRouteIgnore(route);
            route = playMapper.selectRoute(memberId, today);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", today.toString());
        List<Map<String, Object>> stops = new ArrayList<>();
        stops.add(stop("OWN", route.getOwnShopId(), route.getOwnDone()));
        stops.add(stop("RIVAL", route.getRivalShopId(), route.getRivalDone()));
        stops.add(stop("EMPTY", route.getEmptyShopId(), route.getEmptyDone()));
        m.put("stops", stops);
        m.put("bonusGranted", route.getBonusGranted() != null && route.getBonusGranted() == 1);
        m.put("chanceDrawsLeft", drawsLeft(memberId, today));
        return m;
    }

    /** 一家自己的、一家别人的、一家空店(就近,步行范围内);某类没有时用最近的其他店补位。 */
    MonopolyRoute pickRoute(Long memberId, double lat, double lng, LocalDate today)
    {
        double r = MonopolyRules.ROUTE_RADIUS_METERS;
        double dLat = r / 111_320d, dLng = r / (111_320d * Math.max(0.1d, Math.cos(Math.toRadians(lat))));
        List<MonopolyShop> found = shopMapper.selectShopsInBox(BigDecimal.valueOf(lat - dLat), BigDecimal.valueOf(lat + dLat),
                BigDecimal.valueOf(lng - dLng), BigDecimal.valueOf(lng + dLng), 300);
        LocalDateTime now = clock.now();
        found.removeIf(s -> GeoDistanceUtils.haversineMeters(lat, lng, s.getLat().doubleValue(), s.getLng().doubleValue()) > r);
        found.forEach(s -> MonopolyShopState.advance(s, now));
        found.sort(Comparator.comparingDouble(s -> GeoDistanceUtils.haversineMeters(lat, lng, s.getLat().doubleValue(),
                s.getLng().doubleValue())));
        Long own = null, rival = null, empty = null;
        for (MonopolyShop s : found) {
            Long h = s.getHolderMemberId();
            if (own == null && memberId.equals(h)) own = s.getId();
            else if (rival == null && h != null && !memberId.equals(h)) rival = s.getId();
            else if (empty == null && h == null) empty = s.getId();
        }
        Set<Long> used = new HashSet<>();
        for (Long id : new Long[]{own, rival, empty}) if (id != null) used.add(id);
        List<Long> spare = new ArrayList<>();
        for (MonopolyShop s : found) if (!used.contains(s.getId())) spare.add(s.getId());
        int i = 0;
        if (own == null && i < spare.size()) own = spare.get(i++);
        if (rival == null && i < spare.size()) rival = spare.get(i++);
        if (empty == null && i < spare.size()) empty = spare.get(i++);
        MonopolyRoute route = new MonopolyRoute();
        route.setMemberId(memberId);
        route.setRouteDate(today);
        route.setOwnShopId(own);
        route.setRivalShopId(rival);
        route.setEmptyShopId(empty);
        return route;
    }

    private Map<String, Object> stop(String slot, Long shopId, Integer done)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("slot", slot);
        m.put("shopId", shopId);
        if (shopId != null) {
            MonopolyShop s = shopMapper.selectShopById(shopId);
            m.put("name", s == null ? null : s.getName());
            m.put("category", s == null ? null : s.getCategory());
            m.put("lat", s == null ? null : s.getLat());
            m.put("lng", s == null ? null : s.getLng());
        }
        m.put("done", done != null && done == 1);
        return m;
    }

    private int drawsLeft(Long memberId, LocalDate day)
    {
        MonopolyRoute route = playMapper.selectRoute(memberId, day);
        int allowance = MonopolyRules.CHANCE_DAILY_DRAWS
                + (route != null && route.getBonusGranted() != null && route.getBonusGranted() == 1 ? 1 : 0);
        return Math.max(0, allowance - playMapper.countChanceDraws(memberId, day));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> drawChance(Long memberId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "CHANCE", () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            shops.lockWallets(memberId); // 同一玩家的抽卡串行
            LocalDate today = clock.today();
            if (drawsLeft(memberId, today) <= 0) {
                throw MonopolyErrors.conflict("NO_DRAWS_LEFT", "今天的机会卡用完了");
            }
            int drawNo = playMapper.countChanceDraws(memberId, today) + 1;
            int face = dice.roll("CHANCE", null, memberId, CHANCE_CARDS.length, 0);
            String card = CHANCE_CARDS[face - 1];
            playMapper.insertChanceDraw(memberId, today, drawNo, card, MonopolyRules.CHANCE_REWARD);
            MonopolyLedgerEntry e = ledger.change(memberId, MonopolyRules.CHANCE_REWARD, "CHANCE", "CHANCE", null,
                    "chance:" + memberId + ":" + today + ":" + drawNo);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("card", card);
            m.put("reward", MonopolyRules.CHANCE_REWARD);
            m.put("balanceAfter", e.getBalanceAfter());
            m.put("drawNo", drawNo);
            m.put("chanceDrawsLeft", drawsLeft(memberId, today));
            return m;
        });
    }

    // ───────────────────────────── 设置 / 流水 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> updateSettings(Long memberId, boolean showStatus)
    {
        ledger.ensureWallet(memberId);
        walletMapper.updateShowStatus(memberId, showStatus ? 1 : 0);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("showStatus", showStatus);
        return m;
    }

    @Override
    public Map<String, Object> ledger(Long memberId, Long beforeId, Integer limit)
    {
        int n = limit == null ? 30 : Math.max(1, Math.min(100, limit));
        List<Map<String, Object>> rows = new ArrayList<>();
        Long next = null;
        for (MonopolyLedgerEntry e : walletMapper.selectLedger(memberId, beforeId, n)) {
            rows.add(MonopolyViews.ledger(e));
            next = e.getId();
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("items", rows);
        m.put("nextBeforeId", rows.size() == n ? next : null);
        return m;
    }
}
