package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PublisherInsightsMapper;
import com.chengyinhub.business.mapper.PublisherInsightsMapper.VisibleNode;
import com.chengyinhub.business.mapper.StudioMetricsSnapshotMapper;
import com.chengyinhub.business.mapper.PublisherInsightsMapper.Topic;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static com.chengyinhub.business.service.support.StudioMetrics.*;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class PublisherInsightsService {
    private static final int PAGE_SIZE = 20;
    private final PublisherInsightsMapper mapper;
    private final StudioMetricsSnapshotMapper snapshots;

    public PublisherInsightsService(PublisherInsightsMapper mapper, StudioMetricsSnapshotMapper snapshots) {
        this.mapper = mapper;
        this.snapshots = snapshots;
    }

    public record Page(List<Topic> topics, boolean hasMore) {}
    public record NodeReport(long nodeId, Share wrong, Share hints) {}
    public record Week(String weekStart, Band participants, Band players, Share completion, Band reviewers,
                       Stars rating, List<NodeReport> nodes) {}
    public record Metrics(long topicId, String title, List<VisibleNode> nodes, List<Week> weeks) {}

    public Page topics(Long memberId, Long beforeTopicId) {
        requireMember(memberId);
        if (beforeTopicId != null && beforeTopicId <= 0) throw new ServiceException("分页参数无效", 400);
        var rows = mapper.topics(memberId, beforeTopicId, PAGE_SIZE + 1);
        boolean more = rows.size() > PAGE_SIZE;
        return new Page(List.copyOf(more ? rows.subList(0, PAGE_SIZE) : rows), more);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Metrics metrics(Long memberId, Long topicId) {
        requireMember(memberId);
        if (topicId == null || topicId <= 0) throw new ServiceException("主题编号无效", 400);
        var row = mapper.owned(memberId, topicId);
        if (row == null) throw new ServiceException("主题不可用", 404);
        var weeks = closedWeeks(snapshots, memberId, "topic:" + topicId, Week.class, window -> {
            var p = mapper.population(memberId, topicId, window.start(), window.end());
            if (p == null) throw new ServiceException("主题不可用", 404);
            var samples = mapper.samples(memberId, topicId, window.start(), window.end());
            boolean activity = p.participants() > 0 || p.players() > 0 || samples.stream().anyMatch(n -> n.actors() > 0);
            var results = samples.stream()
                    .map(n -> new NodeReport(n.nodeId(),
                            activity && n.respondents() == 0 ? Share.PENDING : share(n.errors(), n.respondents()),
                            activity && n.actors() == 0 ? Share.PENDING : share(n.helped(), n.actors())))
                    .toList();
            return new Week(window.label(), band(p.participants()), band(p.players()), share(p.finishers(), p.players()),
                    band(p.reviewers()), stars(p.reviewers(), p.averageStars()), results);
        });
        // A cached report is never proof that a topic or a merchant node is still visible.
        var visible = mapper.visibleNodes(memberId, topicId);
        var visibleIds = visible.stream().map(VisibleNode::nodeId).collect(java.util.stream.Collectors.toSet());
        var current = mapper.owned(memberId, topicId);
        if (current == null) throw new ServiceException("主题不可用", 404);
        var filtered = weeks.stream().map(w -> new Week(w.weekStart(), w.participants(), w.players(), w.completion(),
                w.reviewers(), w.rating(), w.nodes().stream()
                .filter(n -> visibleIds.contains(n.nodeId())).toList())).toList();
        return new Metrics(topicId, current.title(), visible, filtered);
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }
}
