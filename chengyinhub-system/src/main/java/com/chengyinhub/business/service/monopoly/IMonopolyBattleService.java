package com.chengyinhub.business.service.monopoly;

import java.util.List;
import java.util.Map;

/** 城市大富翁对抗:d20 抢夺(含加注、AI 进攻)与收购报价。每个批处理条目各自一个事务(由任务逐条调用)。 */
public interface IMonopolyBattleService
{
    Map<String, Object> attack(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> defend(Long memberId, Long battleId, MonopolyCommand cmd);

    Map<String, Object> battle(Long memberId, Long battleId);

    Map<String, Object> incomingBattles(Long memberId);

    List<Long> expiredBattleIds(int limit);

    /** 守方窗口结束仍未掷骰:系统代掷(无加成)并结算。已结算返回 false。 */
    boolean resolveExpiredBattle(Long battleId);

    /** AI 进攻一次(遵守全局 1800 秒、同店 3600 秒的间隔);返回新抢夺 id,没有发起返回 null。 */
    Long aiAttack();

    Map<String, Object> makeOffer(Long memberId, Long shopId, MonopolyCommand cmd);

    Map<String, Object> acceptOffer(Long memberId, Long offerId, MonopolyCommand cmd);

    Map<String, Object> declineOffer(Long memberId, Long offerId, MonopolyCommand cmd);

    Map<String, Object> cancelOffer(Long memberId, Long offerId, MonopolyCommand cmd);

    Map<String, Object> offers(Long memberId, boolean incoming);

    List<Long> expiredOfferIds(int limit);

    boolean expireOffer(Long offerId);
}
