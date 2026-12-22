package com.chengyinhub.business.mapper.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyLedgerEntry;
import com.chengyinhub.business.domain.monopoly.MonopolyWallet;
import org.apache.ibatis.annotations.Param;

import java.util.List;
import java.util.Map;

/** 城市大富翁钱包、城币流水、声望流水、写接口幂等回执。 */
public interface MonopolyWalletMapper
{
    MonopolyWallet selectWallet(@Param("memberId") Long memberId);

    MonopolyWallet selectWalletForUpdate(@Param("memberId") Long memberId);

    int insertWalletIgnore(@Param("memberId") Long memberId);

    /** 条件更新:余额不够(结果为负)时影响 0 行。 */
    int applyCoins(@Param("memberId") Long memberId, @Param("delta") long delta);

    int applyReputation(@Param("memberId") Long memberId, @Param("delta") long delta);

    int updateShowStatus(@Param("memberId") Long memberId, @Param("showStatus") int showStatus);

    int updateTitle(@Param("memberId") Long memberId, @Param("title") String title);

    List<Long> selectWalletMemberIds(@Param("afterId") Long afterId, @Param("limit") int limit);

    MonopolyLedgerEntry selectLedgerByKey(@Param("ledgerKey") String ledgerKey);

    int insertLedger(MonopolyLedgerEntry entry);

    List<MonopolyLedgerEntry> selectLedger(@Param("memberId") Long memberId, @Param("beforeId") Long beforeId,
                                           @Param("limit") int limit);

    int countReputationKey(@Param("logKey") String logKey);

    int insertReputationLog(@Param("memberId") Long memberId, @Param("delta") int delta,
                            @Param("after") long after, @Param("reason") String reason,
                            @Param("refId") Long refId, @Param("logKey") String logKey);

    int insertRequestIgnore(@Param("memberId") Long memberId, @Param("requestId") String requestId,
                            @Param("action") String action);

    Map<String, Object> selectRequest(@Param("memberId") Long memberId, @Param("requestId") String requestId);

    int updateRequestResponse(@Param("memberId") Long memberId, @Param("requestId") String requestId,
                              @Param("responseJson") String responseJson);
}
