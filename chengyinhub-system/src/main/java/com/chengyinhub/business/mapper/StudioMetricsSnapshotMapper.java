package com.chengyinhub.business.mapper;

import java.time.LocalDate;
import org.apache.ibatis.annotations.Param;

public interface StudioMetricsSnapshotMapper {
    String read(@Param("owner") long owner, @Param("subject") String subject, @Param("week") LocalDate week);
    void seal(@Param("owner") long owner, @Param("subject") String subject, @Param("week") LocalDate week,
              @Param("payload") String payload);
}
