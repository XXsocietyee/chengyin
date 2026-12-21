package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioDirectoryMapper {
    record Work(long id, String workId, long owner, int revision) {}
    record Row(long id, String workId, long owner, int revision, String editionId, String submissionId,
               String digest, int version, long grantId, long reviewId, int rollout, String region, String reason,
               long topicId, long activityId, boolean listed, String title, int scenes) {}
    record Rehearsal(int revision, int scenes, int paths, int visits, int turns, int cooperative, int kitBoards) {}
    record Change(String submissionId, String digest, int revision, long reviewId,
                  int rollout, String region, String reason) {}

    void prepare(@Param("owner") long owner, @Param("submission") String submission, @Param("id") String id);
    Work owned(@Param("owner") long owner, @Param("submission") String submission, @Param("lock") boolean lock);
    Change prior(@Param("owner") long owner, @Param("request") String request);
    int append(@Param("owner") long owner, @Param("work") String work, @Param("edition") String edition,
               @Param("grant") long grant, @Param("request") String request, @Param("action") Change action);
    int saveRehearsal(@Param("owner") long owner, @Param("work") String work,
                      @Param("request") String request, @Param("r") Rehearsal r);
    List<Rehearsal> rehearsals(@Param("owner") long owner, @Param("work") String work,
                               @Param("revisions") List<Integer> revisions);
    int advance(@Param("owner") long owner, @Param("work") String work, @Param("revision") int revision);
    Row current(@Param("work") String work, @Param("lock") boolean lock);
    List<Row> catalog(@Param("before") Long before, @Param("region") String region);
    List<Row> history(@Param("owner") long owner, @Param("work") String work, @Param("before") Integer before);
}
