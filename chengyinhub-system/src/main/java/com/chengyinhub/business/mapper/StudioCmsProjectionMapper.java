package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Scope checks must still recognize a projection if its rows were changed or the release was removed. */
public interface StudioCmsProjectionMapper {
    boolean existsForTopic(@Param("topicId") long topicId);
    boolean existsForActivity(@Param("activityId") long activityId);
    boolean existsForChapter(@Param("chapterId") long chapterId);
    boolean existsForPlay(@Param("topicId") Long topicId, @Param("activityId") Long activityId,
                          @Param("nodeId") Long nodeId);

    String approvedForUpdate(@Param("owner") long owner, @Param("submission") String submission,
                             @Param("digest") String digest);
    Long boundTopicForUpdate(@Param("owner") long owner, @Param("submission") String submission);

    int bind(@Param("owner") long owner, @Param("submission") String submission, @Param("digest") String digest,
             @Param("topicId") long topicId, @Param("activityId") long activityId, @Param("count") int count);
    int bindNodes(@Param("owner") long owner, @Param("submission") String submission, @Param("digest") String digest);

    record Row(long topicId, long activityId, int sceneCount, int sceneNo, long nodeId, String nodeName) {}
    List<Row> read(@Param("owner") long owner, @Param("submission") String submission, @Param("digest") String digest);
}
