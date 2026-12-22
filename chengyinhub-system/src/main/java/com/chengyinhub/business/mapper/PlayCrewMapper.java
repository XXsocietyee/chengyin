package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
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
}
