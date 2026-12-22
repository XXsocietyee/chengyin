package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import org.apache.ibatis.annotations.Param;

import java.util.Date;

/** be-platform L09:MetricKit 诊断上报。 */
public interface AppDiagnosticReportMapper {
    /** INSERT IGNORE:同一 payload_sha256 重复上报返回 0。 */
    int insertIgnore(AppDiagnosticReport report);

    /** 留存清理:删 create_time 早于 cutoff 的行,单批 LIMIT。 */
    int deleteReportsBefore(@Param("cutoff") Date cutoff, @Param("limit") int limit);
}
