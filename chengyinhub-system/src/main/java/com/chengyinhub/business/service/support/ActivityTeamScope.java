package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.PlayTeamMapper;

import java.util.Collections;
import java.util.List;

/**
 * 「本人在这一场属于哪支队」的统一口径(R16-DUO roleView 原口径,r17 L15 抽出共用):
 * play_team owner_type=2、owner_id=场次、status ≤ 已出发,且本人在册(play_team_member.status=1)。
 * 同一场多队分不清 → ambiguous;调用方一律按单人处理,不卡人。
 */
public final class ActivityTeamScope {

    public final PlayTeam team;
    public final boolean ambiguous;

    private ActivityTeamScope(PlayTeam team, boolean ambiguous) {
        this.team = team;
        this.ambiguous = ambiguous;
    }

    public static ActivityTeamScope find(PlayTeamMapper mapper, Long memberId, Long activityId) {
        if (mapper == null || memberId == null || activityId == null || activityId <= 0L) return new ActivityTeamScope(null, false);
        List<PlayTeam> teams = mapper.selectMyTeams(memberId);
        PlayTeam team = null;
        for (PlayTeam row : teams == null ? Collections.<PlayTeam>emptyList() : teams) {
            if (row == null || !Integer.valueOf(2).equals(row.getOwnerType())
                    || !activityId.equals(row.getOwnerId())
                    || row.getStatus() == null || row.getStatus() > PlayTeam.STATUS_STARTED) continue;
            if (team != null && !team.getId().equals(row.getId())) return new ActivityTeamScope(null, true);
            team = row;
        }
        return new ActivityTeamScope(team, false);
    }

    /**
     * 局已结束(status=3)后的那支队,只给「结束后仍可用」的功能:本人仍在册、同一场次、结束时刻不早于 {@code since}。
     * 本场还有进行中的队(含多队分不清)时返回 null,不拿旧队顶替。
     */
    public static PlayTeam findEnded(PlayTeamMapper mapper, Long memberId, Long activityId, long since) {
        if (mapper == null || memberId == null || activityId == null || activityId <= 0L) return null;
        ActivityTeamScope live = find(mapper, memberId, activityId);
        if (live.team != null || live.ambiguous) return null;
        List<PlayTeam> teams = mapper.selectMyTeams(memberId);
        PlayTeam latest = null;
        for (PlayTeam row : teams == null ? Collections.<PlayTeam>emptyList() : teams) {
            if (row == null || !Integer.valueOf(2).equals(row.getOwnerType()) || !activityId.equals(row.getOwnerId())
                    || !Integer.valueOf(PlayTeam.STATUS_ENDED).equals(row.getStatus())
                    || row.getUpdateTime() == null || row.getUpdateTime().getTime() < since) continue;
            if (latest == null || row.getUpdateTime().after(latest.getUpdateTime())) latest = row;
        }
        return latest;
    }

    /** 本人在在册名单里的次序(selectActiveMembers 的排序即分配次序);查不到 -1。 */
    public static int indexOf(List<PlayTeamMember> members, Long memberId) {
        if (members == null || memberId == null) return -1;
        for (int i = 0; i < members.size(); i++) {
            PlayTeamMember member = members.get(i);
            if (member != null && memberId.equals(member.getMemberId())) return i;
        }
        return -1;
    }
}
