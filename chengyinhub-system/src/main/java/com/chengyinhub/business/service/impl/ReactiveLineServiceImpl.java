package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.IReactiveLineService;
import com.chengyinhub.business.service.support.NodeJourneySnapshot;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.business.service.support.reactive.FactQuery;
import com.chengyinhub.business.service.support.reactive.ReactiveLineEngine;
import com.chengyinhub.business.service.support.reactive.ReactiveLineRequest;
import com.chengyinhub.business.service.support.reactive.ReactiveVocabulary;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * RCS 服务:解析本人当前局 → FactQuery → ReactiveLineEngine → 「说过了」与本局状态同一次 CAS。
 *
 * <p>规则来源:本局建局时冻结的 journeyStory(与开场通话、结局同一份快照);没有局时只读**已上架**主题的发布内容,
 * 草稿 / 下架主题一句都不给。nodeId 必须是本主题的站。
 * 记忆:本局 state.variables 的 memory.*(零 DDL);once=MEMBER 读本人在本主题的历史局。
 * CAS 冲突时照样返回这句,只是不记(remembered=false);记忆写入不递增 version(见 updateMemoryCas)—— 台词是呈现,不能为它让玩家的操作失败。
 */
@Service
public class ReactiveLineServiceImpl implements IReactiveLineService {
    private static final Logger log = LoggerFactory.getLogger(ReactiveLineServiceImpl.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    /** once=MEMBER 只回看最近这么多局,封顶查询成本。 */
    static final int MEMBER_MEMORY_SESSIONS = 30;

    @Autowired
    private TopicRouteSessionMapper routeMapper;
    @Autowired
    private CmsTopicMapper topicMapper;
    @Autowired
    private CmsTopicNodeMapper nodeMapper;

    private final ReactiveLineEngine engine = new ReactiveLineEngine();
    private Clock clock = Clock.systemUTC();

    void setClock(Clock value) { clock = value; }

    @Override
    public boolean hasRules(Long memberId, Long activityId, Long topicId, String concept, String channel) {
        if (memberId == null || topicId == null) return false;
        TopicRouteSession session = safeSession(memberId, activityId, topicId);
        return ReactiveLineEngine.hasSlot(story(session, topicId), concept, channel);
    }

    @Override
    public Map<String, Object> query(ReactiveLineRequest request) {
        if (request == null || request.getMemberId() == null || request.getMemberId() <= 0 || request.getTopicId() == null) return null;
        if (!ReactiveVocabulary.CONCEPTS.contains(request.getConcept())
                || !ReactiveVocabulary.CHANNELS.contains(request.getChannel())) return null;
        TopicRouteSession session = safeSession(request.getMemberId(), request.getActivityId(), request.getTopicId());
        JsonNode story = story(session, request.getTopicId());
        if (!ReactiveLineEngine.hasSlot(story, request.getConcept(), request.getChannel())) return null;

        TopicRouteEngine.State state = readState(session);
        if (request.getNodeId() != null && !ownNode(request.getNodeId(), request.getTopicId(), state)) return null;
        boolean writable = request.isRemember() && session != null && state != null
                && Objects.equals(session.getStatus(), TopicRouteSession.STATUS_RUNNING);
        if (state == null) state = new TopicRouteEngine.State();
        long now = clock.instant().getEpochSecond();

        int runs = 0;
        Set<String> memberSaid = new LinkedHashSet<String>();
        int endings = 0;
        try {
            List<TopicRouteSession> history = routeMapper.selectHistory(request.getMemberId(), request.getTopicId());
            if (history != null) {
                runs = history.size();
                int scanned = 0;
                for (TopicRouteSession past : history) {
                    if (scanned++ >= MEMBER_MEMORY_SESSIONS) break;
                    if (session != null && Objects.equals(past.getId(), session.getId())) continue;
                    TopicRouteEngine.State pastState = readState(past);
                    if (pastState == null) continue;
                    for (Map.Entry<String, Number> var : pastState.getVariables().entrySet()) {
                        if (var.getKey().startsWith(ReactiveVocabulary.MEMORY_SAID) && var.getValue() != null && var.getValue().intValue() > 0) {
                            memberSaid.add(var.getKey().substring(ReactiveVocabulary.MEMORY_SAID.length()));
                        }
                    }
                }
            }
            List<String> results = routeMapper.selectEndingResults(request.getMemberId(), request.getTopicId());
            if (results != null) endings = new LinkedHashSet<String>(results).size();
        } catch (RuntimeException unavailable) {
            log.debug("reactive member facts unavailable: {}", unavailable.getMessage());
        }

        FactQuery facts = FactQuery.of(state).node(request.getNodeId()).outcome(request.getOutcome())
                .member(runs, endings, memberSaid).now(now);
        for (Map.Entry<String, Number> event : request.getEvent().entrySet()) facts.event(event.getKey(), event.getValue());
        long seed = Objects.hash(session == null ? 0L : session.getId(), session == null ? 0 : session.getVersion(),
                request.getConcept(), request.getChannel(), request.getNodeId(), request.getEvent());
        ReactiveLineEngine.Selection selection = engine.select(story,
                new ReactiveLineEngine.Query(request.getConcept(), request.getChannel(), writable, seed), facts);
        if (selection == null) return null;

        boolean remembered = false;
        if (writable) {
            try {
                engine.commit(state, selection, now);
                session.setStateJson(JSON.writeValueAsString(state));
                session.setUpdateTime(new Date());
                // 不递增 version:台词是呈现,不能让玩家下一次背包操作 / 章末写入因 expectedVersion 过期而 409。
                remembered = routeMapper.updateMemoryCas(session) == 1;
            } catch (Exception notRemembered) {
                log.debug("reactive memory not written: {}", notRemembered.getMessage());
            }
        }
        Map<String, Object> payload = selection.toPayload();
        payload.put("remembered", remembered);
        return payload;
    }

    private TopicRouteSession safeSession(Long memberId, Long activityId, Long topicId) {
        try {
            return routeMapper.selectCurrentByOwner(activityId == null ? 0L : activityId, topicId, memberId);
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    private JsonNode story(TopicRouteSession session, Long topicId) {
        String raw = session == null ? null : NodeJourneySnapshot.journeyStory(session.getConfigSnapshotJson());
        if (raw == null) {
            try {
                raw = publishedStory(topicMapper.selectCmsTopicById(topicId));
            } catch (RuntimeException unavailable) {
                raw = null;
            }
        }
        return ReactiveLineEngine.parseStory(raw);
    }

    /** 已上架主题的剧情:发布快照里冻结的优先(作者改了还没发布的草稿不外露);老主题没有发布快照才读主题列。 */
    private static String publishedStory(CmsTopic topic) {
        if (topic == null || !Integer.valueOf(1).equals(topic.getStatus()) || !Integer.valueOf(1).equals(topic.getUserStatus())
                || topic.getDelFlag() != null && topic.getDelFlag() != 0) return null;
        String published = NodeJourneySnapshot.journeyStory(topic.getPublishedRouteGraphJson());
        return published != null ? published : topic.getJourneyStoryJson();
    }

    /** 请求里的站是不是本主题的:本局路线里有,或站点表里归本主题;查不到 / 查失败按不是。 */
    private boolean ownNode(Long nodeId, Long topicId, TopicRouteEngine.State state) {
        if (state != null && state.getNodeOrder().contains(nodeId)) return true;
        try {
            CmsTopicNode node = nodeMapper.selectCmsTopicNodeById(nodeId);
            return node != null && topicId.equals(node.getTopicId());
        } catch (RuntimeException unavailable) {
            return false;
        }
    }

    private static TopicRouteEngine.State readState(TopicRouteSession session) {
        if (session == null) return null;
        String raw = session.getStateJson();
        if (raw == null || raw.trim().isEmpty()) return new TopicRouteEngine.State();
        try {
            TopicRouteEngine.State state = JSON.readValue(raw, TopicRouteEngine.State.class);
            return state == null ? new TopicRouteEngine.State() : state;
        } catch (Exception unusable) {
            return null;
        }
    }

}
