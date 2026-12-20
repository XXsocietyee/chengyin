package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioCmsProjectionMapper;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Durable CMS identities only. Authority to list, play or sign stays in the Studio release service. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioCmsProjectionService {
    private final StudioCmsProjectionMapper projections;
    private final ICmsTopicService topics;
    private final ICmsActivityService activities;
    private final StudioPreviewService preview;
    private final SettlementDebtLedger debts;

    public StudioCmsProjectionService(StudioCmsProjectionMapper projections, ICmsTopicService topics,
                                      ICmsActivityService activities, StudioPreviewService preview,
                                      SettlementDebtLedger debts) {
        this.projections = projections;
        this.topics = topics;
        this.activities = activities;
        this.preview = preview;
        this.debts = debts;
    }

    public record Projection(long topicId, Long activityId, List<Long> nodeIds) {
        public Projection { nodeIds = List.copyOf(nodeIds); }
    }

    /** The outer TEST publication transaction owns the permission decision and commit. */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = Exception.class)
    public Projection ensure(long owner, UUID submission, String digest) {
        String id = key(owner, submission, digest);
        String document = projections.approvedForUpdate(owner, id, digest);
        if (document == null) throw unavailable();
        // Lock the authoritative submission before testing for an existing mapping. Never repair
        // a changed binding by quietly creating another topic or another activity.
        if (projections.boundTopicForUpdate(owner, id) != null) return checked(owner, id, digest);
        var source = StudioCmsMetadata.inspect(document, digest, preview);
        debts.requireNoOverdueDebt(owner);
        String actor = "studio:" + owner;
        Long topicId = topics.createTopicV2(source.draft(), owner, actor);
        if (topicId == null || topicId <= 0) throw changed();
        var activity = source.privateActivity(owner, topicId, actor);
        if (activities.insertCmsActivity(activity) != 1 || activity.getId() == null || activity.getId() <= 0)
            throw changed();
        if (projections.bind(owner, id, digest, topicId, activity.getId(), source.count()) != 1
                || projections.bindNodes(owner, id, digest) != source.count()) throw changed();
        Projection saved = checked(owner, id, digest);
        if (saved.topicId() != topicId || !saved.activityId().equals(activity.getId())
                || saved.nodeIds().size() != source.count()) throw changed();
        return saved;
    }

    @Transactional(readOnly = true)
    public Projection read(long owner, UUID submission, String digest) {
        return checked(owner, key(owner, submission, digest), digest);
    }

    /** A stale card is an ordinary catalog miss, not a rollback of the entire directory page. */
    @Transactional(readOnly = true)
    public Projection findVisible(long owner, UUID submission, String digest) {
        return validated(projections.read(owner, key(owner, submission, digest), digest));
    }

    private Projection checked(long owner, String id, String digest) {
        var rows = projections.read(owner, id, digest);
        if (rows == null || rows.isEmpty()) throw unavailable();
        Projection result = validated(rows);
        if (result == null) throw changed();
        return result;
    }

    private static Projection validated(List<StudioCmsProjectionMapper.Row> rows) {
        if (rows == null || rows.isEmpty()) return null;
        var first = rows.get(0);
        if (rows.size() > 128 || first.sceneCount() != rows.size()
                || first.topicId() <= 0 || first.activityId() <= 0) return null;
        var nodes = new ArrayList<Long>(rows.size());
        var seen = new HashSet<Long>();
        for (var row : rows) {
            if (row.topicId() != first.topicId() || row.activityId() != first.activityId()
                    || row.sceneCount() != rows.size() || row.sceneNo() != nodes.size() + 1
                    || !StudioCmsMetadata.label(row.sceneNo()).equals(row.nodeName())
                    || row.nodeId() <= 0 || !seen.add(row.nodeId())) return null;
            nodes.add(row.nodeId());
        }
        return new Projection(first.topicId(), first.activityId(), nodes);
    }

    private static String key(long owner, UUID submission, String digest) {
        if (owner <= 0 || submission == null || digest == null || !digest.matches("[0-9a-f]{64}"))
            throw new ServiceException("请核对版本信息", 400);
        return submission.toString();
    }

    private static ServiceException unavailable() {
        return new ServiceException("已审版本或关联内容不可用", 404);
    }

    private static ServiceException changed() {
        return new ServiceException("关联主题、活动或场次已变化，请重新核对", 409);
    }
}
