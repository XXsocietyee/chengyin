package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioAdaptationMapper;
import com.chengyinhub.business.service.support.StudioAdaptationService.Credit;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/** A project keeps its credit across short-lived vault generations. Never trust imported credit. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioAdaptationOrigin {
    private final StudioAdaptationMapper ledger;

    public StudioAdaptationOrigin(StudioAdaptationMapper ledger) {
        this.ledger = ledger;
    }

    /** Ordinary projects have no credit. A reserved project never becomes an ordinary one for another user. */
    public Credit requireProject(long member, UUID projectId) {
        if (member <= 0 || projectId == null) throw missing();
        var row = ledger.origin(projectId.toString());
        if (row == null) return null;
        if (row.actor() != member) throw missing();
        return new Credit(UUID.fromString(row.workId()), row.revision(), row.version());
    }

    public Credit requireSubmission(long owner, UUID submissionId) {
        if (owner <= 0 || submissionId == null) throw missing();
        String project = ledger.project(owner, submissionId.toString());
        if (project == null) throw missing();
        return requireProject(owner, UUID.fromString(project));
    }

    private static ServiceException missing() { return new ServiceException("采用来源不可用",404); }
}
