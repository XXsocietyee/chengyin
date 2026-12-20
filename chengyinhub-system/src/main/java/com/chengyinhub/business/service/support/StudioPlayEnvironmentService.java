package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.JourneyRules;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.support.rpg.TopicEnvironmentService;
import com.chengyinhub.common.exception.ServiceException;
import java.util.List;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/** TEST 只读环境投影。不读取节点、改写局状态或判定解锁。 */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioPlayEnvironmentService {
    private final CmsTopicMapper topics;
    private final TopicRouteSessionMapper sessions;
    private final PlayNodeAccessService access;
    private final TopicEnvironmentService environment;

    public StudioPlayEnvironmentService(CmsTopicMapper topics, TopicRouteSessionMapper sessions,
                                        PlayNodeAccessService access, TopicEnvironmentService environment) {
        this.topics = topics;
        this.sessions = sessions;
        this.access = access;
        this.environment = environment;
    }

    public record Snapshot(long topicId, boolean enabled, List<String> keys, Map<String, String> environment,
                           String sourceStatus, String fallbackReason, List<?> events) {}

    public Snapshot snapshot(Long memberId, Long topicId) {
        if (memberId == null || memberId <= 0) throw new ServiceException("请先登录", 401);
        if (topicId == null || topicId <= 0) throw new ServiceException("主题编号无效", 400);
        var topic = topics.selectCmsTopicDetailById(topicId, memberId);
        if (topic == null || !topicId.equals(topic.getId())) {
            throw new ServiceException("主题不可用", 404);
        }
        String raw = memberId.equals(topic.getMemberId()) ? topic.getJourneyRulesJson()
                : playerRules(memberId, topicId, topic.getPublishedRouteGraphJson());
        JourneyRules rules;
        try {
            rules = JourneyRules.parse(raw);
        } catch (IllegalArgumentException invalid) {
            throw new ServiceException("主题环境配置不可用", 422);
        }
        if (!JourneyRpg.environmentEnabled(rules)) {
            return new Snapshot(topicId, false, List.of(), Map.of(), "DISABLED", null, List.of());
        }

        // 目前只有固定演示天气。不给地址，复用服务器时钟及天气 unknown 降级，不把演示值当实况。
        var state = new TopicRouteEngine.State();
        environment.refresh(null, rules, state);
        var values = state.getEnvironment();
        boolean unknown = JourneyRpg.ENV_UNKNOWN.equals(values.get(JourneyRpg.ENV_WEATHER));
        return new Snapshot(topicId, true, List.copyOf(values.keySet()), Map.copyOf(values),
                unknown ? "FALLBACK_UNKNOWN" : "AVAILABLE", unknown ? "实时天气暂不可用" : null, List.of());
    }

    private String playerRules(Long memberId, Long topicId, String published) {
        // 请求没有 activityId，只核验本人主题自玩或续玩资格。公开详情和队伍成员身份均不授权。
        var scope = new PlayNodeAccessService.NodeScope(null, topicId, null, null, null, null);
        var context = access.resolveContext(memberId, null, topicId.toString(), scope);
        if (context == null || context.failure() != null || !context.selfPlay()
                || !Long.valueOf(0).equals(context.activityId()) || !topicId.equals(context.topicId())) {
            throw new ServiceException("主题不可用", 404);
        }
        // 同一路线域的在玩局以开局快照为准。无冻结规则时不回退到创作者未发布的配置。
        var current = sessions.selectCurrentByOwner(0L, topicId, memberId);
        if (current != null && (current.getStatus() == null || current.getStatus() == TopicRouteSession.STATUS_RUNNING)) {
            if (!memberId.equals(current.getMemberId()) || !topicId.equals(current.getTopicId())
                    || !Long.valueOf(0).equals(current.getActivityId())) {
                throw new ServiceException("主题不可用", 404);
            }
            return NodeJourneySnapshot.journeyRules(current.getConfigSnapshotJson());
        }
        return NodeJourneySnapshot.journeyRules(published);
    }
}
