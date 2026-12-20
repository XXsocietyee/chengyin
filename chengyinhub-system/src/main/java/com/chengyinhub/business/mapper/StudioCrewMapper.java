package com.chengyinhub.business.mapper;

import java.util.Date;
import org.apache.ibatis.annotations.Param;

public interface StudioCrewMapper {
    Long lockActiveAccount(@Param("member") long member);
    Long created(@Param("member") long member, @Param("request") String request);
    Long currentTeam(@Param("member") long member, @Param("now") Date now);
    Long lookup(@Param("code") String code);
    String leaderCode(@Param("team") long team, @Param("member") long member);
    Long hiddenConversation(@Param("team") long team, @Param("member") long member);
    boolean allowed(@Param("team") long team, @Param("member") long member, @Param("now") Date now);
    int bind(@Param("team") long team, @Param("member") long member,
             @Param("request") String request, @Param("code") String code);
}
