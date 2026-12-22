package com.chengyinhub.web.controller.api;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.PlayerNodeProgress;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.support.AppMediaReferenceGuard;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.utils.StringUtils;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 勋章（跟随模板：俱乐部在模板配置里上传勋章图，完成绑定该模板的节点即获得）。
 * 勋章墙直接从 player_node_progress 推导，不维护单独发放表。
 */
@RestController
@Tag(name = "勋章")
@RequestMapping("/api/medal")
public class ApiMedalController extends BaseController {

    private static final String CITY_MEDAL_CONDITION = "完成绑定此勋章模板的城市节点";

    @Autowired
    private IPlayerNodeProgressService playerNodeProgressService;

    @Autowired
    private ICmsTopicNodeService cmsTopicNodeService;

    @Autowired
    private ICmsMemberTemplateService cmsMemberTemplateService;

    // R8:成就徽章(player_badge)合并进勋章墙,修"成就徽章发了却无处展示"
    @Autowired
    private com.chengyinhub.business.mapper.PlayerBadgeMapper playerBadgeMapper;

    @Autowired(required = false)
    private ICmsTopicService cmsTopicService;

    @Autowired(required = false)
    private TopicRouteSessionMapper topicRouteSessionMapper;

    @Autowired(required = false)
    private AppMediaReferenceGuard mediaReferences;

    @Operation(summary = "我的勋章墙")
    @PostMapping("/wall")
    public AjaxResult wall() {
        Long memberId;
        try { memberId = getAppUserId(); } catch (Exception e) { return error("请先登录"); }

        // 玩家全部已完成节点(R10-09 收尾:只认 status==1 正式完成;status=0 到店/凭证行只作到达展示)
        PlayerNodeProgress probe = new PlayerNodeProgress();
        probe.setMemberId(memberId);
        List<PlayerNodeProgress> progs = playerNodeProgressService.selectPlayerNodeProgressList(probe);
        if (progs == null) progs = new ArrayList<>();

        // 节点 → 模板 → 有勋章图则计入；按模板去重；同时按主题聚合已完成节点供主题通关勋章判定
        Map<Long, Map<String, Object>> medalsByTpl = new LinkedHashMap<>();
        Map<Long, Set<Long>> doneNodesByTopic = new LinkedHashMap<>();
        Map<Long, Date> topicLastDoneAt = new HashMap<>();
        for (PlayerNodeProgress p : progs) {
            if (p == null || !Integer.valueOf(1).equals(p.getStatus())) continue;
            if (p.getDelFlag() != null && p.getDelFlag() != 0) continue;
            if (p.getTopicId() != null && p.getTopicId() > 0 && p.getNodeId() != null && p.getNodeId() > 0) {
                doneNodesByTopic.computeIfAbsent(p.getTopicId(), k -> new HashSet<>()).add(p.getNodeId());
                if (p.getCheckinTime() != null) {
                    Date prev = topicLastDoneAt.get(p.getTopicId());
                    if (prev == null || p.getCheckinTime().after(prev)) {
                        topicLastDoneAt.put(p.getTopicId(), p.getCheckinTime());
                    }
                }
            }
            CmsTopicNode node = cmsTopicNodeService.selectCmsTopicNodeById(p.getNodeId());
            if (node == null || node.getTemplateId() == null || node.getTemplateId() <= 0) continue;
            Long tplId = node.getTemplateId();
            if (medalsByTpl.containsKey(tplId)) continue;
            CmsMemberTemplate tpl = cmsMemberTemplateService.selectCmsMemberTemplateById(tplId);
            if (tpl == null || StringUtils.isBlank(tpl.getMedalImg())) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("templateId", tplId);
            m.put("medalImg", tpl.getMedalImg());
            m.put("medalName", tpl.getMedalName());
            m.put("style", tpl.getMedalStyle() == null ? "glow" : tpl.getMedalStyle());   // 勋章双样式:详情按此分流
            m.put("topicId", p.getTopicId());
            m.put("getTime", p.getCheckinTime());
            m.put("condition", CITY_MEDAL_CONDITION);
            medalsByTpl.put(tplId, m);
        }

        List<Map<String, Object>> medals = new ArrayList<>(medalsByTpl.values());

        // 合并已通关主题的 3D 金属通关勋章(cms_topic.finish_medal_img / finish_medal_name):
        // 通关判据 = (1) 本人完成该主题全部启用节点(status=1, del_flag=0) 或 (2) 本人在 topic_route_session 已通关(status=1)。
        if (cmsTopicService != null) {
            Map<Long, Date> completedTopics = new LinkedHashMap<>();
            for (Map.Entry<Long, Set<Long>> entry : doneNodesByTopic.entrySet()) {
                Long topicId = entry.getKey();
                Set<Long> doneIds = entry.getValue();
                if (doneIds == null || doneIds.isEmpty()) continue;
                CmsTopicNode activeProbe = new CmsTopicNode();
                activeProbe.setTopicId(topicId);
                activeProbe.setStatus(1L);
                List<CmsTopicNode> activeNodes = cmsTopicNodeService.selectCmsTopicNodeList(activeProbe);
                if (activeNodes == null || activeNodes.isEmpty()) continue;
                boolean allDone = true;
                for (CmsTopicNode active : activeNodes) {
                    if (active == null || active.getId() == null) continue;
                    if (!doneIds.contains(active.getId())) {
                        allDone = false;
                        break;
                    }
                }
                if (allDone) {
                    completedTopics.put(topicId, topicLastDoneAt.get(topicId));
                }
            }
            if (topicRouteSessionMapper != null) {
                try {
                    List<TopicRouteSession> sessions = topicRouteSessionMapper.selectCompletedByMember(memberId);
                    if (sessions != null) {
                        for (TopicRouteSession session : sessions) {
                            if (session == null || session.getTopicId() == null || session.getTopicId() <= 0) continue;
                            Date completedAt = session.getCompletedAt() != null ? session.getCompletedAt() : session.getUpdateTime();
                            completedTopics.putIfAbsent(session.getTopicId(), completedAt);
                        }
                    }
                } catch (RuntimeException ignored) {
                    // 路线局读失败时保留进度表推导结果，不把整面勋章墙拖挂
                }
            }
            for (Map.Entry<Long, Date> entry : completedTopics.entrySet()) {
                Long topicId = entry.getKey();
                CmsTopic topic = cmsTopicService.selectCmsTopicById(topicId);
                if (topic == null || (topic.getDelFlag() != null && topic.getDelFlag() != 0)) continue;
                if (StringUtils.isBlank(topic.getFinishMedalImg())) continue;
                String rawImg = topic.getFinishMedalImg().trim();
                String visibleImg = projectMedalImg(rawImg, memberId);
                if (StringUtils.isBlank(visibleImg)) continue;
                String medalName = StringUtils.isNotBlank(topic.getFinishMedalName())
                        ? topic.getFinishMedalName().trim()
                        : (StringUtils.isNotBlank(topic.getName()) ? topic.getName().trim() + " · 通关" : "主题通关勋章");
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("medalId", "topic:" + topicId);
                m.put("topicId", topicId);
                m.put("medalName", medalName);
                m.put("finishMedalName", medalName);
                m.put("medalImg", visibleImg);
                m.put("finishMedalImg", visibleImg);
                m.put("style", "enamel");
                m.put("getTime", entry.getValue());
                m.put("kind", "topic_finish");
                m.put("condition", StringUtils.isNotBlank(topic.getName())
                        ? "通关主题「" + topic.getName().trim() + "」" : "通关本主题全部站点");
                medals.add(m);
            }
        }

        // R8 合并成就徽章(player_badge:首步/连击/里程/通关/漫游里程碑),此前已发放却不在墙上展示。
        // 注:部分成就徽章图标(BADGE_META)暂为空,待设计补齐;前端对空 medalImg 用默认徽章底图。
        // 同一 badge_code 可按来源(如每个主题一枚 TOPIC_CLEAR)多次发放,墙上按 code 只展示一枚,与徽章墙 v2 同口径。
        java.util.Set<String> shownBadgeCodes = new java.util.HashSet<>();
        for (com.chengyinhub.business.domain.PlayerBadge b : playerBadgeMapper.selectListByMember(memberId)) {
            boolean story = Integer.valueOf(com.chengyinhub.business.service.impl.StoryGrantBadgeBridge.SOURCE_TYPE_STORY)
                    .equals(b.getSourceType());
            // r17 #8 剧情徽章(storyGrants 桥)按 (代码, 主题) 各展示一枚:不同主题的作者可以用同一个代码。
            String shownKey = story ? b.getBadgeCode() + "@" + b.getSourceId() : b.getBadgeCode();
            if (b.getBadgeCode() != null && !shownBadgeCodes.add(shownKey)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("badgeCode", b.getBadgeCode());
            if (story) {
                m.put("source", "story");          // 增量字段:老客户端忽略,照常按成就徽章展示
                m.put("topicId", b.getSourceId());
            }
            m.put("medalName", b.getBadgeName());
            m.put("medalImg", b.getIconUrl());
            // 成就徽章 v1 固定发光样式:样式定义位在 growth_badge.badge_style,发放快照(player_badge)未带;
            // 要按定义分流时在此 join growth_badge 或发放时写入快照,别在前端猜
            m.put("style", "glow");
            m.put("getTime", b.getObtainTime());
            m.put("kind", "achievement");   // 前端区分:成就徽章 vs 模板勋章
            medals.add(m);
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("count", medals.size());
        data.put("medals", medals);
        return AjaxResult.success(data);
    }

    private String projectMedalImg(String rawImg, Long memberId) {
        if (StringUtils.isBlank(rawImg)) return "";
        String trimmed = rawImg.trim();
        if ((trimmed.startsWith("/images/") || trimmed.startsWith("/assets/"))
                && !trimmed.contains("..") && !trimmed.contains("%")) {
            return trimmed;
        }
        if (mediaReferences == null) return trimmed;
        try {
            String shown = mediaReferences.visibleUrl(trimmed, memberId);
            return shown == null ? "" : shown;
        } catch (RuntimeException unresolvable) {
            return "";
        }
    }
}
