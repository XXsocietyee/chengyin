package com.chengyinhub.web.service.play;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.OmsTicket;
import com.chengyinhub.business.service.ICmsActivityService;
import com.chengyinhub.business.service.ICmsMemberTemplateService;
import com.chengyinhub.business.service.ICmsRegistrationService;
import com.chengyinhub.business.service.ICmsTopicNodeService;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IOmsTicketService;
import com.chengyinhub.business.util.TemplateSecrets;
import com.chengyinhub.common.constant.ValidationMethod;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;

/**
 * 业主 2026-12-19 #39(Q3):小程序里买过的每个主题/活动，App 都必须能玩 —— 不许「去小程序玩」兜底。
 *
 * <p>本应用给 App 一个只读清单:玩家名下已付费(含 ¥0 报名)、未退款/未取消的每张票，连同报名单、票种、
 * 主题/活动，以及主题下<b>每一个</b>启用节点的任务类型(validation_method 0–10 + 传感器子类 + 高级玩法段)
 * 和完整任务配置。购买渠道(小程序/App)不做任何过滤;节点不按「App 是否已支持」隐藏(#39 取代 #18 对已持票的隐藏)。
 *
 * <p>防作弊口径不变:任务配置一律经 {@link TemplateSecrets#strip} 去掉答案/提示/商家执行说明/高级玩法未揭示配置，
 * 判定仍在服务端。节点坐标与地址不在清单里(隐藏地点玩法由 /api/play/nodes 按进度下发),开局与运行态仍走
 * {@code playEntry.nodesPath}。模板缺失/被删的节点不静默丢弃，列进 {@code missingTemplateNodeIds} 并使 complete=false。
 */
@Service
public class OwnedPlayManifestApplication {
    private final ICmsRegistrationService registrations;
    private final ICmsTopicService topics;
    private final ICmsActivityService activities;
    private final IOmsTicketService tickets;
    private final ICmsTopicNodeService nodes;
    private final ICmsMemberTemplateService templates;

    public OwnedPlayManifestApplication(ICmsRegistrationService registrations, ICmsTopicService topics,
                                        ICmsActivityService activities, IOmsTicketService tickets,
                                        ICmsTopicNodeService nodes, ICmsMemberTemplateService templates) {
        this.registrations = registrations;
        this.topics = topics;
        this.activities = activities;
        this.tickets = tickets;
        this.nodes = nodes;
        this.templates = templates;
    }

    /** 名下全部可玩票(不分购买渠道),每张带任务类型摘要。 */
    public Map<String, Object> owned(Long memberId) {
        requireMember(memberId);
        CmsRegistration probe = new CmsRegistration();
        probe.setMemberId(memberId);
        probe.setRegistrationStatus(2);
        List<Map<String, Object>> items = new ArrayList<>();
        List<CmsRegistration> rows = registrations.selectCmsRegistrationList(probe);
        if (rows != null) {
            for (CmsRegistration row : rows) {
                if (!playable(row)) continue;
                Map<String, Object> manifest = build(row, false);
                if (manifest != null) items.add(manifest);
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", items);
        data.put("total", items.size());
        return data;
    }

    /** 单张票的完整清单(含每个节点的完整任务配置)。 */
    public Map<String, Object> manifest(Long memberId, Long registrationId) {
        requireMember(memberId);
        if (registrationId == null || registrationId <= 0) throw new ServiceException("参数有误", 400);
        CmsRegistration row = registrations.selectCmsRegistrationById(registrationId);
        if (row == null || !memberId.equals(row.getMemberId())) throw new ServiceException("报名记录不存在", 404);
        if (!playable(row)) throw new ServiceException("该票已退款或未完成支付", 409);
        Map<String, Object> manifest = build(row, true);
        if (manifest == null) throw new ServiceException("主题或活动不存在", 404);
        return manifest;
    }

    /** 已付费(或 ¥0)且未退款/未取消。不看购买渠道。 */
    static boolean playable(CmsRegistration row) {
        if (row == null || !Integer.valueOf(2).equals(row.getRegistrationStatus())) return false;
        Integer pay = row.getPaymentStatus();
        return pay == null || pay == 2;
    }

    private Map<String, Object> build(CmsRegistration row, boolean withConfig) {
        Long ownerType = row.getOwnerType();
        CmsActivity activity = null;
        Long topicId;
        if (Long.valueOf(2L).equals(ownerType)) {
            activity = activities.selectCmsActivityById(row.getOwnerId());
            if (activity == null) return null;
            topicId = activity.getTopicId();
        } else {
            topicId = row.getOwnerId();
        }
        CmsTopic topic = topicId == null ? null : topics.selectCmsTopicById(topicId);
        if (activity == null && topic == null) return null;

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("registration", registrationFact(row));
        data.put("ticket", ticketFact(row.getTicketId() == null ? null : tickets.selectOmsTicketById(row.getTicketId())));
        data.put("topic", topic == null ? null : topicFact(topic));
        data.put("activity", activity == null ? null : activityFact(activity));
        long activityId = activity == null ? 0L : activity.getId();
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("activityId", activityId);
        entry.put("topicId", topicId);
        entry.put("selfPlay", activity == null);
        entry.put("nodesPath", "/api/play/nodes?activityId=" + activityId + "&topicId=" + topicId);
        data.put("playEntry", entry);
        nodeSection(data, topicId, withConfig);
        return data;
    }

    private void nodeSection(Map<String, Object> data, Long topicId, boolean withConfig) {
        List<CmsTopicNode> list = new ArrayList<>();
        if (topicId != null) {
            CmsTopicNode probe = new CmsTopicNode();
            probe.setTopicId(topicId);
            probe.setStatus(1L);
            List<CmsTopicNode> found = nodes.selectCmsTopicNodeList(probe);
            if (found != null) list.addAll(found);
        }
        list.sort(Comparator.comparing((CmsTopicNode n) -> n.getSortId() == null ? Long.MAX_VALUE : n.getSortId())
                .thenComparing(n -> n.getId() == null ? Long.MAX_VALUE : n.getId()));
        Map<Long, CmsMemberTemplate> byId = new LinkedHashMap<>();
        List<Long> ids = new ArrayList<>();
        for (CmsTopicNode n : list) if (n.getTemplateId() != null && n.getTemplateId() > 0 && !ids.contains(n.getTemplateId())) ids.add(n.getTemplateId());
        if (!ids.isEmpty()) {
            List<CmsMemberTemplate> found = templates.selectCmsMemberTemplateByIds(ids);
            if (found != null) for (CmsMemberTemplate t : found) if (t != null && t.getId() != null) byId.put(t.getId(), t);
        }
        List<Map<String, Object>> nodeFacts = new ArrayList<>();
        Map<String, Map<String, Object>> coverage = new TreeMap<>();
        List<Long> missing = new ArrayList<>();
        for (CmsTopicNode n : list) {
            Map<String, Object> node = new LinkedHashMap<>();
            node.put("nodeId", n.getId());
            node.put("name", n.getName());
            node.put("chapterId", n.getChapterId());
            node.put("sortId", n.getSortId());
            node.put("unlockAfterNodeId", n.getUnlockAfterNodeId());
            node.put("templateId", n.getTemplateId());
            CmsMemberTemplate template = n.getTemplateId() == null ? null : byId.get(n.getTemplateId());
            boolean wantsTemplate = n.getTemplateId() != null && n.getTemplateId() > 0;
            if (wantsTemplate && (template == null || (template.getDelFlag() != null && template.getDelFlag() != 0))) {
                missing.add(n.getId());
                template = null;
            }
            Map<String, Object> task = taskType(template);
            node.put("task", task);
            if (withConfig) node.put("config", template == null ? null : TemplateSecrets.strip(copy(template)));
            nodeFacts.add(node);
            String key = String.valueOf(task.get("taskKey"));
            Map<String, Object> bucket = coverage.computeIfAbsent(key, k -> {
                Map<String, Object> b = new LinkedHashMap<>(task);
                b.put("nodeCount", 0);
                return b;
            });
            bucket.put("nodeCount", (Integer) bucket.get("nodeCount") + 1);
        }
        data.put("nodeCount", list.size());
        if (withConfig) data.put("nodes", nodeFacts);
        data.put("taskTypes", new ArrayList<>(coverage.values()));
        data.put("missingTemplateNodeIds", missing);
        data.put("complete", missing.isEmpty());
    }

    /** 任务类型描述:完成方式 + 子类 + 高级玩法段(段名来自去敏后的配置)。 */
    static Map<String, Object> taskType(CmsMemberTemplate template) {
        Map<String, Object> task = new LinkedHashMap<>();
        Integer vm = template == null ? null : template.getValidationMethod();
        task.put("validationMethod", vm);
        task.put("label", template == null ? "到达即完成" : ValidationMethod.label(vm));
        task.put("completesOnArrive", ValidationMethod.completesOnArrive(vm));
        String sensor = template == null ? null : blankToNull(template.getSensorType());
        task.put("sensorType", sensor);
        task.put("photoReview", template == null ? null : template.getPhotoReview());
        List<String> sections = new ArrayList<>();
        // 段名 = 作者实际配置的段 ∩ 公开投影里的段(只取键名，不取值;未知/内部段不外露)。
        String raw = template == null ? null : template.getAdvancedConfigJson();
        String advanced = raw == null ? null : com.chengyinhub.business.util.AdvancedGamePublicProjection.safeConfigJson(raw);
        if (advanced != null && !advanced.isBlank()) {
            try {
                JSONObject configured = JSON.parseObject(raw);
                JSONObject safe = JSON.parseObject(advanced);
                if (configured != null && safe != null) {
                    for (String k : new java.util.TreeSet<>(configured.keySet())) {
                        if (!"schemaVersion".equals(k) && !"present".equals(k) && safe.containsKey(k)
                                && configured.get(k) != null) sections.add(k);
                    }
                }
            } catch (RuntimeException ignored) {
                sections.add("unparsed");
            }
        }
        task.put("advancedSections", sections);
        task.put("hasQuestion", template != null && blankToNull(template.getQuestionName()) != null);
        task.put("hasPreferenceGroup", template != null && blankToNull(template.getPreferenceJson()) != null);
        task.put("hasStory", template != null && blankToNull(template.getStoryJson()) != null);
        task.put("taskKey", (vm == null ? "none" : String.valueOf(vm)) + (sensor == null ? "" : ":" + sensor)
                + (sections.isEmpty() ? "" : "+" + String.join("+", sections)));
        return task;
    }

    private static CmsMemberTemplate copy(CmsMemberTemplate t) {
        // strip 会就地改对象;服务层可能缓存实体，先拷一份再剥。
        CmsMemberTemplate copy = new CmsMemberTemplate();
        org.springframework.beans.BeanUtils.copyProperties(t, copy);
        return copy;
    }

    private static Map<String, Object> registrationFact(CmsRegistration row) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("registrationId", row.getId());
        m.put("ownerType", row.getOwnerType());
        m.put("ownerId", row.getOwnerId());
        m.put("ticketId", row.getTicketId());
        m.put("orderNum", row.getOrderNum());
        m.put("registrationStatus", row.getRegistrationStatus());
        m.put("paymentStatus", row.getPaymentStatus());
        m.put("verificationStatus", row.getVerificationStatus());
        m.put("purchaseKind", row.getPurchaseKind());
        m.put("expiresAt", row.getExpiresAt());
        m.put("createTime", row.getCreateTime());
        return m;
    }

    private static Map<String, Object> ticketFact(OmsTicket ticket) {
        if (ticket == null) return null;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ticketId", ticket.getId());
        m.put("name", ticket.getName());
        m.put("mode", ticket.getMode());
        m.put("ownerType", ticket.getOwnerType());
        m.put("ownerId", ticket.getOwnerId());
        return m;
    }

    private static Map<String, Object> topicFact(CmsTopic topic) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("topicId", topic.getId());
        m.put("name", topic.getName());
        m.put("imgUrl", topic.getImgUrl());
        m.put("startDate", topic.getStartDate());
        m.put("endDate", topic.getEndDate());
        return m;
    }

    private static Map<String, Object> activityFact(CmsActivity activity) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("activityId", activity.getId());
        m.put("name", activity.getName());
        m.put("imgUrl", activity.getImgUrl());
        m.put("topicId", activity.getTopicId());
        m.put("startDate", activity.getStartDate());
        m.put("endDate", activity.getEndDate());
        return m;
    }

    private static String blankToNull(String v) { return v == null || v.trim().isEmpty() ? null : v.trim(); }

    private static void requireMember(Long memberId) {
        if (memberId == null || memberId <= 0) throw new ServiceException("请先登录", 401);
    }
}
