package com.chengyinhub.business.service.impl;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import com.chengyinhub.business.domain.AiGenerationUsage;
import com.chengyinhub.business.mapper.AiGenerationLogMapper;

@Service
public class AiGenerationUsageService {
    private final AiGenerationLogMapper logs;

    public AiGenerationUsageService(AiGenerationLogMapper logs) {
        this.logs = logs;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AiGenerationUsage read(boolean byTopic, long id, LocalDate day) {
        if (id <= 0 || day == null) throw new IllegalArgumentException("Invalid usage scope");
        boolean available = logs.hasTopicColumn();
        if (byTopic && !available) return new AiGenerationUsage(false, null, null);
        var counts = logs.usageLogs(byTopic ? null : id, byTopic ? id : null, available, day, day.plusDays(1));
        if (counts == null) throw new IllegalStateException("Missing log totals");
        AiGenerationUsage.Receipts receipts = null;
        if (!byTopic && logs.hasUsageReceipts()) {
            receipts = logs.usageReceipts(id, day.format(DateTimeFormatter.BASIC_ISO_DATE));
            if (receipts == null) throw new IllegalStateException("Missing receipt totals");
        }
        return new AiGenerationUsage(available, counts, receipts);
    }
}
