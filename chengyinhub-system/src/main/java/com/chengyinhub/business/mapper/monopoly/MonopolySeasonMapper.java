package com.chengyinhub.business.mapper.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolySeason;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** 城市大富翁赛季、赛季结算、每周城市局过路费。 */
public interface MonopolySeasonMapper
{
    MonopolySeason selectActiveSeason();

    MonopolySeason selectLatestSeason();

    MonopolySeason selectSeasonForUpdate(@Param("id") Long id);

    int insertSeason(MonopolySeason season);

    int markSettled(@Param("id") Long id, @Param("at") LocalDateTime at);

    int insertResultIgnore(@Param("seasonId") Long seasonId, @Param("memberId") Long memberId,
                           @Param("shopsHeld") int shopsHeld, @Param("setsCompleted") int setsCompleted,
                           @Param("reputationLevel") int reputationLevel, @Param("goalsMet") int goalsMet,
                           @Param("prizeCoins") int prizeCoins);

    int insertTollIgnore(@Param("memberId") Long memberId, @Param("weekCode") String weekCode,
                         @Param("shopsCount") int shopsCount, @Param("amountDue") int amountDue,
                         @Param("amountPaid") int amountPaid);

    List<Map<String, Object>> selectTolls(@Param("memberId") Long memberId, @Param("limit") int limit);
}
