package com.chengyinhub.business.mapper;

import java.math.BigDecimal;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Aggregate projections only. Every query requires the authenticated publishing member. */
public interface PublisherInsightsMapper {
    record Topic(long topicId, String title) {}
    record Totals(long topicId, String title, long participantCount, long playerCount,
                  long runCount, long completedRunCount, long ratingCount, BigDecimal averageRating) {}
    record Node(long nodeId, String title, long answerCount, long wrongCount, long hintCount) {}

    record Population(long participants, long players, long finishers, long reviewers, Double averageStars) {}
    record NodeSample(long nodeId, long actors, long respondents, long errors, long helped) {}
    record VisibleNode(long nodeId, String title) {}

    Topic owned(@Param("memberId") long memberId, @Param("topicId") long topicId);
    List<VisibleNode> visibleNodes(@Param("memberId") long memberId, @Param("topicId") long topicId);
    Population population(@Param("memberId") long memberId, @Param("topicId") long topicId,
                          @Param("start") long start, @Param("end") long end);
    List<NodeSample> samples(@Param("memberId") long memberId, @Param("topicId") long topicId,
                             @Param("start") long start, @Param("end") long end);

    List<Topic> topics(@Param("memberId") long memberId, @Param("beforeTopicId") Long beforeTopicId,
                       @Param("limit") int limit);
    Totals totals(@Param("memberId") long memberId, @Param("topicId") long topicId);
    List<Node> nodes(@Param("memberId") long memberId, @Param("topicId") long topicId);
}
