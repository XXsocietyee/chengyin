package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolySeason;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import com.chengyinhub.business.mapper.monopoly.MonopolySeasonMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyWalletMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class MonopolySeasonServiceImpl implements IMonopolySeasonService
{
    @Autowired
    private MonopolySeasonMapper seasonMapper;

    @Autowired
    private MonopolyShopMapper shopMapper;

    @Autowired
    private MonopolyWalletMapper walletMapper;

    @Autowired
    private MonopolyLedgerService ledger;

    @Autowired
    private MonopolyShopSupport shops;

    @Autowired
    private MonopolyClock clock;

    /** 进度数字:[持有店数, 集齐色组数, 声望等级]。 */
    int[] measure(Long memberId)
    {
        LocalDateTime now = clock.now();
        int held = 0;
        Map<Long, Boolean> districts = new HashMap<>();
        for (MonopolyShop s : shopMapper.selectShopsByHolder(memberId)) {
            MonopolyShopState.advance(s, now);
            if (!memberId.equals(s.getHolderMemberId())) continue;
            held++;
            districts.put(s.getDistrictId(), true);
        }
        int sets = 0;
        for (Long d : districts.keySet()) sets += MonopolyShopState.completedSets(shops.district(d), memberId);
        MonopolyWallet w = walletMapper.selectWallet(memberId);
        int level = MonopolyRules.reputationLevel(w == null || w.getReputation() == null ? 0 : w.getReputation());
        return new int[]{held, sets, level};
    }

    static boolean goalsMet(int[] p)
    {
        return p[0] >= MonopolyRules.SEASON_GOAL_SHOPS && p[1] >= MonopolyRules.SEASON_GOAL_SETS
                && p[2] >= MonopolyRules.SEASON_GOAL_REP_LEVEL;
    }

    @Override
    public Map<String, Object> progress(Long memberId)
    {
        int[] p = measure(memberId);
        List<Map<String, Object>> goals = new ArrayList<>();
        goals.add(goal("OWN_SHOPS", p[0], MonopolyRules.SEASON_GOAL_SHOPS));
        goals.add(goal("COMPLETE_SET", p[1], MonopolyRules.SEASON_GOAL_SETS));
        goals.add(goal("REPUTATION_LEVEL", p[2], MonopolyRules.SEASON_GOAL_REP_LEVEL));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("goals", goals);
        m.put("allMet", goalsMet(p));
        m.put("prizeCoins", MonopolyRules.SEASON_PRIZE_COINS);
        m.put("prizeTitle", MonopolyRules.SEASON_PRIZE_TITLE);
        return m;
    }

    private static Map<String, Object> goal(String code, int value, int target)
    {
        Map<String, Object> g = new LinkedHashMap<>();
        g.put("code", code);
        g.put("value", value);
        g.put("target", target);
        g.put("done", value >= target);
        return g;
    }

    @Override
    public Map<String, Object> current(Long memberId)
    {
        MonopolySeason s = seasonMapper.selectActiveSeason();
        Map<String, Object> m = new LinkedHashMap<>();
        if (s != null) {
            m.put("seasonNo", s.getSeasonNo());
            m.put("startsAt", MonopolyViews.time(s.getStartsAt()));
            m.put("endsAt", MonopolyViews.time(s.getEndsAt()));
        }
        m.put("progress", progress(memberId));
        return m;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Long ensureSeason()
    {
        MonopolySeason s = seasonMapper.selectActiveSeason();
        if (s != null) return s.getId();
        MonopolySeason latest = seasonMapper.selectLatestSeason();
        return open(latest == null ? 1 : latest.getSeasonNo() + 1, clock.now());
    }

    private Long open(int seasonNo, LocalDateTime start)
    {
        MonopolySeason next = new MonopolySeason();
        next.setSeasonNo(seasonNo);
        next.setStartsAt(start);
        next.setEndsAt(start.plusDays(MonopolyRules.SEASON_DAYS));
        seasonMapper.insertSeason(next);
        MonopolySeason active = seasonMapper.selectActiveSeason();
        return active == null ? null : active.getId();
    }

    @Override
    public Long seasonDueForSettlement()
    {
        MonopolySeason s = seasonMapper.selectActiveSeason();
        return s != null && !clock.now().isBefore(s.getEndsAt()) ? s.getId() : null;
    }

    @Override
    public List<Long> memberIdsAfter(Long afterId, int limit)
    {
        return walletMapper.selectWalletMemberIds(afterId == null ? 0L : afterId, limit);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean settleMember(Long seasonId, Long memberId)
    {
        int[] p = measure(memberId);
        boolean met = goalsMet(p);
        int prize = met ? MonopolyRules.SEASON_PRIZE_COINS : 0;
        if (seasonMapper.insertResultIgnore(seasonId, memberId, p[0], p[1], p[2], met ? 1 : 0, prize) != 1) return false;
        if (met) {
            ledger.change(memberId, prize, "SEASON_PRIZE", "SEASON", seasonId, "season:prize:" + seasonId + ":" + memberId);
            walletMapper.updateTitle(memberId, MonopolyRules.SEASON_PRIZE_TITLE);
        }
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Long closeAndRoll(Long seasonId)
    {
        MonopolySeason s = seasonMapper.selectSeasonForUpdate(seasonId);
        if (s == null || !"ACTIVE".equals(s.getStatus())) return null;
        LocalDateTime now = clock.now();
        seasonMapper.markSettled(seasonId, now);
        LocalDateTime start = s.getEndsAt();
        if (start.plusDays(MonopolyRules.SEASON_DAYS).isBefore(now)) start = now;
        return open(s.getSeasonNo() + 1, start);
    }

    @Override
    public String currentWeekCode()
    {
        LocalDateTime now = clock.now();
        return String.format("%d-W%02d", now.get(IsoFields.WEEK_BASED_YEAR), now.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
    }

    @Override
    public List<Long> holderIdsAfter(Long afterId, int limit)
    {
        return shopMapper.selectHolderIds(afterId == null ? 0L : afterId, limit);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean chargeWeeklyToll(Long memberId, String weekCode)
    {
        MonopolyWallet wallet = ledger.lockWallet(memberId);
        LocalDateTime now = clock.now();
        int count = 0, due = 0;
        for (MonopolyShop s : shopMapper.selectShopsByHolder(memberId)) {
            MonopolyShopState.advance(s, now);
            if (!memberId.equals(s.getHolderMemberId())) continue;
            count++;
            due += MonopolyRules.weeklyToll(s.getTier(), s.getLevel());
        }
        int paid = (int) Math.min(due, wallet.getCoins());
        if (seasonMapper.insertTollIgnore(memberId, weekCode, count, due, paid) != 1) return false;
        if (paid > 0) {
            ledger.change(memberId, -paid, "CITY_TOLL", "TOLL", null, "toll:" + weekCode + ":" + memberId);
        }
        return true;
    }

    @Override
    public Map<String, Object> tolls(Long memberId)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("weekCode", currentWeekCode());
        m.put("items", seasonMapper.selectTolls(memberId, 12));
        return m;
    }
}
