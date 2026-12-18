package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.LocalLegendPerk;
import com.chengyinhub.business.domain.LocalLegendPreference;
import com.chengyinhub.business.domain.vo.LocalLegendBoardRow;
import com.chengyinhub.business.domain.vo.LocalLegendPlace;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Date;
import java.util.List;

/**
 * 常客(Local Legend)。到访真源 = roam_shop_visit 中 source_type=1(roam_poi 据点)的行:
 * 服务端按据点真坐标校验到点、需位置授权,每会话每据点一行。一天最多算一次 = count(distinct 到访日)。
 * 到访日按库里 DATETIME 墙钟取日期:连接串 serverTimezone=GMT+8,即 Asia/Shanghai 日。
 * placeType: STATION = roam_poi.id;MERCHANT = mms_merchant.id(聚合其名下 type=2 的全部据点)。
 */
public interface LocalLegendMapper {

    /** 夜间重算候选:窗口内有到访、或已有旧榜(用于清空过期榜)且今天还没算过的据点;按 id keyset 分页。 */
    List<Long> selectStationCandidates(@Param("windowStart") LocalDateTime windowStart,
                                       @Param("windowEnd") LocalDateTime windowEnd,
                                       @Param("forDate") LocalDate forDate,
                                       @Param("afterId") long afterId,
                                       @Param("limit") int limit);

    List<Long> selectMerchantCandidates(@Param("windowStart") LocalDateTime windowStart,
                                        @Param("windowEnd") LocalDateTime windowEnd,
                                        @Param("forDate") LocalDate forDate,
                                        @Param("afterId") long afterId,
                                        @Param("limit") int limit);

    /** 某地点窗口内每人的不同到访日数,已排除退出者、注销者,并按重新加入日截断;按排名序返回前 limit 名。 */
    List<LocalLegendBoardRow> selectPlaceAggregates(@Param("placeType") String placeType,
                                                    @Param("placeId") Long placeId,
                                                    @Param("windowStart") LocalDateTime windowStart,
                                                    @Param("windowEnd") LocalDateTime windowEnd,
                                                    @Param("limit") int limit);

    int deleteBoard(@Param("placeType") String placeType, @Param("placeId") Long placeId);

    int insertBoardRows(@Param("rows") List<LocalLegendBoardRow> rows);

    /** 读榜:快照行 + 昵称头像;读时再滤掉此刻已退出或已注销的人(退出立即生效,不等夜间重算)。 */
    List<LocalLegendBoardRow> selectVisibleBoard(@Param("placeType") String placeType,
                                                 @Param("placeId") Long placeId,
                                                 @Param("limit") int limit);

    /** 某人在某地点 since 之后的不同到访日(含 countedFrom 截断),用于「你自己」的实时次数和 13 周图。 */
    List<LocalDate> selectMemberVisitDays(@Param("placeType") String placeType,
                                          @Param("placeId") Long placeId,
                                          @Param("memberId") Long memberId,
                                          @Param("since") LocalDateTime since,
                                          @Param("until") LocalDateTime until);

    /** 窗口内计入的不同到访人数(已排除退出者)。 */
    int countPlaceVisitors(@Param("placeType") String placeType,
                           @Param("placeId") Long placeId,
                           @Param("windowStart") LocalDateTime windowStart,
                           @Param("windowEnd") LocalDateTime windowEnd);

    /** 玩家可见的据点(上架 + 审核口径与 RoamMapper.cityNodeContentApproved 一致;挂商家的须商家仍有效)。 */
    LocalLegendPlace selectStationPlace(@Param("poiId") Long poiId);

    /** 有效商家(过审、启用、未删)且名下至少一个上架据点。 */
    LocalLegendPlace selectMerchantPlace(@Param("merchantId") Long merchantId);

    LocalLegendPreference selectPreference(@Param("memberId") Long memberId);

    int upsertOptOut(@Param("memberId") Long memberId, @Param("now") Date now);

    int optIn(@Param("memberId") Long memberId, @Param("countedFrom") LocalDateTime countedFrom,
              @Param("now") Date now);

    /** 生效福利;据点福利还要求写入福利的商家此刻仍是该据点 owner(据点易主后旧福利不再展示)。 */
    LocalLegendPerk selectActivePerk(@Param("placeType") String placeType, @Param("placeId") Long placeId);

    /** 归属校验:据点 type=2 且 merchant_id = 当前商家。 */
    int countOwnedStation(@Param("poiId") Long poiId, @Param("merchantId") Long merchantId);

    int upsertPerk(LocalLegendPerk perk);

    int removePerk(@Param("placeType") String placeType, @Param("placeId") Long placeId,
                   @Param("merchantId") Long merchantId, @Param("now") Date now);
}
