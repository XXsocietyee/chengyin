package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyOffer;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.mapper.monopoly.MonopolyBattleMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyPlayMapper;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** 店铺读写的共用步骤:加锁读 + 推进风化 + 乐观锁写回、街区快照、按序锁钱包、易主时退还报价、今日路线打点。 */
@Component
public class MonopolyShopSupport
{
    @Autowired
    private MonopolyShopMapper shopMapper;

    @Autowired
    private MonopolyBattleMapper battleMapper;

    @Autowired
    private MonopolyPlayMapper playMapper;

    @Autowired
    private MonopolyLedgerService ledger;

    @Autowired
    private MonopolyClock clock;

    /** 不加锁读,并在内存中推进风化(不写回)。 */
    public MonopolyShop peek(Long shopId)
    {
        MonopolyShop shop = shopId == null ? null : shopMapper.selectShopById(shopId);
        if (shop == null || shop.getStatus() == null || shop.getStatus() != 1) {
            throw MonopolyErrors.notFound("SHOP_NOT_FOUND", "没有这家店");
        }
        MonopolyShopState.advance(shop, clock.now());
        return shop;
    }

    /** 事务内加锁读;风化有变化则先写回(变成褪色时顺带退还挂着的收购报价)。 */
    public MonopolyShop lock(Long shopId)
    {
        MonopolyShop shop = shopId == null ? null : shopMapper.selectShopByIdForUpdate(shopId);
        if (shop == null || shop.getStatus() == null || shop.getStatus() != 1) {
            throw MonopolyErrors.notFound("SHOP_NOT_FOUND", "没有这家店");
        }
        Long holderBefore = shop.getHolderMemberId();
        if (MonopolyShopState.advance(shop, clock.now())) {
            save(shop);
            if (holderBefore != null && shop.getHolderMemberId() == null) {
                refundPendingOffers(shop.getId(), "CANCELLED");
            }
        }
        return shop;
    }

    public void save(MonopolyShop shop)
    {
        if (shopMapper.updateShopState(shop) != 1) {
            throw MonopolyErrors.conflict("SHOP_CHANGED", "店铺状态刚变了,请刷新");
        }
        shop.setVersion(shop.getVersion() + 1);
    }

    /** 街区内全部店(已在内存中推进风化),色组计算用。 */
    public List<MonopolyShop> district(Long districtId)
    {
        List<MonopolyShop> shops = shopMapper.selectShopsByDistrict(districtId);
        LocalDateTime now = clock.now();
        for (MonopolyShop s : shops) MonopolyShopState.advance(s, now);
        return shops;
    }

    /** 同一事务里涉及多个钱包时按 member_id 升序加锁,避免互访死锁。 */
    public void lockWallets(Long... memberIds)
    {
        TreeSet<Long> ids = new TreeSet<>();
        for (Long id : memberIds) if (id != null) ids.add(id);
        for (Long id : ids) ledger.lockWallet(id);
    }

    /** 店易主 / 褪色时,挂着的收购报价全部作废并退还托管城币。 */
    public void refundPendingOffers(Long shopId, String toStatus)
    {
        LocalDateTime now = clock.now();
        for (MonopolyOffer o : battleMapper.selectPendingOffersByShop(shopId)) {
            if (battleMapper.updateOfferStatus(o.getId(), "PENDING", toStatus, now) == 1) {
                ledger.change(o.getBuyerMemberId(), o.getPrice(), "BUYOUT_REFUND", "OFFER", o.getId(),
                        "offer:refund:" + o.getId());
            }
        }
    }

    /** 今日路线:这家店若在今天的路线上,标记完成;三家都完成时发一次额外机会卡资格。 */
    public void markRoute(Long memberId, Long shopId)
    {
        LocalDate today = clock.today();
        var route = playMapper.selectRoute(memberId, today);
        if (route == null) return;
        if (shopId.equals(route.getOwnShopId())) playMapper.markRouteDone(memberId, today, "OWN");
        if (shopId.equals(route.getRivalShopId())) playMapper.markRouteDone(memberId, today, "RIVAL");
        if (shopId.equals(route.getEmptyShopId())) playMapper.markRouteDone(memberId, today, "EMPTY");
        playMapper.markRouteBonus(memberId, today);
    }

    /** 本人在一批店的打卡次数。 */
    public Map<Long, Integer> checkinCounts(Long memberId, List<Long> shopIds)
    {
        Map<Long, Integer> out = new HashMap<>();
        if (memberId == null || shopIds.isEmpty()) return out;
        for (Map<String, Object> row : playMapper.selectCheckinCounts(memberId, shopIds)) {
            out.put(((Number) row.get("shopId")).longValue(), ((Number) row.get("cnt")).intValue());
        }
        return out;
    }
}
