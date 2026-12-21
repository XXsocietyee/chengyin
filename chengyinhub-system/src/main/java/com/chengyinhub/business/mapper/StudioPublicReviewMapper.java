package com.chengyinhub.business.mapper;

import java.time.Instant;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioPublicReviewMapper {
    record Source(String submissionId, String digest, int version, String document) {}
    record Row(long id, long owner, String submissionId, String digest, long grantId,
               String status, String reason, Instant appliedAt, boolean authorized) {}
    record Ticket(long reviewId, String submissionId, int version, String status, String digest, Instant appliedAt) {}
    record Appeal(long reviewId, long reviewerId, String reason) {}
    record Event(String actorType, String operation, String resultStatus, String reason, Instant createdAt) {}

    Source source(@Param("owner") long owner, @Param("submission") String submission, @Param("lock") boolean lock);
    Row latest(@Param("owner") long owner, @Param("submission") String submission, @Param("lock") boolean lock);
    Row lookup(@Param("review") long review);
    Appeal predecessor(@Param("row") Row row, @Param("applied") boolean applied);
    int insert(@Param("owner") long owner, @Param("submission") String submission,
               @Param("digest") String digest, @Param("grant") long grant);
    int transition(@Param("row") Row row, @Param("next") String next, @Param("reason") String reason);
    String receipt(@Param("domain") String domain, @Param("actor") long actor, @Param("request") String request);
    int log(@Param("row") Row row, @Param("domain") String domain, @Param("actor") long actor,
            @Param("request") String request, @Param("hash") String hash, @Param("operation") String operation,
            @Param("result") String result, @Param("reason") String reason);
    List<Ticket> queue(@Param("reviewer") long reviewer, @Param("before") Long before, @Param("status") String status);
    List<Event> audit(@Param("review") long review);
}
