package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyBattle;
import com.chengyinhub.business.domain.monopoly.MonopolyDeed;
import com.chengyinhub.business.domain.monopoly.MonopolyLedgerEntry;
import com.chengyinhub.business.domain.monopoly.MonopolyOffer;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 响应视图(纯组装)。时间一律 ISO-8601 字符串(上海时区,无偏移),便于幂等回执原样重放。 */
public final class MonopolyViews
{
    private MonopolyViews()
    {
    }

    public static String time(LocalDateTime t)
    {
        return t == null ? null : t.toString();
    }

    public static Map<String, Object> wallet(MonopolyWallet w)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        long rep = w.getReputation() == null ? 0 : w.getReputation();
        m.put("coins", w.getCoins());
        m.put("reputation", rep);
        m.put("reputationLevel", MonopolyRules.reputationLevel(rep));
        m.put("nextLevelAt", MonopolyRules.nextLevelThreshold(rep));
        m.put("unlocks", MonopolyRules.unlocks(rep));
        m.put("title", w.getTitle());
        m.put("showStatus", w.getShowStatus() == null || w.getShowStatus() == 1);
        return m;
    }

    /**
     * 店铺卡视图(对某位观看者)。
     *
     * @param priorCheckins 观看者此前在这家店的打卡次数
     */
    public static Map<String, Object> shop(MonopolyShop s, Long viewerId, List<MonopolyShop> districtShops,
                                           int priorCheckins, LocalDateTime now)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        MonopolyRules.Category cat = MonopolyRules.Category.parse(s.getCategory());
        int tier = s.getTier() == null ? cat.tier : s.getTier();
        int level = s.getLevel() == null ? 1 : s.getLevel();
        m.put("id", s.getId());
        m.put("name", s.getName());
        m.put("category", cat.name());
        m.put("categoryLabel", cat.label);
        m.put("tier", tier);
        m.put("lat", s.getLat());
        m.put("lng", s.getLng());
        m.put("coverUrl", s.getCoverUrl());
        m.put("districtId", s.getDistrictId());
        m.put("state", s.getState());
        m.put("level", level);
        boolean mine = viewerId != null && viewerId.equals(s.getHolderMemberId());
        String ownership = mine ? "MINE" : s.getHolderMemberId() != null ? "OTHER"
                : MonopolyShopState.FADED.equals(s.getState()) ? "FADED" : "EMPTY";
        m.put("ownership", ownership);
        m.put("holderMemberId", s.getHolderMemberId());
        m.put("claimPrice", MonopolyRules.claimPrice(tier));
        if (viewerId != null && viewerId.equals(s.getFadedHolderMemberId()) && s.getReclaimUntil() != null
                && now.isBefore(s.getReclaimUntil())) {
            m.put("reclaimPrice", MonopolyRules.reclaimPrice(tier));
        }
        m.put("reclaimUntil", time(s.getReclaimUntil()));
        MonopolyShopState.SetStatus set = MonopolyShopState.setStatus(districtShops, s.getHolderMemberId(), cat.name());
        Map<String, Object> setView = new LinkedHashMap<>();
        setView.put("fullCategorySet", set.fullCategorySet());
        setView.put("halfDistrict", set.halfDistrict());
        setView.put("multiplier", set.multiplier());
        m.put("set", setView);
        int nextVisit = priorCheckins + 1;
        m.put("nextVisitNo", nextVisit);
        m.put("regular", nextVisit >= MonopolyRules.REGULAR_FROM_VISIT);
        int rent = "OTHER".equals(ownership)
                ? MonopolyRules.rent(tier, level, set.multiplier(), MonopolyShopState.weatherFor(s), nextVisit) : 0;
        m.put("rentForMe", rent);
        m.put("reputationForMe", mine ? 0 : ("OTHER".equals(ownership) ? MonopolyRules.REP_CHECKIN : 0)
                + (nextVisit == 1 ? MonopolyRules.REP_FIRST_VISIT_BONUS : 0));
        m.put("weathered", MonopolyShopState.WEATHERED.equals(s.getState()));
        m.put("protectedUntil", time(after(s.getProtectedUntil(), now)));
        m.put("shieldUntil", time(after(s.getShieldUntil(), now)));
        m.put("tendedAt", mine ? time(s.getTendedAt()) : null);
        m.put("buyoutPrice", s.getHolderMemberId() != null ? MonopolyRules.buyoutPrice(tier, level) : null);
        m.put("takeoverFee", MonopolyRules.takeoverFee(tier, false));
        return m;
    }

    private static LocalDateTime after(LocalDateTime t, LocalDateTime now)
    {
        return t != null && t.isAfter(now) ? t : null;
    }

    public static Map<String, Object> deed(MonopolyDeed d)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("shopId", d.getShopId());
        m.put("shopName", d.getShopName());
        m.put("category", d.getCategory());
        m.put("districtId", d.getDistrictId());
        m.put("photoUrl", d.getPhotoUrl());
        m.put("visitNo", d.getVisitNo());
        m.put("createdAt", time(d.getCreateTime()));
        return m;
    }

    public static Map<String, Object> battle(MonopolyBattle b)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("shopId", b.getShopId());
        m.put("attackerType", b.getAttackerType());
        m.put("attackerMemberId", b.getAttackerMemberId());
        m.put("defenderMemberId", b.getDefenderMemberId());
        m.put("raised", b.getRaised() != null && b.getRaised() == 1);
        m.put("stake", b.getStake());
        m.put("attackRoll", b.getAttackRoll());
        m.put("attackMod", b.getAttackMod());
        m.put("attackTotal", b.getAttackRoll() + (b.getAttackMod() == null ? 0 : b.getAttackMod()));
        m.put("defendRoll", b.getDefendRoll());
        m.put("defendMod", b.getDefendMod());
        m.put("defendTotal", b.getDefendRoll() == null ? null
                : b.getDefendRoll() + (b.getDefendMod() == null ? 0 : b.getDefendMod()));
        m.put("defendAuto", b.getDefendAuto() != null && b.getDefendAuto() == 1);
        m.put("status", b.getStatus());
        m.put("defendDeadline", time(b.getDefendDeadline()));
        m.put("resolvedAt", time(b.getResolvedAt()));
        return m;
    }

    public static Map<String, Object> offer(MonopolyOffer o)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.getId());
        m.put("shopId", o.getShopId());
        m.put("buyerMemberId", o.getBuyerMemberId());
        m.put("holderMemberId", o.getHolderMemberId());
        m.put("price", o.getPrice());
        m.put("status", o.getStatus());
        m.put("expiresAt", time(o.getExpiresAt()));
        m.put("resolvedAt", time(o.getResolvedAt()));
        return m;
    }

    public static Map<String, Object> ledger(MonopolyLedgerEntry e)
    {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.getId());
        m.put("delta", e.getDelta());
        m.put("balanceAfter", e.getBalanceAfter());
        m.put("reason", e.getReason());
        m.put("refType", e.getRefType());
        m.put("refId", e.getRefId());
        m.put("createdAt", time(e.getCreateTime()));
        return m;
    }
}
