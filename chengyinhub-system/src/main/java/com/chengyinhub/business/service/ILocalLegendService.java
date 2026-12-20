package com.chengyinhub.business.service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** 常客(Local Legend):近 90 天在某据点/商家到访日最多的玩家。每天最多算一次,快慢不影响。 */
public interface ILocalLegendService {
    String STATION = "STATION";
    String MERCHANT = "MERCHANT";

    boolean isEnabled();

    /** 当前「今天」(Asia/Shanghai 日)。 */
    LocalDate today();

    /** 常客页:地点头、常客、榜单、你自己的实时次数与 13 周图、福利、数据不足 90 天、退出状态。 */
    Map<String, Object> place(Long viewer, String placeType, Long placeId);

    /** 据点卡上的一行:常客昵称、常客次数、你的次数。 */
    Map<String, Object> row(Long viewer, String placeType, Long placeId);

    Map<String, Object> optOut(Long viewer);

    Map<String, Object> optIn(Long viewer);

    Map<String, Object> savePerk(Long viewer, String placeType, Long placeId, String text, Integer monthlyLimit);

    Map<String, Object> removePerk(Long viewer, String placeType, Long placeId);

    /** 夜间任务:下一批待重算地点 id(keyset,已在 forDate 算过的跳过)。 */
    List<Long> candidatePlaces(String placeType, LocalDate forDate, long afterId, int limit);

    /** 夜间任务:整块重算一个地点的快照榜(先删后插,同事务;可重跑,结果相同)。返回上榜人数。 */
    int recomputePlace(String placeType, Long placeId, LocalDate forDate);
}
