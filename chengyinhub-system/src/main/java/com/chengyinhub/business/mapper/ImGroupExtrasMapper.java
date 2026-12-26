package com.chengyinhub.business.mapper;

import java.util.List;
import java.util.Map;

import org.apache.ibatis.annotations.Param;

import com.chengyinhub.business.domain.ImMessagePin;

/** 群聊扩展（12-19 #47）：慢速模式设置、置顶、编辑/撤回留痕，以及群管理员身份的只读判定。 */
public interface ImGroupExtrasMapper
{
    Integer selectSlowModeSeconds(@Param("conversationId") Long conversationId);

    int upsertSlowMode(@Param("conversationId") Long conversationId, @Param("seconds") int seconds,
                       @Param("updateBy") Long updateBy);

    /** 俱乐部群管理员：主理人，或有效的 CLUB_CO_OWNER / CLUB_OPERATOR（且仍是正常成员）。 */
    int countClubAdmin(@Param("clubId") Long clubId, @Param("memberId") Long memberId);

    /** 队伍群管理员：仍在队、队伍未结束/未解散的队长（role=1）。 */
    int countTeamLeader(@Param("teamId") Long teamId, @Param("memberId") Long memberId);

    /** 局群管理员：局主（群成员 role=1 且未退群）。 */
    int countHangoutOwner(@Param("conversationId") Long conversationId, @Param("memberId") Long memberId);

    ImMessagePin selectPin(@Param("conversationId") Long conversationId, @Param("messageId") Long messageId);

    /** 只数消息仍为正常状态的置顶：已撤回/已屏蔽消息残留的置顶行不占上限。 */
    int countPins(@Param("conversationId") Long conversationId);

    int insertPin(ImMessagePin pin);

    int deletePin(@Param("conversationId") Long conversationId, @Param("messageId") Long messageId);

    /** 置顶列表：同样只取消息仍为正常状态的行，limit 作用在有效置顶上。 */
    List<ImMessagePin> selectPins(@Param("conversationId") Long conversationId, @Param("limit") int limit);

    /** 变更流：本会话 afterId 之后的留痕 id 与消息 id（只这两列，不读原文），按 id 正序。 */
    List<Map<String, Object>> selectRevisionsAfter(@Param("conversationId") Long conversationId,
                                                   @Param("afterId") Long afterId, @Param("limit") int limit);

    int insertRevision(@Param("messageId") Long messageId, @Param("conversationId") Long conversationId,
                       @Param("actorMemberId") Long actorMemberId, @Param("action") String action,
                       @Param("actorRole") String actorRole, @Param("previousContent") String previousContent,
                       @Param("previousExtraJson") String previousExtraJson, @Param("newContent") String newContent);

    // ===== 2026-12-22 注销覆盖:已注销账号发出的消息的编辑/撤回原文(只由 AccountChatMessageEraser 调用;调用前先确认表存在) =====

    /** 本人(须已注销)发出、留痕里还有原文的消息 id,按 id 正序;撤回的消息也在内。只读。 */
    List<Long> selectRevisedMessageIdsOfErasedSender(@Param("senderId") Long senderId, @Param("afterId") long afterId,
                                                     @Param("limit") int limit);

    /** 加行锁取这些消息留痕里的原文:previous_content, previous_extra_json, new_content。 */
    List<Map<String, Object>> selectRevisionTextsOfErasedSenderForUpdate(@Param("senderId") Long senderId,
                                                                         @Param("messageIds") List<Long> messageIds);

    /** 留痕行、id 与动作不变(变更流位置不变),原文置空;返回实际改动的行数。 */
    int eraseRevisionTextsOfErasedSender(@Param("senderId") Long senderId, @Param("messageIds") List<Long> messageIds);
}
