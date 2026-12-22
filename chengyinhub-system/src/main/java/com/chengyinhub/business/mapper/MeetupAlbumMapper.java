package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.MeetupAlbumPhoto;
import com.chengyinhub.business.domain.MeetupAlbumShare;
import java.util.Date;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;

/** 活动相册的唯一表 owner(meetup_album_*)。参与者判定口径见 docs/api/meetup-album.md「ALBUM_PARTICIPANT」。 */
public interface MeetupAlbumMapper {
    /** 场次主办方(cms_activity.member_id);场次不存在或已删为 null。 */
    Long selectActivityHost(@Param("activityId") Long activityId);

    /** ALBUM_PARTICIPANT:有效报名(已付或免费、未取消、未退款)且到过场(已核销或打过卡)。 */
    boolean isParticipant(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    boolean nodeOnActivityRoute(@Param("activityId") Long activityId, @Param("nodeId") Long nodeId);

    /** 锁住场次行(cms_activity 已有的行),同一场的落库串行,计数与插入之间不会被另一次上传插队。 */
    Long lockActivityForUpdate(@Param("activityId") Long activityId);

    int countPhotosByPhotographer(@Param("activityId") Long activityId, @Param("memberId") Long memberId);

    int insertPhoto(MeetupAlbumPhoto photo);

    MeetupAlbumPhoto selectPhotoForUpdate(@Param("photoId") Long photoId);

    MeetupAlbumPhoto selectPhotoView(@Param("photoId") Long photoId, @Param("viewerId") Long viewerId);

    List<MeetupAlbumPhoto> selectAlbumPage(@Param("activityId") Long activityId, @Param("viewerId") Long viewerId,
                                           @Param("offset") int offset, @Param("limit") int limit);

    List<MeetupAlbumPhoto> selectMinePage(@Param("memberId") Long memberId,
                                          @Param("offset") int offset, @Param("limit") int limit);

    int hidePhoto(@Param("photoId") Long photoId, @Param("now") Date now);

    int decidePhoto(@Param("photoId") Long photoId, @Param("state") String state,
                    @Param("reviewStatus") String reviewStatus, @Param("reason") String reason,
                    @Param("reviewedBy") String reviewedBy, @Param("now") Date now);

    int deletePhoto(@Param("photoId") Long photoId);

    boolean hasTakedown(@Param("photoId") Long photoId, @Param("memberId") Long memberId);

    int insertTakedown(@Param("photoId") Long photoId, @Param("activityId") Long activityId,
                       @Param("memberId") Long memberId, @Param("now") Date now);

    int deleteTakedownsOfPhoto(@Param("photoId") Long photoId);

    int ensureQuota(@Param("memberId") Long memberId, @Param("activityId") Long activityId);

    /** 原子扣额度:used &lt; limit 才 +1,返回 0 即超限。 */
    int consumeQuota(@Param("memberId") Long memberId, @Param("activityId") Long activityId,
                     @Param("limit") int limit);

    int insertAppeal(@Param("photoId") Long photoId, @Param("memberId") Long memberId,
                     @Param("text") String text, @Param("now") Date now);

    Map<String, Object> selectAppeal(@Param("photoId") Long photoId);

    int deleteAppealOfPhoto(@Param("photoId") Long photoId);

    int insertShare(MeetupAlbumShare share);

    MeetupAlbumShare selectShareById(@Param("shareId") Long shareId);

    MeetupAlbumShare selectShareByTokenHash(@Param("tokenSha256") String tokenSha256);

    int revokeShare(@Param("shareId") Long shareId, @Param("now") Date now);

    // ── 客服 ──
    List<MeetupAlbumPhoto> selectTakedownQueue(@Param("decided") boolean decided,
                                               @Param("offset") int offset, @Param("limit") int limit);

    long countTakedownQueue(@Param("decided") boolean decided);

    MeetupAlbumPhoto selectSupportPhoto(@Param("photoId") Long photoId);

    List<Map<String, Object>> selectTakedownRequests(@Param("photoId") Long photoId);

    // ── 存储对象删除队列 ──
    int enqueuePurge(@Param("objectKey") String objectKey, @Param("now") Date now);

    List<Map<String, Object>> selectDuePurges(@Param("now") Date now, @Param("limit") int limit);

    int claimPurge(@Param("id") Long id, @Param("now") Date now, @Param("leaseUntil") Date leaseUntil);

    int markPurgeDone(@Param("id") Long id, @Param("now") Date now);

    int deferPurge(@Param("id") Long id, @Param("nextAttemptAt") Date nextAttemptAt, @Param("now") Date now);

    // ── 已删除/已取消场次的保留期 ──
    /** 记下已删除(含物理删除)或已取消场次的保留起点;已记过的不改(INSERT IGNORE)。 */
    int markEndedActivities(@Param("now") Date now);

    /** 场次已恢复(未删、未取消):删掉保留起点。 */
    int unmarkRestoredActivities();

    /** 按 id 递增翻页:afterId 之后的到期照片,失败的那张不会挡住后面的。 */
    List<Long> selectExpiredPhotoIds(@Param("cutoff") Date cutoff, @Param("afterId") long afterId,
                                     @Param("limit") int limit);

    /** 锁住照片并复核仍已到期;另一台服务器已处理过就返回 null。 */
    MeetupAlbumPhoto selectExpiredPhotoForUpdate(@Param("photoId") Long photoId, @Param("cutoff") Date cutoff);

    // ── 注销 ──
    int enqueueMemberPhotoPurges(@Param("memberId") Long memberId, @Param("now") Date now);

    int deleteMemberPhotoTakedowns(@Param("memberId") Long memberId);

    int deleteMemberTakedowns(@Param("memberId") Long memberId);

    int deleteMemberQuota(@Param("memberId") Long memberId);

    int deleteMemberAppeals(@Param("memberId") Long memberId);

    int deleteMemberShares(@Param("memberId") Long memberId);

    int deleteMemberPhotos(@Param("memberId") Long memberId);
}
