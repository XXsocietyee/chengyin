package com.chengyinhub.business.mapper;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;

/**
 * im_message_erasure_hold:注销清空聊天消息时仍有未了结事项的消息原文(迁移 migration_20261222_deregister_chat_messages.sql)。
 * 只由 AccountChatMessageEraser 调用;调用前先确认表存在。
 */
public interface ImMessageErasureHoldMapper
{
    /** 同一条消息只留一份;重复执行不改已有的一份。 */
    int insertHold(@Param("messageId") Long messageId, @Param("conversationId") Long conversationId,
                   @Param("senderId") Long senderId, @Param("msgType") Integer msgType,
                   @Param("content") String content, @Param("extraJson") String extraJson,
                   @Param("pollJson") String pollJson, @Param("holdReason") String holdReason);

    /** 撤回的消息:照消息现在的样子记一行留证;原文在 im_message_revision,结案后一起清。重复执行不改已有的一份。 */
    int insertHoldFromMessage(@Param("messageId") Long messageId, @Param("senderId") Long senderId,
                              @Param("holdReason") String holdReason);

    /**
     * 这些消息里仍有未了结事项的:message_id, reason(REPORT / SUPPORT_TICKET / ORDER;LEGAL_HOLD 见 countLegalHolds)。只读。
     *
     * @param tables 当前库里确有的相关表;不在内的表按没有数据处理
     */
    List<Map<String, Object>> selectHoldReasons(@Param("senderId") Long senderId, @Param("ids") List<Long> ids,
                                                @Param("tables") Collection<String> tables);

    /** 本人保全中的广场删除任务数(community_erasure_job.legal_hold = 1);大于 0 时本人的消息一律按 LEGAL_HOLD 留证。只读。 */
    int countLegalHolds(@Param("senderId") Long senderId);

    /** 按 message_id 正序取一批留证行。 */
    List<Map<String, Object>> selectHeldAfter(@Param("afterId") long afterId, @Param("limit") int limit);

    /** 加行锁重读一行;另一轮已删掉时返回 null。 */
    Map<String, Object> selectHeldForUpdate(@Param("messageId") Long messageId);

    int deleteHold(@Param("messageId") Long messageId, @Param("senderId") Long senderId);

    int countBySender(@Param("senderId") Long senderId);
}
