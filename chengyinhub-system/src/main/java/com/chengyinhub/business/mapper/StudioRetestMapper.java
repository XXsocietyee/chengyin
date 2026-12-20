package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

public interface StudioRetestMapper {
    record Plan(long topicId, long nodeId, int revision, String observation, String change,
                String targetVersion, String criterion, boolean resolved) {}

    Plan read(@Param("memberId") long memberId, @Param("topicId") long topicId,
              @Param("nodeId") long nodeId, @Param("lock") boolean lock);
    String receipt(@Param("memberId") long memberId, @Param("request") String request);
    int remember(@Param("memberId") long memberId, @Param("request") String request, @Param("hash") String hash);
    int insert(@Param("memberId") long memberId, @Param("plan") Plan plan);
    int update(@Param("memberId") long memberId, @Param("plan") Plan plan);
}
