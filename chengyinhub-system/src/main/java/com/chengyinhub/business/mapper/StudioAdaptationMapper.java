package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

public interface StudioAdaptationMapper {
    record Source(String workId, int revision, int version, long owner, String projectId, String submissionId,
                  String digest, long grantId, long reviewId) {}
    record Event(long actor, String requestId, String requestHash, String operation, String workId, int revision,
                 int version, int licenseRevision, String projectId, String style, String layout) {}
    record Attribution(long actor, String workId, int revision, int version) {}

    Source source(@Param("work") String work, @Param("revision") int revision, @Param("lock") boolean lock);
    Event latest(@Param("work") String work, @Param("revision") int revision);
    Event prior(@Param("actor") long actor, @Param("request") String request);
    Attribution origin(@Param("project") String project);
    String project(@Param("owner") long owner, @Param("submission") String submission);
    int append(@Param("source") Source source, @Param("event") Event event);
}
