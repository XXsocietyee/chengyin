package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.ImConversationMember;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** 聊天推送的每条隐私规则各一条;删掉 ChatPushPlanner 里对应的那一行,对应用例就红。 */
class ChatPushPlannerTest
{
    static ImConversationMember part(long id, Integer muted, Integer deleted)
    {
        ImConversationMember m = new ImConversationMember();
        m.setConversationId(55L);
        m.setMemberId(id);
        m.setMuted(muted);
        m.setDeleted(deleted);
        return m;
    }

    static ChatPushPlanner.Plan plan(List<ImConversationMember> parts, boolean visible, Set<Long> blocked)
    {
        return ChatPushPlanner.plan(1L, 55L, 77L, true, parts, visible, blocked::contains, "城瘾跑团");
    }

    @Test
    void neverToTheSender()
    {
        assertEquals(List.of(2L), plan(List.of(part(1, 0, 0), part(2, 0, 0)), true, Set.of()).recipients());
    }

    @Test
    void neverToSomeoneWhoMutedTheConversation()
    {
        assertEquals(List.of(3L), plan(List.of(part(1, 0, 0), part(2, 1, 0), part(3, 0, 0)), true, Set.of()).recipients());
    }

    @Test
    void neverForAConversationTheMemberDeleted()
    {
        assertEquals(List.of(3L), plan(List.of(part(1, 0, 0), part(2, 0, 1), part(3, 0, 0)), true, Set.of()).recipients());
    }

    @Test
    void neverToEitherSideOfABlock()
    {
        // 收件人 2 拉黑了发送者,或发送者拉黑了 2:谓词按任一方向判断。
        assertEquals(List.of(3L), plan(List.of(part(1, 0, 0), part(2, 0, 0), part(3, 0, 0)), true, Set.of(2L)).recipients());
    }

    @Test
    void neverForAMessageThatIsNotVisibleYet()
    {
        assertTrue(plan(List.of(part(1, 0, 0), part(2, 0, 0)), false, Set.of()).recipients().isEmpty(),
                "内容审核中或未通过的消息一个都不推");
    }

    @Test
    void lockScreenTextIsNameAndFixedSuffixOnly()
    {
        ChatPushPlanner.Plan group = plan(List.of(part(1, 0, 0), part(2, 0, 0)), true, Set.of());
        assertEquals("城瘾跑团发来一条消息", group.lockScreenText());
        assertEquals("subpackageB/pages/im/chat/index?conversationId=55&type=4", group.page());

        ChatPushPlanner.Plan single = ChatPushPlanner.plan(1L, 56L, 78L, false, List.of(part(1, 0, 0), part(2, 0, 0)),
                true, id -> false, "小王");
        assertEquals("小王发来一条消息", single.lockScreenText());
        assertEquals("subpackageB/pages/im/chat/index?conversationId=56", single.page());

        assertEquals("好友发来一条消息", ChatPushPlanner.plan(1L, 56L, 78L, false, List.of(part(2, 0, 0)), true,
                id -> false, "  ").lockScreenText());
        assertEquals("群聊发来一条消息", ChatPushPlanner.plan(1L, 56L, 78L, true, List.of(part(2, 0, 0)), true,
                id -> false, null).lockScreenText());
        String longName = "一二三四五六七八九十一二三四五六七八九十多余";
        assertEquals("一二三四五六七八九十一二三四五六七八九十发来一条消息", ChatPushPlanner.plan(1L, 56L, 78L, false,
                List.of(part(2, 0, 0)), true, id -> false, longName).lockScreenText());
    }

    @Test
    void neverForAConversationTheGateExcludes()
    {
        // ChatPushGate.conversationExcluded = true(例如私信请求待接受 / 已拒绝):一个都不推。
        ChatPushPlanner.Plan excluded = ChatPushPlanner.plan(1L, 56L, 78L, false, List.of(part(1, 0, 0), part(2, 0, 0)),
                true, true, id -> false, "小王");
        assertTrue(excluded.recipients().isEmpty());
        assertEquals(List.of(2L), ChatPushPlanner.plan(1L, 56L, 78L, false, List.of(part(1, 0, 0), part(2, 0, 0)),
                true, false, id -> false, "小王").recipients());
    }
}
