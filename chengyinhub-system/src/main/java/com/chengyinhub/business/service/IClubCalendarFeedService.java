package com.chengyinhub.business.service;

import java.util.Map;

/** be-clubs 俱乐部日历:可撤销的 ICS 订阅源 + JSON 列表。失败抛 ServiceException(data.reason)。 */
public interface IClubCalendarFeedService {

    Map<String, Object> subscribe(Long memberId, Long clubId, boolean rotate);

    Map<String, Object> status(Long memberId, Long clubId);

    Map<String, Object> revoke(Long memberId, Long clubId);

    /** 免登录:按 token 渲染 ICS 文本;token 无效/已撤销/开关关一律 ServiceException(404)。 */
    String feed(String token);

    Map<String, Object> events(Long memberId, Long clubId, String range, Integer limit);
}
