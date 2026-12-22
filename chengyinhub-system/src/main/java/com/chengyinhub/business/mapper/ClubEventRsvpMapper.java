package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.clubloop.ClubEventPhoto;
import com.chengyinhub.business.domain.clubloop.ClubEventRsvp;
import com.chengyinhub.business.domain.clubloop.ClubEventShareLink;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;
import java.util.Map;

/** be-clubs:俱乐部活动回复 / 分享链接 / 照片墙。所有写入都在 WHERE 里带归属。 */
public interface ClubEventRsvpMapper {

    ClubEventRsvp selectMemberRsvp(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    /** 同一会员同一场只有一行(uk_club_event_rsvp_member);重复提交只改 response 并递增 version。 */
    int upsertMemberRsvp(ClubEventRsvp rsvp);

    /** 免登录回复按 (activity_id, guest_key) 唯一;同一联系方式再回复即改答。 */
    int upsertGuestRsvp(ClubEventRsvp rsvp);

    /** [{response, total}] */
    List<Map<String, Object>> countByResponse(@Param("activityId") Long activityId);

    /** 「我去」的登录会员(昵称+头像),最早回复在前,最多 limit 个。viewerId 非空时去掉与 viewer 互相拉黑(im_block)的人。 */
    List<ClubEventRsvp> selectGoingFaces(@Param("activityId") Long activityId, @Param("viewerId") Long viewerId,
                                         @Param("limit") int limit);

    /** 来宾名单;viewerId 非空时去掉与 viewer 互相拉黑的登录会员(免登录来宾不受影响)。 */
    List<ClubEventRsvp> selectGuests(@Param("activityId") Long activityId, @Param("response") String response,
                                     @Param("beforeId") Long beforeId, @Param("limit") int limit,
                                     @Param("viewerId") Long viewerId);

    ClubEventShareLink selectShareLinkByOwner(@Param("activityId") Long activityId,
                                              @Param("memberId") Long memberId);

    ClubEventShareLink selectShareLinkByToken(@Param("token") String token);

    int insertShareLink(ClubEventShareLink link);

    /** 换新 token(旧链接立即失效);只改本人的那一行。 */
    int rotateShareLink(@Param("id") Long id, @Param("memberId") Long memberId, @Param("token") String token,
                        @Param("now") Date now);

    /** 1 = 该场次的父主题在架且对 viewer 可见(仅成员可见主题闸);viewerMemberId 可空。 */
    int countVisibleActivity(@Param("activityId") Long activityId, @Param("viewerMemberId") Long viewerMemberId);

    /** 系列场次登记的时区(club_event_series.timezone);独立活动无系列时为 null。 */
    String selectEventTimezone(@Param("activityId") Long activityId);

    int countCheckin(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    int insertPhoto(ClubEventPhoto photo);

    ClubEventPhoto selectPhoto(@Param("id") Long id);

    /** 照片墙:只出 VISIBLE 且媒体已审核通过的;按 id 倒序翻页。 */
    List<ClubEventPhoto> selectWall(@Param("activityId") Long activityId, @Param("viewerId") Long viewerId,
                                    @Param("beforeId") Long beforeId, @Param("limit") int limit);

    /** 与 selectWall 同一过滤(含拉黑),总数与列表一致。 */
    int countWall(@Param("activityId") Long activityId, @Param("viewerId") Long viewerId);

    int countMemberPhotos(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    /** 本人删除:WHERE 带 member_id。 */
    int deleteOwnPhoto(@Param("id") Long id, @Param("memberId") Long memberId, @Param("now") Date now);

    /** 主理人隐藏:WHERE 带 activity_id,调用方已校验治理权。 */
    int hidePhoto(@Param("id") Long id, @Param("activityId") Long activityId, @Param("actorId") Long actorId,
                  @Param("now") Date now);

    // ---- 留存(DataRetentionServiceImpl) ----

    /** 1 = 当前库已有 club_event_rsvp(迁移未执行时留存任务跳过这一步,不报错)。 */
    int clubRsvpTableExists();

    /** 一批:活动结束早于 cutoff 的来宾回复清空称呼/联系方式/盲索引,保留行(人数不变)。返回本批改动行数。 */
    int eraseExpiredGuestDetails(@Param("cutoff") Date cutoff, @Param("startCutoff") Date startCutoff,
                                 @Param("now") Date now, @Param("limit") int limit);

    // ---- 注销(AccountFootprintEraser) ----

    int eraseRsvpsByMember(@Param("memberId") Long memberId);

    int eraseShareLinksByMember(@Param("memberId") Long memberId);

    int erasePhotosByMember(@Param("memberId") Long memberId);

    int forgetPhotoHiderByMember(@Param("memberId") Long memberId);
}
