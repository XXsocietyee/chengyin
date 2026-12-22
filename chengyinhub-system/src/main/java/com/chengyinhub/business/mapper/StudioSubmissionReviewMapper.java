package com.chengyinhub.business.mapper;

import java.time.LocalDateTime;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioSubmissionReviewMapper {
    record Entry(long id, String submissionId, int version, LocalDateTime submittedAt) {}
    record Detail(String submissionId, int version, LocalDateTime submittedAt, String digest, String document, long owner) {}
    record Receipt(String submissionId, String digest, String status, String feedback) {}

    List<Entry> queue(@Param("before") Long before, @Param("limit") int limit);

    Detail pending(@Param("submission") String submission, @Param("lock") boolean lock);

    Receipt receipt(@Param("reviewer") long reviewer, @Param("request") String request);

    int decide(@Param("reviewer") long reviewer, @Param("request") String request,
               @Param("submission") String submission, @Param("digest") String digest,
               @Param("status") String status, @Param("feedback") String feedback);

    /** One note per scene, bound to the decision that returned the version. Offsets are Unicode code points. */
    record Note(String sceneId, String field, int start, int length, String quote, String note) {}

    int insertNote(@Param("owner") long owner, @Param("reviewer") long reviewer, @Param("request") String request,
                   @Param("submission") String submission, @Param("n") Note note);

    List<Note> notes(@Param("submission") String submission, @Param("request") String request);

    /** A PENDING row carries a reviewer only after an accepted appeal reopened it: that reviewer returned it. */
    record Returned(String submissionId, long reviewerId) {}

    List<Returned> reopenedIn(@Param("ids") List<String> ids);

    /** Read under the decision's row lock. Null for a version that was never decided. */
    Long reopenedBy(@Param("submission") String submission);

    /** True when an accepted appeal reopened the version this reviewer request returned. */
    boolean reopened(@Param("reviewer") long reviewer, @Param("request") String request);
}
