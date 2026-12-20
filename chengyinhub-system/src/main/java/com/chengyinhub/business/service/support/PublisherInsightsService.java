package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PublisherInsightsMapper;
import com.chengyinhub.business.mapper.PublisherInsightsMapper.Node;
import com.chengyinhub.business.mapper.PublisherInsightsMapper.Topic;
import com.chengyinhub.common.exception.ServiceException;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class PublisherInsightsService {
    private static final int PAGE_SIZE = 20;
    private final PublisherInsightsMapper mapper;

    public PublisherInsightsService(PublisherInsightsMapper mapper) { this.mapper = mapper; }

    public record Page(List<Topic> topics, boolean hasMore) {}
    public record Metrics(long topicId, String title, long participantCount, long playerCount, long runCount,
                          long completedRunCount, long ratingCount, BigDecimal averageRating, List<Node> nodes) {}

    public Page topics(Long memberId, Long beforeTopicId) {
        requireMember(memberId);
        if (beforeTopicId != null && beforeTopicId <= 0) throw new ServiceException("分页参数无效", 400);
        var rows = mapper.topics(memberId, beforeTopicId, PAGE_SIZE + 1);
        boolean more = rows.size() > PAGE_SIZE;
        return new Page(List.copyOf(more ? rows.subList(0, PAGE_SIZE) : rows), more);
    }

    @Transactional(readOnly = true)
    public Metrics metrics(Long memberId, Long topicId) {
        requireMember(memberId);
        if (topicId == null || topicId <= 0) throw new ServiceException("主题编号无效", 400);
        var row = mapper.totals(memberId, topicId);
        if (row == null) throw new ServiceException("主题不可用", 404);
        return new Metrics(row.topicId(), row.title(), row.participantCount(), row.playerCount(), row.runCount(),
                row.completedRunCount(), row.ratingCount(), row.averageRating(), mapper.nodes(memberId, topicId));
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }
}
