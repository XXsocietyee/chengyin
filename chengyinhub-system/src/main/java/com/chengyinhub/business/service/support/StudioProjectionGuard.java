package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Projection identities never confer ordinary CMS write, sale or play permissions. */
@Component
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioProjectionGuard {
    private final StudioCmsProjectionMapper projections;

    public StudioProjectionGuard(StudioCmsProjectionMapper projections) {
        this.projections = projections;
    }

    public void rejectTopic(Long topicId) {
        if (topicId != null && topicId > 0 && projections.existsForTopic(topicId)) throw unavailable();
    }

    public void rejectActivity(Long activityId) {
        if (isProjectedActivity(activityId)) throw unavailable();
    }

    public boolean isProjectedActivity(Long activityId) {
        return activityId != null && activityId > 0 && projections.existsForActivity(activityId);
    }

    public void rejectChapter(Long chapterId) {
        if (chapterId != null && chapterId > 0 && projections.existsForChapter(chapterId)) throw unavailable();
    }

    public boolean blocksPlay(Long topicId, Long activityId, Long nodeId) {
        return projections.existsForPlay(topicId, activityId, nodeId);
    }

    public void rejectCheckinNode(Long topicId, Long nodeId) {
        if (blocksPlay(topicId, null, nodeId)) throw unavailable();
    }

    private static ServiceException unavailable() {
        return new ServiceException("当前内容不支持此操作", 403);
    }
}
