package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Only the trusted channel may supply its own generated room UUID and completion fact. */
public interface StudioReleaseRunMapper {
    record Totals(long runs, long completed) {}

    Long approvedId(@Param("submission") String submission, @Param("digest") String digest);
    Totals totals(@Param("owner") long owner, @Param("submission") String submission);
    int opened(@Param("submission") String submission, @Param("room") String room);
    String lockedRelease(@Param("room") String room, @Param("digest") String digest);
    int restore(@Param("submission") String submission, @Param("room") String room,
                @Param("digest") String digest, @Param("opened") long opened);
    int passed(@Param("room") String room, @Param("scenes") List<Integer> scenes);
    int completeAt(@Param("submission") String submission, @Param("room") String room,
                   @Param("completed") long completed);
    int stage(@Param("room") String room, @Param("scene") int scene, @Param("passed") boolean passed);
    int finish(@Param("room") String room);

    record Measure(int scene, Integer errors, Integer elapsed) {}
    int measures(@Param("room") String room, @Param("rows") List<Measure> rows);
    String publishedRelease(@Param("room") String room, @Param("work") String work, @Param("revision") int revision,
                            @Param("edition") String edition);
    record MemoryStage(String game, String field) {}
    List<MemoryStage> completedStages(@Param("release") String release, @Param("room") String room);
    Integer observedStage(@Param("release") String release, @Param("room") String room, @Param("scene") int scene);
    int report(@Param("release") String release, @Param("room") String room, @Param("scene") int scene,
               @Param("hint") int hint, @Param("exit") int exit);
}
