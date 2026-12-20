package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

public interface StudioRetestMapper {
    record Plan(long topicId, long nodeId, int revision, String observation, String change,
                String targetVersion, String criterion, boolean resolved) {}

    record ReleasePlan(String submissionId, String digest, int scene, int revision, String observation,
                       String change, String targetVersion, String criterion, boolean resolved) {}

    String approvedDocument(@Param("memberId") long memberId, @Param("submission") String submission,
                            @Param("digest") String digest, @Param("lock") boolean lock);
    ReleasePlan readRelease(@Param("memberId") long memberId, @Param("submission") String submission,
                            @Param("digest") String digest, @Param("scene") int scene);
    int insertRelease(@Param("memberId") long memberId, @Param("plan") ReleasePlan plan);
    int updateRelease(@Param("memberId") long memberId, @Param("plan") ReleasePlan plan);

    Plan read(@Param("memberId") long memberId, @Param("topicId") long topicId,
              @Param("nodeId") long nodeId, @Param("lock") boolean lock);
    String receipt(@Param("memberId") long memberId, @Param("request") String request);
    int remember(@Param("memberId") long memberId, @Param("request") String request, @Param("hash") String hash);
    int insert(@Param("memberId") long memberId, @Param("plan") Plan plan);
    int update(@Param("memberId") long memberId, @Param("plan") Plan plan);
}
