package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioReleaseReportMapper {
    record Receipt(String reportId, String workId, int revision, String reason, String status) {}
    record HistoryItem(String reportId, String workId, int revision, String reason, String status, long reportedAt) {}
    interface Target {
        String workId();
        int revision();
        long owner();
        String editionId();
        String submissionId();
        String digest();
        long grantId();
        long reviewId();
    }
    record Pending(long id, String reportId, String workId, int revision, int version, String title,
                   long reviewId, String reason, long reportedAt, long owner, String editionId,
                   String submissionId, String digest, long grantId) implements Target {}
    record Case(String workId, int revision, String reason, String status, long reporter, long owner,
                String editionId, String submissionId, String digest, long grantId, long reviewId,
                Long reviewer, String reviewRequest) implements Target {}

    Receipt receipt(@Param("member") long member, @Param("work") String work, @Param("revision") int revision);
    Long ownedCursor(@Param("member") long member, @Param("report") String report);
    List<HistoryItem> history(@Param("member") long member, @Param("before") Long before);
    String submitted(@Param("member") long member, @Param("request") String request);
    int insert(@Param("receipt") Receipt receipt, @Param("member") long member, @Param("request") String request,
               @Param("edition") String edition, @Param("submission") String submission, @Param("now") long now);
    List<Pending> queue(@Param("reviewer") long reviewer, @Param("before") Long before);
    Case find(@Param("report") String report, @Param("lock") boolean lock);
    int decide(@Param("report") String report, @Param("reviewer") long reviewer, @Param("request") String request,
               @Param("status") String status);
}
