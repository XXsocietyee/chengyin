package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.clubloop.ClubCalendarFeed;
import org.apache.ibatis.annotations.Param;

import java.util.Date;
import java.util.List;
import java.util.Map;

/** be-clubs 俱乐部日历订阅源与日历条目读取。写入都在 WHERE 带 member_id。 */
public interface ClubCalendarFeedMapper {

    ClubCalendarFeed selectFeedByHash(@Param("tokenHash") String tokenHash);

    ClubCalendarFeed selectFeedByScope(@Param("memberId") Long memberId, @Param("clubKey") Long clubKey);

    int insertFeed(ClubCalendarFeed feed);

    int rotateFeed(@Param("id") Long id, @Param("memberId") Long memberId, @Param("tokenHash") String tokenHash,
                   @Param("now") Date now);

    int revokeFeed(@Param("memberId") Long memberId, @Param("clubKey") Long clubKey, @Param("now") Date now);

    /** 最近一次拉取时间,只在早于 threshold 时回写(小时粒度,日历 App 轮询不放大写入)。 */
    int touchFeed(@Param("id") Long id, @Param("now") Date now, @Param("threshold") Date threshold);

    /**
     * 日历条目。clubId 非空 = 只这个俱乐部;为空 = memberId 所在/所属俱乐部 + 本人回复了「我去/感兴趣」
     * 的公开俱乐部活动。都过父主题在架与仅成员可见主题闸;已取消的也返回(cancelled=1)。
     * newestFirst=true 按开始时间倒序(往期),否则正序。
     */
    List<Map<String, Object>> selectCalendarEvents(@Param("memberId") Long memberId,
                                                   @Param("viewerMemberId") Long viewerMemberId,
                                                   @Param("clubId") Long clubId,
                                                   @Param("rangeStart") Date rangeStart,
                                                   @Param("rangeEnd") Date rangeEnd,
                                                   @Param("newestFirst") boolean newestFirst,
                                                   @Param("withPhotos") boolean withPhotos,
                                                   @Param("limit") int limit);

    /** 注销:订阅人的全部订阅源整行删除(AccountFootprintEraser)。 */
    int eraseFeedsByMember(@Param("memberId") Long memberId);
}
