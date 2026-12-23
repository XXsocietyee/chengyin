package com.chengyinhub.business.mapper;

import java.util.Date;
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

    // ---- 修改记录的期限（chatRevisionRetentionTask）与注销（AccountFootprintEraser）。原文只在这里读写。
    //      「未结举报」= audit_task 里这条消息（biz_type IM_MESSAGE）的单还开着（status 0 / 3），
    //      或在 reviewedSince 之后才改过（结案后 10 分钟内裁决还能撤回，见 AuditTaskServiceImpl.REVERT_WINDOW_MINUTES）。 ----

    /** 期限两步要用的三张表（im_message_revision / im_message / audit_task）在库里有几张；不到 3 张就整步不做。 */
    int retentionTablesExist();

    /**
     * 原文到期的候选：create_time 早于 cutoff、三列原文还有值、消息上没有未结举报（含刚结案的 10 分钟撤回窗口），
     * 按 id 升序翻页。返回 id、sender_id（消息发送者，原文与文件归他）和三列原文，供先把文件排进删除队列。
     */
    List<Map<String, Object>> selectTextCandidates(@Param("reviewedSince") Date reviewedSince, @Param("cutoff") Date cutoff, @Param("afterId") long afterId,
                                                   @Param("limit") int limit);

    /** 被举报挡住的原文候选数（只数，最多 cap 行）。 */
    int countTextHeldByReport(@Param("reviewedSince") Date reviewedSince, @Param("cutoff") Date cutoff, @Param("cap") int cap);

    /** 清三列原文；条件与候选查询相同（重查举报），cutoff 为 null 时不看期限（注销）。 */
    int clearTextByIds(@Param("reviewedSince") Date reviewedSince, @Param("ids") List<Long> ids, @Param("cutoff") Date cutoff);

    /** 整行到期的候选：create_time 早于 cutoff、原文已清、没有未结举报。按 id 升序翻页。 */
    List<Long> selectRowCandidateIds(@Param("reviewedSince") Date reviewedSince, @Param("cutoff") Date cutoff, @Param("afterId") long afterId,
                                     @Param("limit") int limit);

    /** 整行到期、但原文还没清（原文一步没开或被跳过）的行数，最多 cap 行；这些行不删，先等原文一步。 */
    int countRowsWithText(@Param("cutoff") Date cutoff, @Param("cap") int cap);

    /** 被举报挡住的整行候选数，最多 cap 行。 */
    int countRowsHeldByReport(@Param("reviewedSince") Date reviewedSince, @Param("cutoff") Date cutoff, @Param("cap") int cap);

    int deleteRowsByIds(@Param("reviewedSince") Date reviewedSince, @Param("ids") List<Long> ids, @Param("cutoff") Date cutoff);

    /** 注销：本人发出的消息的修改记录里还有原文、且没有未结举报的行（不论是谁改的、谁撤回的）。 */
    List<Map<String, Object>> selectSentTextRows(@Param("reviewedSince") Date reviewedSince, @Param("memberId") Long memberId);

    /** 注销：本人发出的消息、还有原文、但被未结举报挡住的行数。 */
    int countSentTextHeldByReport(@Param("reviewedSince") Date reviewedSince, @Param("memberId") Long memberId);

    /** 注销：本人当操作人（改了、撤回了，含以管理员身份撤回别人的消息）的修改记录 id。 */
    List<Long> selectActorRevisionIds(@Param("memberId") Long memberId);

    int clearActorByIds(@Param("ids") List<Long> ids, @Param("memberId") Long memberId);

    /** 注销：本人置顶的消息（置顶本身保留给群）。 */
    List<Long> selectPinIdsByMember(@Param("memberId") Long memberId);

    int clearPinnedByIds(@Param("ids") List<Long> ids, @Param("memberId") Long memberId);

    /** 注销：本人最后改过的群设置（慢速模式本身保留给群）。 */
    List<Long> selectSettingIdsByMember(@Param("memberId") Long memberId);

    int clearSettingUpdateByIds(@Param("ids") List<Long> ids, @Param("memberId") Long memberId);

    /**
     * 早于本次改动就已注销的账号还留着的聊天记录行数，只读。键:pins / settings / sent_revision_text /
     * actor_revisions / requests_sent_pending / requests_received。不写任何一行。
     */
    Map<String, Object> countDeletedAccountLeftovers();

    /** 客服查看一条消息的全部修改记录（含原文），按 id 升序；不分页，一条消息的记录数很少。 */
    List<Map<String, Object>> selectRevisionsForSupport(@Param("messageId") Long messageId);

    /** 客服查看：这条消息上有没有未结举报（含刚结案的 10 分钟撤回窗口）。 */
    int countOpenReports(@Param("reviewedSince") Date reviewedSince, @Param("messageId") Long messageId);
}
