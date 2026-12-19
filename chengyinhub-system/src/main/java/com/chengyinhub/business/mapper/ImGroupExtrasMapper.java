package com.chengyinhub.business.mapper;

import java.util.List;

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

    int countPins(@Param("conversationId") Long conversationId);

    int insertPin(ImMessagePin pin);

    int deletePin(@Param("conversationId") Long conversationId, @Param("messageId") Long messageId);

    List<ImMessagePin> selectPins(@Param("conversationId") Long conversationId, @Param("limit") int limit);

    int insertRevision(@Param("messageId") Long messageId, @Param("conversationId") Long conversationId,
                       @Param("actorMemberId") Long actorMemberId, @Param("action") String action,
                       @Param("actorRole") String actorRole, @Param("previousContent") String previousContent,
                       @Param("previousExtraJson") String previousExtraJson, @Param("newContent") String newContent);
}
