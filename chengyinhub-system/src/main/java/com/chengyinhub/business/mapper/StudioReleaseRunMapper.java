package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

/** Only the trusted channel may supply its own generated room UUID and completion fact. */
public interface StudioReleaseRunMapper {
    record Totals(long runs, long completed) {}

    Long approvedId(@Param("submission") String submission, @Param("digest") String digest);
    Totals totals(@Param("owner") long owner, @Param("submission") String submission);
    int opened(@Param("submission") String submission, @Param("room") String room);
    int stage(@Param("room") String room, @Param("scene") int scene, @Param("passed") boolean passed);
    int finish(@Param("room") String room);
}
