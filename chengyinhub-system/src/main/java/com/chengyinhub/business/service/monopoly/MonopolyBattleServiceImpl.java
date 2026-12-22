package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyBattle;
import com.chengyinhub.business.domain.monopoly.MonopolyOffer;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * d20 抢夺与收购。
 *
 * <p>抢夺:攻方到店(位置守卫)付押金(加注 ×2,押金一律销毁)并由服务端掷 d20;守方 10 分钟内到店掷 d20。
 * 攻方总点数严格大于守方才抢下(平局守方赢);加注抢下时店铺升一级。守方窗口内未到场,
 * 由系统代掷一次无加成的 d20。声望 Lv4 起攻守各 +1。全部点数落 monopoly_dice_roll。
 *
 * <p>收购:声望 Lv5 解锁;出价 = 店价值 × 1.6,发出时从买方扣下托管;持有人 24 小时内接受则系统付给持有人同额、
 * 店铺易主;拒绝 / 撤回 / 过期 / 店铺易主或褪色时退还托管。没有玩家之间的直接转账。
 */
@Service
public class MonopolyBattleServiceImpl implements IMonopolyBattleService
{
    @Autowired
    private MonopolyBattleMapper battleMapper;

    @Autowired
    private MonopolyShopMapper shopMapper;

    @Autowired
    private MonopolyLedgerService ledger;

    @Autowired
    private MonopolyGuardService guard;

    @Autowired
    private MonopolyDiceService dice;

    @Autowired
    private MonopolyShopSupport shops;

    @Autowired
    private MonopolyClock clock;

    // ───────────────────────────── 抢夺 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> attack(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "ATTACK:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyShop peek = shops.peek(shopId);
            Long holder = peek.getHolderMemberId();
            if (holder == null) throw MonopolyErrors.conflict("SHOP_EMPTY", "空店不用抢,直接圈下");
            if (memberId.equals(holder)) throw MonopolyErrors.conflict("OWN_SHOP", "这是你自己的店");
            guard.assertNotLinked(memberId, holder);
            guard.checkAtShop(memberId, peek, cmd.location(), cmd.deviceId());

            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(shopId);
            if (!holder.equals(shop.getHolderMemberId())) throw MonopolyErrors.conflict("SHOP_CHANGED", "店铺状态刚变了,请刷新");
            if (shop.getProtectedUntil() != null && shop.getProtectedUntil().isAfter(now)) {
                throw MonopolyErrors.conflict("SHOP_PROTECTED", "刚被圈下的店有 24 小时保护");
            }
            if (shop.getShieldUntil() != null && shop.getShieldUntil().isAfter(now)) {
                throw MonopolyErrors.conflict("SHOP_SHIELDED", "这家店开着护盾");
            }
            if (battleMapper.countOpenBattles(shopId) > 0) {
                throw MonopolyErrors.conflict("BATTLE_IN_PROGRESS", "这家店正在被抢");
            }
            int stake = MonopolyRules.takeoverFee(shop.getTier(), cmd.raise());
            shops.lockWallets(memberId);
            MonopolyWallet wallet = ledger.lockWallet(memberId);
            int mod = MonopolyRules.diceModifier(wallet.getReputation());
            ledger.change(memberId, -stake, "TAKEOVER_STAKE", "SHOP", shopId, "stake:" + memberId + ":" + cmd.requestId());
            int roll = dice.draw(MonopolyRules.DICE_SIDES);
            MonopolyBattle b = new MonopolyBattle();
            b.setShopId(shopId);
            b.setAttackerType("PLAYER");
            b.setAttackerMemberId(memberId);
            b.setDefenderMemberId(holder);
            b.setRaised(cmd.raise() ? 1 : 0);
            b.setStake(stake);
            b.setAttackRoll(roll);
            b.setAttackMod(mod);
            b.setStatus("OPEN");
            b.setDefendDeadline(now.plusSeconds(MonopolyRules.DEFEND_WINDOW_SECONDS));
            b.setCreateTime(now);
            battleMapper.insertBattle(b);
            dice.record("ATTACK", b.getId(), memberId, MonopolyRules.DICE_SIDES, roll, mod);
            return MonopolyViews.battle(b);
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> defend(Long memberId, Long battleId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "DEFEND:" + battleId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyBattle peek = battleMapper.selectBattleById(battleId);
            if (peek == null) throw MonopolyErrors.notFound("BATTLE_NOT_FOUND", "没有这场抢夺");
            if (!memberId.equals(peek.getDefenderMemberId())) throw MonopolyErrors.forbidden("NOT_DEFENDER", "你不是守方");
            checkOpen(peek);
            guard.checkAtShop(memberId, shops.peek(peek.getShopId()), cmd.location(), cmd.deviceId());
            MonopolyShop shop = shops.lock(peek.getShopId());
            MonopolyBattle b = battleMapper.selectBattleByIdForUpdate(battleId);
            checkOpen(b);
            MonopolyWallet wallet = ledger.lockWallet(memberId);
            int mod = MonopolyRules.diceModifier(wallet.getReputation());
            int roll = dice.roll("DEFEND", battleId, memberId, MonopolyRules.DICE_SIDES, mod);
            return resolve(b, shop, roll, mod, false);
        });
    }

    private void checkOpen(MonopolyBattle b)
    {
        if (!"OPEN".equals(b.getStatus())) throw MonopolyErrors.conflict("BATTLE_CLOSED", "这场抢夺已经结束");
        if (clock.now().isAfter(b.getDefendDeadline())) {
            throw MonopolyErrors.conflict("DEFEND_WINDOW_CLOSED", "守店时间已过");
        }
    }

    private Map<String, Object> resolve(MonopolyBattle b, MonopolyShop shop, int defendRoll, int defendMod, boolean auto)
    {
        LocalDateTime now = clock.now();
        b.setDefendRoll(defendRoll);
        b.setDefendMod(defendMod);
        b.setDefendAuto(auto ? 1 : 0);
        b.setResolvedAt(now);
        boolean ai = "AI".equals(b.getAttackerType());
        if (!b.getDefenderMemberId().equals(shop.getHolderMemberId())) {
            // 窗口内店铺已易主或褪色:这场抢夺作废,押金退回。
            b.setStatus("VOID");
            if (!ai && b.getStake() > 0) {
                ledger.change(b.getAttackerMemberId(), b.getStake(), "TAKEOVER_REFUND", "BATTLE", b.getId(),
                        "stake:refund:" + b.getId());
            }
        } else if (MonopolyRules.attackerWins(b.getAttackRoll() + b.getAttackMod(), defendRoll + defendMod)) {
            b.setStatus("TAKEN");
            shops.refundPendingOffers(shop.getId(), "CANCELLED");
            if (ai) {
                // PROPOSED:AI 抢下 = 店铺降一级;已是 1 级则释放为空店。
                if (shop.getLevel() > 1) {
                    shop.setLevel(shop.getLevel() - 1);
                } else {
                    MonopolyShopState.release(shop);
                }
            } else {
                int level = shop.getLevel() + (b.getRaised() == 1 ? 1 : 0);
                MonopolyShopState.takeOver(shop, b.getAttackerMemberId(), level, now);
            }
            shops.save(shop);
        } else {
            b.setStatus("DEFENDED");
        }
        if (battleMapper.resolveBattle(b) != 1) {
            throw MonopolyErrors.conflict("BATTLE_CLOSED", "这场抢夺已经结束");
        }
        return MonopolyViews.battle(b);
    }

    @Override
    public Map<String, Object> battle(Long memberId, Long battleId)
    {
        MonopolyBattle b = battleMapper.selectBattleById(battleId);
        if (b == null || !(memberId.equals(b.getAttackerMemberId()) || memberId.equals(b.getDefenderMemberId()))) {
            throw MonopolyErrors.notFound("BATTLE_NOT_FOUND", "没有这场抢夺");
        }
        return MonopolyViews.battle(b);
    }

    @Override
    public Map<String, Object> incomingBattles(Long memberId)
    {
        List<Map<String, Object>> items = new ArrayList<>();
        for (MonopolyBattle b : battleMapper.selectOpenBattlesForDefender(memberId)) items.add(MonopolyViews.battle(b));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("items", items);
        return m;
    }

    @Override
    public List<Long> expiredBattleIds(int limit)
    {
        return battleMapper.selectExpiredOpenBattleIds(clock.now(), limit);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean resolveExpiredBattle(Long battleId)
    {
        MonopolyBattle peek = battleMapper.selectBattleById(battleId);
        if (peek == null || !"OPEN".equals(peek.getStatus()) || !clock.now().isAfter(peek.getDefendDeadline())) return false;
        MonopolyShop shop = shops.lock(peek.getShopId());
        MonopolyBattle b = battleMapper.selectBattleByIdForUpdate(battleId);
        if (!"OPEN".equals(b.getStatus())) return false;
        int roll = dice.roll("DEFEND_AUTO", battleId, b.getDefenderMemberId(), MonopolyRules.DICE_SIDES, 0);
        resolve(b, shop, roll, 0, true);
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Long aiAttack()
    {
        LocalDateTime now = clock.now();
        LocalDateTime last = battleMapper.selectLastAiAttackAt();
        if (last != null && Duration.between(last, now).getSeconds() < MonopolyRules.AI_GLOBAL_INTERVAL_SECONDS) return null;
        List<MonopolyShop> targets = shopMapper.selectAiTargets(now,
                now.minusSeconds(MonopolyRules.AI_PER_SHOP_INTERVAL_SECONDS), 50);
        if (targets.isEmpty()) return null;
        int pick = dice.roll("AI_PICK", null, null, targets.size(), 0);
        MonopolyShop shop = shops.lock(targets.get(pick - 1).getId());
        if (shop.getHolderMemberId() == null
                || (shop.getProtectedUntil() != null && shop.getProtectedUntil().isAfter(now))
                || (shop.getShieldUntil() != null && shop.getShieldUntil().isAfter(now))
                || battleMapper.countOpenBattles(shop.getId()) > 0) {
            return null;
        }
        int roll = dice.draw(MonopolyRules.DICE_SIDES);
        MonopolyBattle b = new MonopolyBattle();
        b.setShopId(shop.getId());
        b.setAttackerType("AI");
        b.setDefenderMemberId(shop.getHolderMemberId());
        b.setRaised(0);
        b.setStake(0);
        b.setAttackRoll(roll);
        b.setAttackMod(0);
        b.setStatus("OPEN");
        b.setDefendDeadline(now.plusSeconds(MonopolyRules.DEFEND_WINDOW_SECONDS));
        b.setCreateTime(now);
        battleMapper.insertBattle(b);
        dice.record("AI_ATTACK", b.getId(), null, MonopolyRules.DICE_SIDES, roll, 0);
        return b.getId();
    }

    // ───────────────────────────── 收购 ─────────────────────────────

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> makeOffer(Long memberId, Long shopId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "OFFER:" + shopId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(shopId);
            Long holder = shop.getHolderMemberId();
            if (holder == null) throw MonopolyErrors.conflict("SHOP_EMPTY", "空店不用收购,直接圈下");
            if (memberId.equals(holder)) throw MonopolyErrors.conflict("OWN_SHOP", "这是你自己的店");
            guard.assertNotLinked(memberId, holder);
            shops.lockWallets(memberId);
            MonopolyWallet wallet = ledger.lockWallet(memberId);
            if (!MonopolyRules.unlocked(wallet.getReputation(), MonopolyRules.Unlock.BUYOUT_OFFER)) {
                throw MonopolyErrors.forbidden("UNLOCK_REQUIRED", "声望 Lv" + MonopolyRules.Unlock.BUYOUT_OFFER.level + " 解锁收购");
            }
            if (battleMapper.countPendingOffers(shopId, memberId) > 0) {
                throw MonopolyErrors.conflict("OFFER_EXISTS", "你已经对这家店出过价了");
            }
            MonopolyOffer o = new MonopolyOffer();
            o.setShopId(shopId);
            o.setBuyerMemberId(memberId);
            o.setHolderMemberId(holder);
            o.setPrice(MonopolyRules.buyoutPrice(shop.getTier(), shop.getLevel()));
            o.setStatus("PENDING");
            o.setExpiresAt(now.plusHours(MonopolyRules.OFFER_TTL_HOURS));
            o.setCreateTime(now);
            battleMapper.insertOffer(o);
            ledger.change(memberId, -o.getPrice(), "BUYOUT_ESCROW", "OFFER", o.getId(), "offer:escrow:" + o.getId());
            return MonopolyViews.offer(o);
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> acceptOffer(Long memberId, Long offerId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "OFFER_ACCEPT:" + offerId, () -> {
            guard.registerDevice(memberId, cmd.deviceId());
            MonopolyOffer peek = offerFor(offerId, memberId, true);
            LocalDateTime now = clock.now();
            MonopolyShop shop = shops.lock(peek.getShopId());
            MonopolyOffer o = pendingLocked(offerId);
            if (!now.isBefore(o.getExpiresAt())) throw MonopolyErrors.conflict("OFFER_EXPIRED", "报价已过期");
            if (!memberId.equals(shop.getHolderMemberId())) throw MonopolyErrors.conflict("SHOP_CHANGED", "这家店已经不在你名下");
            guard.assertNotLinked(memberId, o.getBuyerMemberId());
            shops.lockWallets(memberId, o.getBuyerMemberId());
            battleMapper.updateOfferStatus(offerId, "PENDING", "ACCEPTED", now);
            ledger.change(memberId, o.getPrice(), "BUYOUT_PROCEEDS", "OFFER", offerId, "offer:proceeds:" + offerId);
            shops.refundPendingOffers(shop.getId(), "CANCELLED");
            MonopolyShopState.takeOver(shop, o.getBuyerMemberId(), shop.getLevel(), now);
            shops.save(shop);
            o.setStatus("ACCEPTED");
            o.setResolvedAt(now);
            return MonopolyViews.offer(o);
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> declineOffer(Long memberId, Long offerId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "OFFER_DECLINE:" + offerId, () -> {
            offerFor(offerId, memberId, true);
            return closeWithRefund(offerId, "DECLINED");
        });
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> cancelOffer(Long memberId, Long offerId, MonopolyCommand cmd)
    {
        return ledger.once(memberId, cmd.requestId(), "OFFER_CANCEL:" + offerId, () -> {
            offerFor(offerId, memberId, false);
            return closeWithRefund(offerId, "CANCELLED");
        });
    }

    private MonopolyOffer offerFor(Long offerId, Long memberId, boolean asHolder)
    {
        MonopolyOffer o = battleMapper.selectOfferById(offerId);
        if (o == null || !(memberId.equals(o.getHolderMemberId()) || memberId.equals(o.getBuyerMemberId()))) {
            throw MonopolyErrors.notFound("OFFER_NOT_FOUND", "没有这条报价");
        }
        if (asHolder && !memberId.equals(o.getHolderMemberId())) {
            throw MonopolyErrors.forbidden("NOT_OFFER_HOLDER", "只有店主能处理这条报价");
        }
        if (!asHolder && !memberId.equals(o.getBuyerMemberId())) {
            throw MonopolyErrors.forbidden("NOT_OFFER_BUYER", "只有出价人能撤回");
        }
        return o;
    }

    private MonopolyOffer pendingLocked(Long offerId)
    {
        MonopolyOffer o = battleMapper.selectOfferByIdForUpdate(offerId);
        if (o == null || !"PENDING".equals(o.getStatus())) throw MonopolyErrors.conflict("OFFER_CLOSED", "这条报价已经处理过了");
        return o;
    }

    private Map<String, Object> closeWithRefund(Long offerId, String to)
    {
        LocalDateTime now = clock.now();
        MonopolyOffer o = pendingLocked(offerId);
        shops.lockWallets(o.getBuyerMemberId());
        battleMapper.updateOfferStatus(offerId, "PENDING", to, now);
        ledger.change(o.getBuyerMemberId(), o.getPrice(), "BUYOUT_REFUND", "OFFER", offerId, "offer:refund:" + offerId);
        o.setStatus(to);
        o.setResolvedAt(now);
        return MonopolyViews.offer(o);
    }

    @Override
    public Map<String, Object> offers(Long memberId, boolean incoming)
    {
        List<Map<String, Object>> items = new ArrayList<>();
        for (MonopolyOffer o : battleMapper.selectOffers(memberId, incoming, 50)) items.add(MonopolyViews.offer(o));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("items", items);
        return m;
    }

    @Override
    public List<Long> expiredOfferIds(int limit)
    {
        return battleMapper.selectExpiredOfferIds(clock.now(), limit);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean expireOffer(Long offerId)
    {
        MonopolyOffer o = battleMapper.selectOfferByIdForUpdate(offerId);
        if (o == null || !"PENDING".equals(o.getStatus()) || clock.now().isBefore(o.getExpiresAt())) return false;
        closeWithRefund(offerId, "EXPIRED");
        return true;
    }
}
