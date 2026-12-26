package com.chengyinhub.business.service;

import java.util.Map;

/** 俱乐部月历场次只读服务(W10a #19)。 */
public interface IClubCalendarService {
    /** 单月最多返回的场次数;超出时 truncated=true,前端不得声称完整排期。 */
    int MAX_SESSIONS_PER_MONTH = 200;

    /**
     * 返回某俱乐部某月(yyyy-MM)的真实场次。可见性由调用方判定后传入:
     * includeUnpublished=true 仅限俱乐部治理者;公开视角按 viewerMemberId 过「仅俱乐部成员可见」主题闸。
     *
     * @return {clubId, month, sessions[], truncated, updatedAt}
     * @throws IllegalArgumentException clubId 缺失或 month 不是 yyyy-MM
     */
    Map<String, Object> monthSessions(Long clubId, String month, boolean includeUnpublished, Long viewerMemberId);

    /**
     * 同上,月份边界与每条的 date 按 {@code zone} 的当地日计算;zone 为 null 时与上面逐字相同(中国时间)。
     * startDate / endDate 仍是中国时间文本;每条另带 startAt / endAt(ISO-8601 UTC)与活动自己的 timezone。
     */
    default Map<String, Object> monthSessions(Long clubId, String month, boolean includeUnpublished,
                                              Long viewerMemberId, java.time.ZoneId zone) {
        return monthSessions(clubId, month, includeUnpublished, viewerMemberId);
    }
}
