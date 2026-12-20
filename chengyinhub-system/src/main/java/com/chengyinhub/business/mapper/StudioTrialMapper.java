package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioTrialMapper {
    record Source(String submissionId, long owner, String digest, String document) {}
    record Entry(String entryType, long reviewer, String inputDigest, String summary) {}

    Source approved(@Param("submission") String submission, @Param("owner") Long owner,
                    @Param("lock") boolean lock);
    List<Entry> entries(@Param("source") Source source, @Param("lock") boolean lock);
    boolean distinctReviewers(@Param("first") long first, @Param("second") long second);
    int append(@Param("source") Source source, @Param("entry") Entry entry);
}
