package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;
import com.chengyinhub.business.domain.ImMessage;

/**
 * IM 消息 Mapper
 */
public interface ImMessageMapper
{
    public int insertImMessage(ImMessage message);

    public ImMessage selectImMessageById(Long id);

    ImMessage selectLatestViewerVisibleForShare(@Param("conversationId") Long conversationId,
            @Param("viewerMemberId") Long viewerMemberId);

    /** 显式已读位：只接受当前读者在该会话可见的消息作为截止点。 */
    ImMessage selectViewerVisibleByIdForShare(@Param("conversationId") Long conversationId,
            @Param("viewerMemberId") Long viewerMemberId, @Param("id") Long id);

    /** 原发送回执只读查询：完整唯一键范围，不加行锁或改变消息状态。 */
    ImMessage selectByClientMessageId(@Param("conversationId") Long conversationId,
            @Param("senderId") Long senderId, @Param("clientMessageId") String clientMessageId);

    ImMessage selectByClientMessageIdForUpdate(@Param("conversationId") Long conversationId,
            @Param("senderId") Long senderId, @Param("clientMessageId") String clientMessageId);

    /** 按内容安全异步检测的 trace_id 反查消息(图片送检回调用) */
    public ImMessage selectByTraceId(@Param("traceId") String traceId);

    /** 内容安全回调终态：必须同时匹配 id + trace，0 行不能当成功。 */
    int applyMediaCheckResult(@Param("id") Long id, @Param("traceId") String traceId,
                              @Param("risky") boolean risky);

    /** 会话消息分页(cursorId>0 时取该id之前的更早消息, 倒序) */
    public List<ImMessage> selectPage(@Param("conversationId") Long conversationId,
                                      @Param("cursorId") Long cursorId, @Param("size") Integer size);

    List<ImMessage> selectVisiblePage(@Param("conversationId") Long conversationId,
                                    @Param("viewerMemberId") Long viewerMemberId,
                                    @Param("cursorId") Long cursorId, @Param("size") Integer size);

    /** 增量补拉：按可见序(visible_at,id)正序取 afterId 之后当前读者可见的消息。 */
    List<ImMessage> selectVisibleAfter(@Param("conversationId") Long conversationId,
                                       @Param("viewerMemberId") Long viewerMemberId,
                                       @Param("afterId") Long afterId, @Param("size") Integer size);

    public int updateStatus(@Param("id") Long id, @Param("status") Integer status);

    /** 条件迁移 status:仅当前为 fromStatus 时改成 toStatus;返回命中行数(0/1)。 */
    int transitionStatus(@Param("id") Long id, @Param("fromStatus") Integer fromStatus,
                         @Param("toStatus") Integer toStatus);

    // ===== 12-19 #46/#47：私信闸与群聊扩展（只新增语句，不改既有语句） =====

    /** 会话里是否已有会员发出的消息(sender_id>0)；用于识别闸上线前已存在的历史会话。 */
    int countUserMessages(@Param("conversationId") Long conversationId);

    /** 编辑：仅发送者、文本、正常状态且在编辑窗口内命中 1 行。 */
    int updateEditedText(@Param("id") Long id, @Param("senderId") Long senderId, @Param("content") String content,
                         @Param("extraJson") String extraJson, @Param("windowSeconds") int windowSeconds);

    /** 发送者撤回：仅正常状态且在撤回窗口内命中 1 行；原文清空，留痕在 im_message_revision。 */
    int recallBySender(@Param("id") Long id, @Param("senderId") Long senderId,
                       @Param("extraJson") String extraJson, @Param("windowSeconds") int windowSeconds);

    /** 管理员撤回：不限时间，仍只迁移正常状态的本群消息。 */
    int recallByAdmin(@Param("id") Long id, @Param("conversationId") Long conversationId,
                      @Param("extraJson") String extraJson);

    /** 慢速模式：距该成员在本群上一条消息还需等待的秒数；从未发过返回 null。 */
    Long selectSlowModeRetryAfter(@Param("conversationId") Long conversationId, @Param("senderId") Long senderId,
                                  @Param("seconds") int seconds);

    /**
     * 在会话行锁之后重新读消息：flushCache 绕过 MyBatis 一级缓存（同一事务里锁前已读过同一 id），
     * 配合调用方的 READ COMMITTED 读到锁前已提交的撤回/编辑，不加行锁（不改变与媒体审核的锁序）。
     */
    ImMessage selectImMessageByIdLatest(@Param("id") Long id);

    /** 变更流：按 id 取本会话里当前读者可见的消息（与消息列表同一可见性）。 */
    List<ImMessage> selectVisibleByIds(@Param("conversationId") Long conversationId,
                                       @Param("viewerMemberId") Long viewerMemberId, @Param("ids") List<Long> ids);

    /** 群内搜索：只搜当前读者可见的正常消息，按 id 倒序游标分页。 */
    List<ImMessage> searchGroupMessages(@Param("conversationId") Long conversationId,
                                        @Param("viewerMemberId") Long viewerMemberId,
                                        @Param("keyword") String keyword, @Param("senderId") Long senderId,
                                        @Param("fromTime") String fromTime, @Param("toTime") String toTime,
                                        @Param("cursorId") Long cursorId, @Param("size") int size);

    // ===== 2026-12-22 注销覆盖:已注销账号发出的消息(只由 AccountChatMessageEraser 调用) =====

    /** 本人(须已注销)尚未清空的消息 id,按 id 正序;撤回的行与待审图片不在内。 */
    List<Long> selectErasableIdsBySender(@Param("senderId") Long senderId, @Param("afterId") long afterId,
                                         @Param("limit") int limit);

    /** 同一条件下加行锁重读这一批;并发的另一轮在这里等,随后读到已清空的行就不再处理。 */
    List<ImMessage> selectErasableBySenderForUpdate(@Param("senderId") Long senderId, @Param("ids") List<Long> ids);

    /** remaining = 尚未清空的(不含撤回),pending_images = 其中仍在审核的图片。只读计数。 */
    java.util.Map<String, Object> countBySenderForErasure(@Param("senderId") Long senderId);

    /** 清空为中性的「消息已删除」;返回实际改动的行数。 */
    int eraseSentByDeletedAccount(@Param("senderId") Long senderId, @Param("ids") List<Long> ids);
}
