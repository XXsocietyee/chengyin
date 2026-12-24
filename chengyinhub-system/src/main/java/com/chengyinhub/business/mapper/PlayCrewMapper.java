package com.chengyinhub.business.mapper;

import java.util.Collection;
import java.util.Date;
import java.util.List;
import com.chengyinhub.business.domain.PlayCrewOpen;
import com.chengyinhub.business.domain.PlayTeamMember;
import org.apache.ibatis.annotations.Param;

/** play_crew 只存建队幂等键与邀请码;成员、人数、到期与群聊仍以 play_team / play_team_member 为真源。 */
public interface PlayCrewMapper {
    Long lockActiveAccount(@Param("member") long member);
    Long created(@Param("createKey") String createKey);
    Long currentTeam(@Param("member") long member, @Param("now") Date now);
    Long lookup(@Param("code") String code);
    String leaderCode(@Param("team") long team, @Param("member") long member);
    Long conversation(@Param("team") long team, @Param("member") long member);
    boolean allowed(@Param("team") long team, @Param("member") long member, @Param("now") Date now);
    Long sentMessage(@Param("conversation") long conversation, @Param("member") long member,
                     @Param("clientMessageId") String clientMessageId);
    Date sentAt(@Param("message") long message);
    int recentPhrases(@Param("member") long member, @Param("conversation") long conversation,
                      @Param("marker") String marker, @Param("markers") List<String> markers,
                      @Param("seconds") int seconds);
    int bind(@Param("team") long team, @Param("member") long member,
             @Param("createKey") String createKey, @Param("code") String code);

    // ---- 公开队伍(play_crew_open,docs/api/play-open-teams.md)
    /** 锁账号行,不看状态(移出队员时对方账号可能已停用)。 */
    Long lockAccount(@Param("member") long member);
    int insertOpen(@Param("team") long team, @Param("kind") String kind, @Param("id") String id,
                   @Param("city") String city, @Param("open") int open, @Param("ms") long ms);
    PlayCrewOpen openRow(@Param("team") long team);
    int updateOpen(@Param("team") long team, @Param("open") int open, @Param("ms") long ms);
    /**
     * 这个游戏里公开、进行中的免费队,新的在前。listing=true:只要还有空位、本人从没进过、没有待审举报的队(列表);
     * false:满员和本人进过的也带上(加入时认 teamRef,满员要回 CREW_FULL,自己的队要回自己的视图)。
     */
    List<PlayCrewOpen> openTeams(@Param("kind") String kind, @Param("id") String id, @Param("city") String city,
                                 @Param("viewer") long viewer, @Param("now") Date now,
                                 @Param("listing") boolean listing, @Param("limit") int limit);
    /** 这些队的在队成员(team_id, member_id, role),一条 SQL。 */
    List<PlayTeamMember> activeMembers(@Param("teams") Collection<Long> teams);
    /** 这支队的全部成员行(含已退出、已移出),只给移出时认 personRef 用。 */
    List<Long> everMemberIds(@Param("team") long team);
    /** 账号注销:删掉此人当队长的队的公开行。 */
    int eraseLeader(@Param("member") long member);
}
