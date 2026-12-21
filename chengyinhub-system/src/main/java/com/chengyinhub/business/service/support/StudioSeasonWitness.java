package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioSeasonMapper;
import com.chengyinhub.common.exception.ServiceException;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Checks an existing signed team playthrough. No GPS, player memory or arrival assertion. */
@Component
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
class StudioSeasonWitness {
    private final StudioMemoryService games;
    private final StudioDirectoryMapper works;
    private final StudioDirectoryService directory;
    private final StudioPublicReviewService reviews;
    private final StudioSiteBindingService sites;

    StudioSeasonWitness(StudioMemoryService games, StudioDirectoryMapper works, StudioDirectoryService directory,
                        StudioPublicReviewService reviews, StudioSiteBindingService sites) {
        this.games = games;
        this.works = works;
        this.directory = directory;
        this.reviews = reviews;
        this.sites = sites;
    }

    StudioDirectoryMapper.Row edition(long member, StudioMemoryService.Read input, boolean lock) {
        var room = games.requireContribution(member, input);
        var ref = room.publication();
        var row = works.current(ref.workId(), false);
        // The captain's rollout cohort gated launch. Both verified, contributing seats may participate.
        if (row == null || row.revision() != ref.revision() || !row.editionId().equals(room.releaseId())
                || row.topicId() != ref.topicId() || row.activityId() != ref.activityId() || !directory.visible(row))
            throw missing();
        if (lock && (reviews.requireApprovedForUpdate(row.owner(), UUID.fromString(row.submissionId()),
                row.digest(), row.grantId()) != row.reviewId() || !row.equals(works.current(row.workId(), true))))
            throw missing();
        return row;
    }

    String label(StudioDirectoryMapper.Row edition, StudioSeasonMapper.Site site) {
        var visit = sites.visitInstructions(edition.submissionId(), site.sceneId(), edition.digest());
        return visit == null || visit.revision() != site.bindingRevision() ? null : visit.landmark();
    }

    boolean open(StudioDirectoryMapper.Row edition, StudioSeasonMapper.Site site) {
        return directory.visible(edition) && label(edition,site) != null;
    }

    private static ServiceException missing() { return new ServiceException("当前公开版本不可用",404); }
}
