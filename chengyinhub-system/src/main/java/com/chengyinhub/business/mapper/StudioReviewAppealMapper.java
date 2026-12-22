package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** One appeal per returned version. Author reads are owner-scoped; reviewer reads use the immutable copy. */
public interface StudioReviewAppealMapper {
    record Appeal(long id, String appealId, String submissionId, long ownerId, String requestId, String text,
                  String status, Long returnedBy, String returnedRequestId, String withdrawRequestId,
                  Long deciderId, String decideRequestId, String reason, Date createdAt, Date decidedAt) {}
    record Version(String submissionId, int version, String status, String feedback,
                   Long reviewerId, String reviewRequestId) {}
    record Source(String submissionId, int version, String status, String feedback, String digest, String document,
                  Long reviewerId, String reviewRequestId) {}
    record Entry(long id, String appealId, String submissionId, int version, Date createdAt) {}

    Long lockMember(@Param("member") long member);

    Version ownVersion(@Param("owner") long owner, @Param("submission") String submission, @Param("lock") boolean lock);

    Appeal bySubmission(@Param("submission") String submission, @Param("lock") boolean lock);

    Appeal byRequest(@Param("owner") long owner, @Param("request") String request);

    Appeal byId(@Param("appeal") String appeal, @Param("lock") boolean lock);

    Appeal byDecision(@Param("decider") long decider, @Param("request") String request);

    int insert(@Param("appeal") String appeal, @Param("owner") long owner, @Param("submission") String submission,
               @Param("request") String request, @Param("text") String text,
               @Param("returnedBy") long returnedBy, @Param("returnedRequest") String returnedRequest);

    int withdraw(@Param("owner") long owner, @Param("appeal") String appeal, @Param("request") String request);

    int decide(@Param("appeal") String appeal, @Param("decider") long decider, @Param("request") String request,
               @Param("status") String status, @Param("reason") String reason);

    /** Back to review only while the version is still the exact REJECTED decision that was appealed. */
    int reopen(@Param("submission") String submission, @Param("reviewer") long reviewer,
               @Param("request") String request);

    Source source(@Param("submission") String submission, @Param("lock") boolean lock);

    List<Entry> queue(@Param("before") Long before, @Param("limit") int limit);
}
