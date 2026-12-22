package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ClubLeadCheckin;
import com.chengyinhub.business.domain.ClubLeadState;
import com.chengyinhub.business.domain.dto.TopicWorkspaceDTO;
import com.chengyinhub.business.domain.dto.ClubFulfillmentWorkspaceDTO;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * P1 俱乐部带领 Mapper(state + checkin)。
 */
public interface ClubLeadMapper {
    ClubLeadState selectByActivity(@Param("activityId") Long activityId);

    ClubLeadState selectByActivityForUpdate(@Param("activityId") Long activityId);

    /** 与领队委派/交接使用相同的 club 行锁，不能使用旧 state 的缓存领队授权。 */
    Long lockClubOwner(@Param("clubId") Long clubId);

    int unlockChapterCas(@Param("activityId") Long activityId,
                         @Param("storedLeaderId") Long storedLeaderId,
                         @Param("leaderId") Long leaderId,
                         @Param("expectedChapterId") Long expectedChapterId,
                         @Param("targetChapterId") Long targetChapterId);

    int insertClubLeadState(ClubLeadState state);

    /** 按 id 更新(leaderMemberId/currentChapterId/broadcast/status,<if> 空不覆盖) */
    int updateClubLeadState(ClubLeadState state);

    int insertCheckin(ClubLeadCheckin checkin);

    List<ClubLeadCheckin> selectCheckins(@Param("activityId") Long activityId);

    /** 主题下所有带队活动的履约状态，供后台主题工作台只读调证。 */
    List<ClubLeadState> selectStatesByTopic(@Param("topicId") Long topicId);

    /** 后台带队场次列表(§4.6 跨主题只读):state × activity × topic × club × 领队昵称 + 报名/到场计数;三筛全可空 */
    List<java.util.Map<String, Object>> selectRunList(@Param("topicId") Long topicId,
                                                       @Param("clubId") Long clubId,
                                                       @Param("status") Integer status);

    /** 后台场次名册(只读):该场报名 × 到场打卡;no-show 由展示层按「已付∧未核销∧未到场」判 */
    List<java.util.Map<String, Object>> selectManifest(@Param("activityId") Long activityId);

    /** 后台场次「流程经过的商家」:该主题各章节**生效**供给(生效两轴口径同 liveOffer,别裸 status=1) */
    List<java.util.Map<String, Object>> selectTopicMerchants(@Param("topicId") Long topicId);

    /** 主题工作台的带队场次投影，含集合事实与责任领队显示名，不返回名册。 */
    List<TopicWorkspaceDTO.ClubFulfillment.Session> selectLeadSessionsByTopic(@Param("topicId") Long topicId);

    /** 主题工作台批量读取到场集合，只用于聚合计数。 */
    List<TopicWorkspaceDTO.ClubFulfillment.AttendanceMarker> selectLeadAttendanceByTopic(@Param("topicId") Long topicId);

    /** 俱乐部 360 批量读取已生效承接下的带队场次。 */
    List<ClubFulfillmentWorkspaceDTO.Session> selectFulfillmentSessionsByClub(@Param("clubId") Long clubId);

    /** 俱乐部 360 批量读取上述场次的集合签到。 */
    List<ClubFulfillmentWorkspaceDTO.Attendance> selectFulfillmentAttendanceByClub(@Param("clubId") Long clubId);

    // ===== 俱乐部聚会到场签到 / 亲临现场印章 / 勋章(feature.flag.clubMeetupCheckin)=====
    // 仍以 club_lead_checkin 为唯一到场事实;不懒建 club_lead_state(那会让本场进入「集合中」闸)。

    /** 写到场事实(带 method / distance_m);uk(activity_id, member_id) 撞键 = 已签到。 */
    int insertMeetupCheckin(ClubLeadCheckin checkin);

    /** 本人在本场的到场事实(含旧 /arrive 行)。 */
    ClubLeadCheckin selectMemberCheckin(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    /** 本场已支付且报名成功(与 /arrive、team-progress 同一资格口径)。 */
    int countPaidRegistration(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    /** 本场已支付且报名成功的去重人数。 */
    int countPaidRegistrations(@Param("activityId") Long activityId);

    /** 本人有效到场次数(俱乐部活动、未删除、未被更正为未到)。 */
    int countEffectiveCheckins(@Param("memberId") Long memberId);

    /** 本人最近的到场印章(活动名/俱乐部/城市,不含任何坐标)。 */
    List<java.util.Map<String, Object>> selectMemberStamps(@Param("memberId") Long memberId, @Param("limit") int limit);

    /** 本人带过的场次数:本人是该场领队,且除本人外至少 minCheckins 人有效到场。 */
    int countLedEvents(@Param("memberId") Long memberId, @Param("minCheckins") int minCheckins);

    /** 本场除 excludeMemberId 外的有效到场人数。 */
    int countOtherEffectiveCheckins(@Param("activityId") Long activityId, @Param("excludeMemberId") Long excludeMemberId);

    /** 领队视图名单:有效到场者昵称/头像/时间/方式。 */
    List<java.util.Map<String, Object>> selectMeetupRoster(@Param("activityId") Long activityId);

    /** 团码哈希与失效时间(只读;state 不存在返回 null)。 */
    java.util.Map<String, Object> selectCheckinCode(@Param("activityId") Long activityId);

    /** 换发团码:只在集合中/行进中的场次上写,已结算场次 0 行。 */
    int updateCheckinCode(@Param("activityId") Long activityId,
                          @Param("hash") String hash,
                          @Param("expiresAt") java.util.Date expiresAt);

    /** 1 = club_lead_checkin 已有 distance_m 列(migration_20261219_club_loop_checkin.sql);旧库为 0。 */
    int checkinDistanceColumnExists();

    /** 注销:到场行保留(领队与结算要用),只清本人的签到距离。 */
    int clearCheckinDistanceByMember(@Param("memberId") Long memberId);
}
