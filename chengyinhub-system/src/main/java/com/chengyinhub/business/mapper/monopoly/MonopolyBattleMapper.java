package com.chengyinhub.business.mapper.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyBattle;
import com.chengyinhub.business.domain.monopoly.MonopolyOffer;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

/** 城市大富翁抢夺、随机数审计、收购报价。 */
public interface MonopolyBattleMapper
{
    int insertBattle(MonopolyBattle battle);

    MonopolyBattle selectBattleById(@Param("id") Long id);

    MonopolyBattle selectBattleByIdForUpdate(@Param("id") Long id);

    int countOpenBattles(@Param("shopId") Long shopId);

    List<MonopolyBattle> selectOpenBattlesForDefender(@Param("memberId") Long memberId);

    List<Long> selectExpiredOpenBattleIds(@Param("now") LocalDateTime now, @Param("limit") int limit);

    int resolveBattle(MonopolyBattle battle);

    LocalDateTime selectLastAiAttackAt();

    int insertRoll(@Param("purpose") String purpose, @Param("refId") Long refId, @Param("memberId") Long memberId,
                   @Param("sides") int sides, @Param("value") int value, @Param("modifier") int modifier,
                   @Param("at") LocalDateTime at);

    int insertOffer(MonopolyOffer offer);

    MonopolyOffer selectOfferById(@Param("id") Long id);

    MonopolyOffer selectOfferByIdForUpdate(@Param("id") Long id);

    int countPendingOffers(@Param("shopId") Long shopId, @Param("buyerId") Long buyerId);

    List<MonopolyOffer> selectPendingOffersByShop(@Param("shopId") Long shopId);

    List<MonopolyOffer> selectOffers(@Param("memberId") Long memberId, @Param("incoming") boolean incoming,
                                     @Param("limit") int limit);

    List<Long> selectExpiredOfferIds(@Param("now") LocalDateTime now, @Param("limit") int limit);

    int updateOfferStatus(@Param("id") Long id, @Param("from") String from, @Param("to") String to,
                          @Param("at") LocalDateTime at);
}
