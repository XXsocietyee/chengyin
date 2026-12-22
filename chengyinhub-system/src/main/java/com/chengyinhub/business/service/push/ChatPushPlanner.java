package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.ImConversationMember;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Predicate;

/**
 * 新聊天消息该推给谁、锁屏写什么。纯函数,规则全在这里,ImServiceImpl.send 只负责喂数据。
 *
 * <ul>
 *   <li>不推给发送者本人;</li>
 *   <li>不推给对该会话开了免打扰的人(muted=1);</li>
 *   <li>不推给已删除该会话的人(deleted=1,按本条消息到达前的状态);</li>
 *   <li>发送者与收件人任一方拉黑了对方,不推;</li>
 *   <li>消息还不可见(图片内容审核中/未通过、已撤回/下架),一个都不推;</li>
 *   <li>会话被 {@link ChatPushGate#conversationExcluded} 排除(例如私信请求未接受),一个都不推。</li>
 * </ul>
 *
 * 锁屏文案只有「昵称或群名 + 发来一条消息」,消息正文不经过这里。
 */
public final class ChatPushPlanner
{
    public static final String SUFFIX = "发来一条消息";
    static final int NAME_MAX = 20;

    private ChatPushPlanner() { }

    public record Plan(Long conversationId, Long messageId, List<Long> recipients, String lockScreenText, String page) { }

    /**
     * @param partsBeforeSend 会话成员行,读取于本条消息改未读/复活会话之前
     * @param messageVisible  本条消息此刻对收件人可见(审核通过、状态正常)
     * @param blockedWithSender 收件人 → 与发送者之间是否存在任一方向的拉黑
     * @param displayName     单聊为发送者昵称,群聊为群名;空时用「好友」/「群聊」
     */
    public static Plan plan(Long senderId, Long conversationId, Long messageId, boolean group,
                            List<ImConversationMember> partsBeforeSend, boolean messageVisible,
                            Predicate<Long> blockedWithSender, String displayName)
    {
        return plan(senderId, conversationId, messageId, group, partsBeforeSend, messageVisible, false,
                blockedWithSender, displayName);
    }

    /**
     * @param conversationExcluded {@link ChatPushGate#conversationExcluded} 的结果;true 时一个都不推
     */
    public static Plan plan(Long senderId, Long conversationId, Long messageId, boolean group,
                            List<ImConversationMember> partsBeforeSend, boolean messageVisible,
                            boolean conversationExcluded, Predicate<Long> blockedWithSender, String displayName)
    {
        if (!messageVisible || conversationExcluded || senderId == null || conversationId == null || messageId == null || partsBeforeSend == null)
        {
            return new Plan(conversationId, messageId, Collections.emptyList(), "", "");
        }
        List<Long> recipients = new ArrayList<>();
        for (ImConversationMember p : partsBeforeSend)
        {
            Long id = p == null ? null : p.getMemberId();
            if (id == null || id <= 0 || id.equals(senderId)) continue;
            if (Integer.valueOf(1).equals(p.getMuted())) continue;
            if (Integer.valueOf(1).equals(p.getDeleted())) continue;
            if (blockedWithSender.test(id)) continue;
            if (!recipients.contains(id)) recipients.add(id);
        }
        String name = PushOutboxService.clip(displayName, NAME_MAX);
        if (name.isEmpty()) name = group ? "群聊" : "好友";
        String page = PushOutboxService.CHAT_PAGE + "?conversationId=" + conversationId + (group ? "&type=4" : "");
        return new Plan(conversationId, messageId, recipients, name + SUFFIX, page);
    }
}
