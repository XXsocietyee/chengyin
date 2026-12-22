package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.AppDiagnosticReport;
import com.chengyinhub.business.mapper.AppDiagnosticReportMapper;
import com.chengyinhub.business.service.IAppDiagnosticsService;
import com.chengyinhub.business.service.support.MetricKitEnvelopeParser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** be-platform L09:先整体解析校验,再逐条 INSERT IGNORE(按 payload_sha256 幂等)。 */
@Service
public class AppDiagnosticsServiceImpl implements IAppDiagnosticsService {
    @Autowired
    private AppDiagnosticReportMapper appDiagnosticReportMapper;

    private Clock clock = Clock.systemUTC();

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> ingest(String body) {
        List<AppDiagnosticReport> reports = MetricKitEnvelopeParser.parse(body, clock.instant());
        int accepted = 0;
        for (AppDiagnosticReport report : reports) {
            accepted += appDiagnosticReportMapper.insertIgnore(report) == 1 ? 1 : 0;
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("accepted", accepted);
        data.put("duplicates", reports.size() - accepted);
        return data;
    }
}
