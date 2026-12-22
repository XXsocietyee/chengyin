package com.chengyinhub.business.mapper.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyDeed;
import com.chengyinhub.business.domain.monopoly.MonopolyFix;
import com.chengyinhub.business.domain.monopoly.MonopolyPresence;
import com.chengyinhub.business.domain.monopoly.MonopolyRoute;
import com.chengyinhub.business.domain.monopoly.MonopolyVisit;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** 城市大富翁打卡、停留、地契、位置判定、设备关联、今日路线、机会卡。 */
public interface MonopolyPlayMapper
{
    int insertVisit(MonopolyVisit visit);

    int countVisits(@Param("memberId") Long memberId, @Param("shopId") Long shopId, @Param("kind") String kind);

    /** 本人在一批店的打卡次数:[{shopId, cnt}]。 */
    List<Map<String, Object>> selectCheckinCounts(@Param("memberId") Long memberId, @Param("shopIds") List<Long> shopIds);

    int countVisitOn(@Param("memberId") Long memberId, @Param("shopId") Long shopId, @Param("kind") String kind,
                     @Param("day") LocalDate day);

    /** 在我的店留下痕迹的人(按时间倒序);匿名打卡不回访客 id。 */
    List<Map<String, Object>> selectMarksOnHolder(@Param("holderId") Long holderId, @Param("limit") int limit);

    int insertDeed(MonopolyDeed deed);

    List<MonopolyDeed> selectDeeds(@Param("memberId") Long memberId);

    int insertPresence(MonopolyPresence presence);

    MonopolyPresence selectOpenPresence(@Param("memberId") Long memberId, @Param("shopId") Long shopId,
                                        @Param("kind") String kind);

    int closePresences(@Param("memberId") Long memberId, @Param("shopId") Long shopId, @Param("kind") String kind,
                       @Param("status") String status, @Param("at") LocalDateTime at);

    int insertFix(MonopolyFix fix);

    MonopolyFix selectLastEvaluatedFix(@Param("memberId") Long memberId);

    MonopolyFix selectLastAcceptedFix(@Param("memberId") Long memberId);

    List<MonopolyFix> selectAcceptedFixesSince(@Param("memberId") Long memberId, @Param("since") LocalDateTime since);

    int countDeviceLink(@Param("deviceId") String deviceId, @Param("memberId") Long memberId);

    int countDeviceMembersSince(@Param("deviceId") String deviceId, @Param("since") LocalDateTime since);

    int upsertDeviceLink(@Param("deviceId") String deviceId, @Param("memberId") Long memberId,
                         @Param("now") LocalDateTime now);

    int countSharedDevices(@Param("a") Long a, @Param("b") Long b);

    MonopolyRoute selectRoute(@Param("memberId") Long memberId, @Param("day") LocalDate day);

    int insertRouteIgnore(MonopolyRoute route);

    int markRouteDone(@Param("memberId") Long memberId, @Param("day") LocalDate day, @Param("slot") String slot);

    int markRouteBonus(@Param("memberId") Long memberId, @Param("day") LocalDate day);

    int countChanceDraws(@Param("memberId") Long memberId, @Param("day") LocalDate day);

    int insertChanceDraw(@Param("memberId") Long memberId, @Param("day") LocalDate day, @Param("drawNo") int drawNo,
                         @Param("cardCode") String cardCode, @Param("reward") int reward);
}
