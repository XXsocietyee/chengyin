package com.chengyinhub.business.service;

import java.util.List;
import java.util.Map;

import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImMessagePin;

/** 群聊扩展（业主 12-19 决定 #47）：编辑、撤回、置顶、群内搜索、慢速模式。 */
public interface IImGroupExtrasService
{
    /** 发送者编辑自己文本消息的时限。 */
    int EDIT_WINDOW_SECONDS = 15 * 60;
    /** 发送者撤回自己消息的时限；群管理员不受限。 */
    int RECALL_WINDOW_SECONDS = 5 * 60;
    /** 每群置顶上限。 */
    int MAX_PINS = 20;
    /** 慢速模式上限（秒）。 */
    int MAX_SLOW_MODE_SECONDS = 3600;
    int MAX_EDIT_LENGTH = 2000;
    int MAX_KEYWORD_LENGTH = 50;

    String ERR_NOT_FOUND = "IM_MESSAGE_NOT_FOUND";
    String ERR_NOT_GROUP = "IM_NOT_GROUP_MESSAGE";
    String ERR_NOT_SENDER = "IM_NOT_MESSAGE_SENDER";
    String ERR_EDIT_TEXT_ONLY = "IM_EDIT_TEXT_ONLY";
    String ERR_EDIT_WINDOW = "IM_EDIT_WINDOW_EXPIRED";
    String ERR_RECALL_WINDOW = "IM_RECALL_WINDOW_EXPIRED";
    String ERR_MESSAGE_STATE = "IM_MESSAGE_STATE_CONFLICT";
    String ERR_ADMIN_REQUIRED = "IM_GROUP_ADMIN_REQUIRED";
    String ERR_PIN_LIMIT = "IM_PIN_LIMIT";
    String ERR_BAD_REQUEST = "IM_BAD_REQUEST";
    String ERR_CONTENT_REJECTED = "IM_CONTENT_REJECTED";
    /** 开关 feature.flag.imGroupExtras 关着(缺行、读失败、未装配都算关)。 */
    String ERR_GROUP_EXTRAS_OFF = "IM_GROUP_EXTRAS_OFF";

    ImMessage edit(Long memberId, Long messageId, String content);

    ImMessage recall(Long memberId, Long messageId);

    ImMessagePin pin(Long memberId, Long messageId);

    void unpin(Long memberId, Long messageId);

    List<ImMessagePin> listPins(Long memberId, Long conversationId);

    /** keyword / senderId / fromDate / toDate（yyyy-MM-dd，含首尾日）至少一项。 */
    Map<String, Object> search(Long memberId, Long conversationId, String keyword, Long senderId,
                               String fromDate, String toDate, Long cursorId, Integer size);

    Map<String, Object> setSlowMode(Long memberId, Long conversationId, Integer seconds);

    Map<String, Object> settings(Long memberId, Long conversationId);
}
