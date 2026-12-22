package com.chengyinhub.business.service.monopoly;

import java.util.List;
import java.util.Map;

/** 城市大富翁赛季(28 天,目标 + 奖励)与每周城市局过路费。批处理逐条一个事务。 */
public interface IMonopolySeasonService
{
    /** 本人赛季目标进度:持有 5 家店 / 集齐 1 个色组 / 声望 Lv3。 */
    Map<String, Object> progress(Long memberId);

    Map<String, Object> current(Long memberId);

    /** 没有进行中的赛季就开第 1 季;返回进行中赛季 id。 */
    Long ensureSeason();

    /** 已到期待结算的赛季 id;没有返回 null。 */
    Long seasonDueForSettlement();

    List<Long> memberIdsAfter(Long afterId, int limit);

    /** 结算一名玩家(幂等):三项目标全部达成发 ✦500 与「街区之王」称号。 */
    boolean settleMember(Long seasonId, Long memberId);

    /** 标记赛季已结算并开下一季。 */
    Long closeAndRoll(Long seasonId);

    String currentWeekCode();

    List<Long> holderIdsAfter(Long afterId, int limit);

    /** 收一名持有人本周的城市局过路费(每周一次,余额不足只收到 0 为止,不欠账)。 */
    boolean chargeWeeklyToll(Long memberId, String weekCode);

    Map<String, Object> tolls(Long memberId);
}
