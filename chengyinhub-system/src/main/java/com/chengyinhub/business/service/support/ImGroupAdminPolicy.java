package com.chengyinhub.business.service.support;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;

/**
 * 群管理员判定（12-19 #47）。真源是群背后的业务关系，不是 IM 成员行：
 * <ul>
 *   <li>俱乐部群 club_&lt;id&gt;：主理人，或有效的 CLUB_CO_OWNER / CLUB_OPERATOR；</li>
 *   <li>队伍群 team_&lt;id&gt;：仍在队的队长；</li>
 *   <li>局群 hangout_&lt;id&gt;：局主（建群时 role=1 灌入）。</li>
 * </ul>
 * 其它会话一律不是管理员。
 */
@Component
public class ImGroupAdminPolicy
{
    @Autowired
    private ImGroupExtrasMapper extrasMapper;

    public boolean isAdmin(ImConversation conversation, Long memberId)
    {
        if (conversation == null || memberId == null || memberId <= 0
                || !Integer.valueOf(ImConversation.TYPE_GROUP).equals(conversation.getType()))
        {
            return false;
        }
        String bizKey = conversation.getBizKey();
        Long clubId = idOf(bizKey, "club_");
        if (clubId != null) return extrasMapper.countClubAdmin(clubId, memberId) > 0;
        Long teamId = idOf(bizKey, "team_");
        if (teamId != null) return extrasMapper.countTeamLeader(teamId, memberId) > 0;
        if (idOf(bizKey, "hangout_") != null)
        {
            return extrasMapper.countHangoutOwner(conversation.getId(), memberId) > 0;
        }
        return false;
    }

    static Long idOf(String bizKey, String prefix)
    {
        if (bizKey == null || !bizKey.startsWith(prefix)) return null;
        try
        {
            long id = Long.parseLong(bizKey.substring(prefix.length()));
            return id > 0 ? id : null;
        }
        catch (NumberFormatException e)
        {
            return null;
        }
    }
}
