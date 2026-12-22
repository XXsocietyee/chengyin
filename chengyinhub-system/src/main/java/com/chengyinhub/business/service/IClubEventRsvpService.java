package com.chengyinhub.business.service;

import java.util.Map;

/**
 * be-clubs 俱乐部活动闭环:回复(意向)、分享链接免登录落地页、活动后照片墙。
 * 失败一律抛 ServiceException(code = 403/404/409/422,data.reason = 稳定原因码)。
 */
public interface IClubEventRsvpService {

    Map<String, Object> rsvp(Long memberId, Long activityId, String response, String shareToken);

    Map<String, Object> summary(Long memberId, Long activityId, String shareToken);

    Map<String, Object> guests(Long memberId, Long activityId, String response, Long beforeId);

    Map<String, Object> shareLink(Long memberId, Long activityId, boolean rotate);

    Map<String, Object> invite(String token);

    /** 来宾回复前置检查(不读请求体):总闸关 404;来宾开关关或 PII 密钥缺失 409 GUEST_REPLY_OFF。 */
    void requireGuestReplyOpen();

    Map<String, Object> guestRsvp(String token, String response, String name, String contactType, String contact);

    Map<String, Object> photos(Long memberId, Long activityId, Long beforeId);

    Map<String, Object> addPhoto(Long memberId, Long activityId, Long mediaAssetId);

    Map<String, Object> removePhoto(Long memberId, Long photoId);
}
